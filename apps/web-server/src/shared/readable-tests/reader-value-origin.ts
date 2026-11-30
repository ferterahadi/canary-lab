import ts from 'typescript'
import type { SemanticContext } from '../controlled-english/semantic-context'
import { unwrapExpression } from '../unwrap-expression'
import { constantBinding, isGlobalName, references } from './reader-bindings'
import type { ResolveSuiteHelper } from './suite-helpers'

type Origin = 'performance' | 'Date' | 'duration' | 'http-status'
const awaited = Symbol('awaited')
type Projection = readonly (string | typeof awaited)[]

function clock(call: ts.CallExpression, context: SemanticContext) {
  const fn = call.expression
  if (call.arguments.length || !ts.isPropertyAccessExpression(fn) || fn.name.text !== 'now') return
  if (isGlobalName(fn.expression, 'Date', context)) return 'Date'
  if (isGlobalName(fn.expression, 'performance', context)) return 'performance'
}

function soleReturn(body: ts.ConciseBody) {
  if (!ts.isBlock(body)) return body
  const last = body.statements.at(-1)
  if (!last || !ts.isReturnStatement(last)) return
  const otherReturn = (n: ts.Node): boolean => ts.isReturnStatement(n) ? n !== last
    : !ts.isFunctionLike(n) && !!ts.forEachChild(n, other => otherReturn(other) || undefined)
  if (!otherReturn(body)) return last.expression
}

function isWrite(node: ts.Node): boolean {
  const p = node.parent
  if (ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p) || ts.isAsExpression(p) || ts.isTypeAssertionExpression(p)
    || ts.isArrayLiteralExpression(p) || ts.isPropertyAssignment(p) || ts.isObjectLiteralExpression(p))
    return isWrite(p)
  if ((ts.isForOfStatement(p) || ts.isForInStatement(p)) && p.initializer === node) return true
  return ts.isDeleteExpression(p) || ((ts.isPostfixUnaryExpression(p) || ts.isPrefixUnaryExpression(p))
    && (p.operator === ts.SyntaxKind.PlusPlusToken || p.operator === ts.SyntaxKind.MinusMinusToken))
    || (ts.isBinaryExpression(p) && p.left === node && p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
      && p.operatorToken.kind <= ts.SyntaxKind.LastAssignment)
}

// A const binding freezes its identity, not its fields. Require reads of the
// selected field. An escaped object, a dynamic write or an unsafe alias loses
// the evidence. A later use in the same scope also conservatively counts.
function stableField(name: ts.Identifier, field: string, context: SemanticContext, seen = new Set<ts.Identifier>()): boolean {
  if (seen.has(name)) return true
  if (seen.size >= 24) return false
  seen.add(name)
  const declaration = context.checker.getSymbolAtLocation(name)?.valueDeclaration
  const producer = declaration && ts.isVariableDeclaration(declaration) && declaration.initializer
  const nativeResponse = producer && ts.isAwaitExpression(producer) && ts.isCallExpression(producer.expression)
    && isGlobalName(producer.expression.expression, 'fetch', context)
  return !!references(context, name)?.every(ref => {
    if (ref === name) return true
    const p = ref.parent
    if (ts.isPropertyAccessExpression(p) && p.expression === ref) {
      if (ts.isCallExpression(p.parent) && p.parent.expression === p)
        return !!nativeResponse && ['text', 'json', 'blob', 'arrayBuffer', 'formData', 'clone'].includes(p.name.text)
      return p.name.text !== field || !isWrite(p)
    }
    if (ts.isElementAccessExpression(p) && p.expression === ref)
      return !(ts.isCallExpression(p.parent) && p.parent.expression === p) && ts.isStringLiteralLike(p.argumentExpression)
        && (p.argumentExpression.text !== field || !isWrite(p))
    if (ts.isVariableDeclaration(p) && p.initializer === ref && ts.isVariableDeclarationList(p.parent)
      && p.parent.flags & ts.NodeFlags.Const) {
      if (ts.isIdentifier(p.name)) return stableField(p.name, field, context, seen)
      return ts.isObjectBindingPattern(p.name) && p.name.elements.every(e => !e.dotDotDotToken && ts.isIdentifier(e.name))
    }
    return false
  })
}

/** Follow only producers that establish a unit or a platform API contract.
 * A projection is consumed in evaluation order, so a promise's own properties
 * cannot be mistaken for the fields of its fulfilled value. */
export function valueOrigin(expression: ts.Expression, context: SemanticContext, resolve: ResolveSuiteHelper): Origin | undefined {
  let budget = 96
  function trace(input: ts.Expression, ctx: SemanticContext, path: Projection): Origin | undefined {
    if (--budget < 0 || path.length > 12) return
    const node = unwrapExpression(input, { unwrapAwait: false })
    if (ts.isAwaitExpression(node)) return trace(node.expression, ctx, [awaited, ...path])
    if (ts.isPropertyAccessExpression(node)) return trace(node.expression, ctx, [node.name.text, ...path])
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
      return trace(node.expression, ctx, [node.argumentExpression.text, ...path])
    if (ts.isIdentifier(node)) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? ctx.checker.getShorthandAssignmentValueSymbol(node.parent) : ctx.checker.getSymbolAtLocation(node)
      const decl = symbol?.valueDeclaration
      if (!decl) return
      const binding = ts.isBindingElement(decl) && ts.isObjectBindingPattern(decl.parent) ? decl : undefined
      const variable = binding ? binding.parent.parent : decl
      if (!ts.isVariableDeclaration(variable) || !variable.initializer || !ts.isVariableDeclarationList(variable.parent)
        || !(variable.parent.flags & ts.NodeFlags.Const)) return
      if (typeof path[0] === 'string') {
        // A nested object can have escaped independently through an earlier read.
        if (path.length !== 1 || !ts.isIdentifier(variable.name) || !stableField(variable.name, path[0], ctx)) return
      }
      if (!binding) return trace(variable.initializer, ctx, path)
      const key = binding.propertyName ?? binding.name
      if (!binding.dotDotDotToken && !binding.initializer && (ts.isIdentifier(key) || ts.isStringLiteralLike(key)))
        return trace(variable.initializer, ctx, [key.text, ...path])
      return
    }
    if (ts.isObjectLiteralExpression(node) && typeof path[0] === 'string') {
      for (let i = node.properties.length - 1; i >= 0; i--) {
        const field = node.properties[i]
        if (ts.isSpreadAssignment(field) || ts.isComputedPropertyName(field.name)) return
        if ((!ts.isIdentifier(field.name) && !ts.isStringLiteralLike(field.name)) || field.name.text !== path[0]) continue
        const value = ts.isShorthandPropertyAssignment(field) ? field.name : ts.isPropertyAssignment(field) ? field.initializer : undefined
        return value && trace(value, ctx, path.slice(1))
      }
    }
    if (ts.isCallExpression(node)) {
      if (isGlobalName(node.expression, 'fetch', ctx) && path.length === 2 && path[0] === awaited && path[1] === 'status')
        return 'http-status'
      if (!path.length) {
        const sourceClock = clock(node, ctx)
        if (sourceClock) return sourceClock
        const fn = node.expression
        if (ts.isPropertyAccessExpression(fn) && isGlobalName(fn.expression, 'Math', ctx)
          && ['round', 'floor', 'ceil', 'trunc'].includes(fn.name.text) && node.arguments.length === 1)
          return trace(node.arguments[0], ctx, [])
      }
      if (!ts.isIdentifier(node.expression)) return
      const helper = resolve(node.expression, ctx)
      if (!helper) return
      const fn = helper.body.parent
      if (!(ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || fn.asteriskToken) return
      if (ts.isVariableDeclaration(fn.parent) && !(fn.parent.parent.flags & ts.NodeFlags.Const)) return
      if (fn.name && ts.isIdentifier(fn.name) && references(helper.semanticContext, fn.name)?.some(isWrite)) return
      const async = ts.getModifiers(fn)?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword)
      if (async && path[0] !== awaited) return
      const result = soleReturn(helper.body)
      if (result) return trace(result, helper.semanticContext, async ? path.slice(1) : path)
    }
    if (!path.length && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.MinusToken) {
      const end = trace(node.left, ctx, [])
      if ((end === 'performance' || end === 'Date') && end === trace(node.right, ctx, [])) return 'duration'
    }
  }
  return trace(expression, context, [])
}

export function isoTimeOffset(expression: ts.Expression, context: SemanticContext) {
  const node = unwrapExpression(expression, { unwrapAwait: false })
  if (!ts.isCallExpression(node) || node.arguments.length || !ts.isPropertyAccessExpression(node.expression)
    || node.expression.name.text !== 'toISOString') return
  const date = node.expression.expression
  if (!ts.isNewExpression(date) || !isGlobalName(date.expression, 'Date', context) || date.arguments?.length !== 1) return
  const offset = unwrapExpression(date.arguments[0], { unwrapAwait: false })
  if (ts.isBinaryExpression(offset) && offset.operatorToken.kind === ts.SyntaxKind.MinusToken
    && ts.isCallExpression(offset.left) && clock(offset.left, context) === 'Date' && ts.isNumericLiteral(offset.right))
    return Number(offset.right.text)
}

export function durationText(ms: number) {
  return ms < 1000 ? ms + ' ms' : ms / 1000 + (ms === 1000 ? ' second' : ' seconds')
}

export function numericBound(expression: ts.Expression, context: SemanticContext, resolve: ResolveSuiteHelper) {
  const node = unwrapExpression(expression, { unwrapAwait: false })
  const init = ts.isIdentifier(node) ? constantBinding(node, context, resolve)?.initializer : node
  if (!init) return
  const value = unwrapExpression(init, { unwrapAwait: false })
  if (ts.isNumericLiteral(value)) return Number(value.text)
  if (ts.isPrefixUnaryExpression(value) && value.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(value.operand))
    return -Number(value.operand.text)
}
