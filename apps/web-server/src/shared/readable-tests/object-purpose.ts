import ts from 'typescript'
import { symbolEvidence, type SemanticContext } from '../controlled-english/semantic-context'
import { unwrapExpression } from '../unwrap-expression'
import type { ResolveSuiteHelper } from './suite-helpers'

// A path locates the tracked value inside its current container. For example,
// rows → element → body becomes body inside a for-of loop, then empty at row.body.
const element = Symbol('array element')
type Path = readonly (string | typeof element)[]
type Form = 'object' | 'json' | 'entry'
interface Frame {
  context: SemanticContext
  caller?: { frame: Frame; call: ts.CallExpression; parameters: readonly ts.ParameterDeclaration[] }
  visited: Map<ts.Node, Set<string>>
}

const indexes = new WeakMap<SemanticContext, Map<ts.Symbol, ts.Identifier[]>>()
function references(context: SemanticContext, name: ts.Identifier) {
  let index = indexes.get(context)
  if (!index) {
    const entries = new Map<ts.Symbol, ts.Identifier[]>()
    function visit(n: ts.Node) {
      if (ts.isTypeNode(n)) return
      if (ts.isIdentifier(n)) {
        const symbol = ts.isShorthandPropertyAssignment(n.parent)
          ? context.checker.getShorthandAssignmentValueSymbol(n.parent) : context.checker.getSymbolAtLocation(n)
        if (symbol) {
          const refs = entries.get(symbol)
          if (refs) refs.push(n)
          else entries.set(symbol, [n])
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(context.sourceFile)
    indexes.set(context, entries)
    index = entries
  }
  const symbol = context.checker.getSymbolAtLocation(name)
  return symbol && index.get(symbol)
}

function key(name: ts.PropertyName) {
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined
}
function globalName(expr: ts.Expression, name: string, frame: Frame) {
  return ts.isIdentifier(expr) && expr.text === name && !frame.context.checker.getSymbolAtLocation(expr)
}

function literal(expr: ts.Expression | undefined, frame: Frame, depth = 0): string | undefined {
  if (!expr || depth > 8) return
  const value = unwrapExpression(expr, { unwrapAwait: false })
  if (ts.isStringLiteralLike(value)) return value.text
  if (!ts.isIdentifier(value)) return
  const checker = frame.context.checker
  const symbol = ts.isShorthandPropertyAssignment(value.parent) ? checker.getShorthandAssignmentValueSymbol(value.parent) : checker.getSymbolAtLocation(value)
  const declaration = symbol?.valueDeclaration
  if (declaration && ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent)
    && declaration.parent.flags & ts.NodeFlags.Const) return literal(declaration.initializer, frame, depth + 1)
  if (declaration && ts.isParameter(declaration) && frame.caller) {
    const { call, parameters, frame: outer } = frame.caller
    const index = parameters.indexOf(declaration)
    if (index >= 0) return call.arguments[index] ? literal(call.arguments[index], outer, depth + 1) : literal(declaration.initializer, frame, depth + 1)
  }
}

function requestTarget(call: ts.CallExpression, frame: Frame) {
  const url = call.arguments[0], options = call.arguments[1]
  let route = literal(url, frame)
  if (!route && ts.isBinaryExpression(url) && url.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const suffix = literal(url.right, frame)
    if (suffix?.startsWith('/')) route = '…' + suffix
  }
  // Keep credentials, query values and arbitrary expressions out of the caption.
  if (route && (!/^(?:…?\/(?!\/))[\w./%:-]*$/.test(route) || route.length > 70)) route = undefined
  let method: string | undefined
  if (ts.isObjectLiteralExpression(options)) {
    for (const p of options.properties) {
      if (ts.isSpreadAssignment(p)) {
        // A conditional spread supplying just body cannot override the method.
        const expr = unwrapExpression(p.expression, { unwrapAwait: false })
        if (!(ts.isConditionalExpression(expr) && [expr.whenTrue, expr.whenFalse].every(branch =>
          ts.isObjectLiteralExpression(branch) && branch.properties.every(field => ts.isPropertyAssignment(field) && key(field.name) === 'body')))) method = undefined
      } else if (key(p.name) === 'method') method = literal(ts.isShorthandPropertyAssignment(p) ? p.name : ts.isPropertyAssignment(p) ? p.initializer : undefined, frame)
      else if (key(p.name) === undefined) method = undefined
    }
  }
  return [method && /^[A-Za-z]{1,12}$/.test(method) ? method.toUpperCase() : '', route].filter(Boolean).join(' ')
}

function isSearchParams(receiver: ts.Expression, frame: Frame) {
  const isUrl = ts.isPropertyAccessExpression(receiver) && receiver.name.text === 'searchParams'
  const base = isUrl ? receiver.expression : receiver
  const declaration = ts.isIdentifier(base) && frame.context.checker.getSymbolAtLocation(base)?.valueDeclaration
  const init = declaration && ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent)
    && (declaration.parent.flags & ts.NodeFlags.Const) ? declaration.initializer : base
  return !!init && ts.isNewExpression(init) && globalName(init.expression, isUrl ? 'URL' : 'URLSearchParams', frame)
}

function expectedOperand(callee: ts.Expression, frame: Frame) {
  if (!ts.isPropertyAccessExpression(callee) || !['toMatchObject', 'toEqual', 'toStrictEqual'].includes(callee.name.text)) return false
  const assertion = callee.expression
  if (!ts.isCallExpression(assertion) || !ts.isIdentifier(assertion.expression)) return false
  const root = assertion.expression
  const evidence = symbolEvidence(root, frame.context)
  return (!evidence.declaredInSource && root.text === 'expect') || (evidence.importedNames.includes('expect')
    && evidence.modules.some(m => ['@playwright/test', 'vitest', '@jest/globals', 'expect', 'canary-lab/feature-support/log-marker-fixture'].includes(m)))
}

export function objectPurposeCaption(name: ts.Identifier, context: SemanticContext, resolve: ResolveSuiteHelper): string | undefined {
  const requests = new Set<string>(), argumentsTo = new Set<string>()
  let expected = false, returned = false, query = false, derivedBody = false, directBody = false
  let remaining = 512
  function binding(id: ts.Identifier, path: Path, frame: Frame, derived: boolean, form: Form) {
    const refs = references(frame.context, id)
    if (!refs) return
    // Reassignable helper parameters can describe different values across branches.
    if (refs.some(ref => ts.isBinaryExpression(ref.parent) && ref.parent.left === ref
      && ref.parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && ref.parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment)) return
    for (const ref of refs) {
      if (remaining <= 0) break
      if (ref !== id) follow(ref, path, frame, derived, form)
    }
  }
  function follow(n: ts.Node, path: Path, frame: Frame, derived: boolean, form: Form): void {
    if (remaining <= 0 || path.length > 8) return
    const state = JSON.stringify([derived, form, ...path.map(p => p === element ? null : p)])
    const seen = frame.visited.get(n)
    if (seen?.has(state)) return
    if (seen) seen.add(state)
    else frame.visited.set(n, new Set([state]))
    remaining--
    const p = n.parent
    const next = (node: ts.Node, fields = path, copied = derived, as = form) => follow(node, fields, frame, copied, as)
    if ((ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isTypeAssertionExpression(p)
      || ts.isNonNullExpression(p) || ts.isSatisfiesExpression(p) || ts.isAwaitExpression(p)) && p.expression === n) return next(p)
    if (ts.isConditionalExpression(p) && (p.whenTrue === n || p.whenFalse === n)) return next(p)
    if (ts.isVariableDeclaration(p) && p.initializer === n && ts.isIdentifier(p.name)
      && ts.isVariableDeclarationList(p.parent) && p.parent.flags & ts.NodeFlags.Const) return binding(p.name, path, frame, derived, form)
    if (ts.isArrayLiteralExpression(p)) return next(p, [element, ...path])
    if (ts.isForOfStatement(p) && p.expression === n && path[0] === element && ts.isVariableDeclarationList(p.initializer)) {
      const item = p.initializer.declarations[0]?.name
      if (item && ts.isIdentifier(item)) binding(item, path.slice(1), frame, derived, form)
      if (item && ts.isArrayBindingPattern(item)) {
        const entry = typeof path[1] === 'string' ? item.elements[Number(path[1])] : undefined
        if (entry && ts.isBindingElement(entry) && !entry.dotDotDotToken && ts.isIdentifier(entry.name)) binding(entry.name, path.slice(2), frame, derived, form)
      }
      return
    }
    if (ts.isPropertyAccessExpression(p) && p.expression === n && path[0] === p.name.text) return next(p, path.slice(1))
    if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) || ts.isSpreadAssignment(p)) {
      if (!ts.isObjectLiteralExpression(p.parent)) return
      const spread = ts.isSpreadAssignment(p)
      if (!spread && (ts.isPropertyAssignment(p) ? p.initializer : p.name) !== n) return
      const field = spread ? path[0] : key(p.name)
      if (!spread && field === undefined) return
      // Later properties can replace the tracked value before its consumer sees it.
      if (field !== undefined && p.parent.properties.slice(p.parent.properties.indexOf(p) + 1).some(later =>
        ts.isSpreadAssignment(later) || key(later.name) === undefined || key(later.name) === field)) return
      return next(p.parent, spread ? path : [field!, ...path], derived || (spread && !path.length))
    }
    if (ts.isReturnStatement(p) || ts.isArrowFunction(p) && p.body === n) {
      if (frame.caller) {
        let fn: ts.Node = p
        while (!ts.isFunctionLike(fn) && fn.parent) fn = fn.parent
        if (fn === frame.caller.parameters[0]?.parent) follow(frame.caller.call, path, frame.caller.frame, derived, form)
      } else if (!path.length && form === 'object') returned = true
      return
    }
    if (ts.isNewExpression(p) && p.arguments?.[0] === n && !path.length && globalName(p.expression, 'URLSearchParams', frame)) { query = true; return }
    if (!ts.isCallExpression(p)) return
    const index = p.arguments.indexOf(n as ts.Expression)
    if (index < 0 || p.arguments.slice(0, index + 1).some(ts.isSpreadElement)) return
    const fn = p.expression
    if (index === 1 && form !== 'entry' && path.length === 1 && path[0] === 'body' && globalName(fn, 'fetch', frame)) {
      requests.add(requestTarget(p, frame))
      if (derived) derivedBody = true
      else directBody = true
      return
    }
    if (index === 0 && ts.isPropertyAccessExpression(fn) && fn.name.text === 'stringify'
      && globalName(fn.expression, 'JSON', frame) && p.arguments.length === 1) return next(p, path, derived, 'json')
    if (index === 0 && ts.isPropertyAccessExpression(fn) && fn.name.text === 'entries' && globalName(fn.expression, 'Object', frame))
      return next(p, [element, '1', ...path], true, 'entry')
    if (index === 1 && !path.length && ts.isPropertyAccessExpression(fn) && ['set', 'append'].includes(fn.name.text)
      && isSearchParams(fn.expression, frame)) { query = true; return }
    if (index === 0 && form === 'object' && !path.length && expectedOperand(fn, frame)) { expected = true; return }
    if (!ts.isIdentifier(fn)) return
    if (!frame.caller && form === 'object' && !path.length) argumentsTo.add(fn.text)
    const helper = resolve(fn, frame.context)
    const definition = helper?.body.parent
    if (helper && definition && ts.isFunctionLike(definition)) {
      const parameters = definition.parameters.filter(param => param.name.getText() !== 'this')
      const param = parameters[index]
      if (param && !param.dotDotDotToken && ts.isIdentifier(param.name)) {
        // Limit recursion without conflating calls with different arguments.
        for (let ancestor: Frame | undefined = frame; ancestor; ancestor = ancestor.caller?.frame) {
          if (ancestor.caller?.call === p) return
        }
        binding(param.name, path, { context: helper.semanticContext, caller: { frame, call: p, parameters }, visited: new Map() }, derived, form)
      }
    }
  }
  binding(name, [], { context, visited: new Map() }, false, 'object')
  if (remaining <= 0) return
  if (requests.size) {
    const [target] = requests
    const body = derivedBody ? (directBody ? 'shared request body' : 'base request body') : 'request body'
    return 'Prepare the ' + body + (requests.size === 1 && target ? ' for ' + target : '')
      + (expected ? ' and reuse its fields in the assertion' : '') + '.'
  }
  if (query) return 'Prepare values for the URL query parameters.'
  if (expected) return 'Define the fields the assertion expects.'
  if (returned) return 'Prepare the object to return.'
  if (argumentsTo.size === 1) return 'Prepare the object passed to ' + [...argumentsTo][0] + '.'
}
