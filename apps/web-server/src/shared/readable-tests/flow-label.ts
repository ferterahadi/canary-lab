import ts from 'typescript'
import type { SemanticContext } from '../controlled-english/semantic-context'
import type { ResolveSuiteHelper } from './suite-helpers'
import { durationText, isoTimeOffset, numericBound, valueOrigin } from './reader-value-origin'
import { statementCaption } from './reader-statement-caption'
import type { ReadableFlowLabel, ReadableNode } from '../../../../../shared/readable-tests/types'
import { authoredStepLabel, callFromExpression, callFromStatement } from './call-syntax'

function words(name: string) {
  return name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase()
}

function title(text: string) { return text.charAt(0).toUpperCase() + text.slice(1) }

function subject(expression: ts.Expression): string {
  if (ts.isAwaitExpression(expression) || ts.isParenthesizedExpression(expression)) return subject(expression.expression)
  if (ts.isCallExpression(expression)) return subject(expression.expression)
  if (ts.isPropertyAccessExpression(expression)) return words(expression.name.text)
  if (ts.isIdentifier(expression)) return words(expression.text)
  if (ts.isStringLiteralLike(expression) || ts.isNumericLiteral(expression)) return expression.text
  return expression.getText()
}

function question(expression: ts.Expression, context: SemanticContext): string {
  const label = authoredStepLabel(callFromExpression(expression), context)
  if (label !== undefined) return label
  if (ts.isBinaryExpression(expression)) {
    const operators: Record<string, string> = { '===': 'is', '==': 'equals', '!==': 'differs from', '<': '<', '>': '>', '<=': '≤', '>=': '≥' }
    if (expression.left.getText() === 'Date.now()' && expression.operatorToken.kind === ts.SyntaxKind.LessThanToken) {
      return `Before ${subject(expression.right)}?`
    }
    return title(`${subject(expression.left)} ${operators[expression.operatorToken.getText()] ?? expression.operatorToken.getText()} ${subject(expression.right)}?`)
  }
  if (ts.isCallExpression(expression) && ts.isPropertyAccessExpression(expression.expression) && expression.expression.name.text === 'ok') return 'Response OK?'
  return title(subject(expression)) + '?'
}

/** Labels describe a single source statement. Its exact syntax and full arguments
 * stay available in the tooltip, including literals too long for a shape. */
export function flowLabel(s: ts.Statement, node: ReadableNode, context: SemanticContext): ReadableFlowLabel {
  if (ts.isIfStatement(s)) return { kind: 'decision', label: question(s.expression, context) }
  if (ts.isSwitchStatement(s)) return { kind: 'decision', label: 'Switch on ' + subject(s.expression) }
  if (ts.isWhileStatement(s) || ts.isDoStatement(s)) return { kind: 'decision', label: question(s.expression, context) }
  if (ts.isForStatement(s)) return { kind: 'decision', label: s.condition ? question(s.condition, context) : 'Repeat' }
  if (ts.isForOfStatement(s) || ts.isForInStatement(s)) return { kind: 'decision', label: 'More ' + subject(s.expression) + '?' }
  if (ts.isTryStatement(s)) return { kind: 'try', label: 'Try' }
  if (ts.isThrowStatement(s)) {
    const message = ts.isNewExpression(s.expression) ? s.expression.arguments?.[0]?.getText() : undefined
    return { kind: 'throw', label: message && /timeout|timed out/i.test(message) ? 'Report timeout' : 'Raise error' }
  }
  if (ts.isBreakStatement(s) || ts.isContinueStatement(s)) {
    return { kind: s.label ? 'opaque' : ts.isBreakStatement(s) ? 'break' : 'continue', label: s.getText().replace(/;$/, '') }
  }
  const call = callFromStatement(s)
  const kind = ts.isReturnStatement(s) ? 'return' : 'action'
  const stepLabel = authoredStepLabel(call, context)
  if (stepLabel !== undefined) return { kind, label: stepLabel }
  const callee = call?.expression
  const method = callee && ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined
  const io = node.english?.semanticCategories?.includes('external-api')
  if (call && method && io && ['get','post','put','patch','delete','head','fetch'].includes(method)) {
    const url = call.arguments[0]
    const target = url && ts.isTemplateExpression(url) ? url.templateSpans.at(-1)?.literal.text : url && subject(url)
    const host = url && ts.isTemplateExpression(url) ? subject(url.templateSpans[0].expression).replace(/ url$/, '') : undefined
    const label = method === 'get' && target === '/' && host ? 'Check ' + host
      : target && target !== '/' ? method.toUpperCase() + ' ' + target : method.toUpperCase() + ' request'
    return { kind: kind === 'return' ? 'return-io' : 'io', label }
  }
  if (call && callee && ts.isPropertyAccessExpression(callee) && node.english?.semanticCategories?.includes('assertion')) {
    const expect = callee.expression
    const actual = ts.isCallExpression(expect) && expect.arguments[0] ? subject(expect.arguments[0]) : 'value'
    const expected = call.arguments[0]
    const relation = ({toBe:'=',toEqual:'=',toMatchObject:'includes',toBeLessThanOrEqual:'≤',toBeGreaterThanOrEqual:'≥',toBeLessThan:'<'} as Record<string,string>)[callee.name.text]
    return { kind: 'check', label: relation && expected ? `Check ${actual} ${relation} ${subject(expected)}` : 'Check ' + words(callee.name.text) }
  }
  if (ts.isReturnStatement(s)) return { kind, label: s.expression ? 'Return ' + subject(s.expression) : 'Return' }
  if (node.kind === 'group' && node.fidelity === 'exact') return { kind, label: node.text }
  if (call && callee) return { kind, label: method === 'json' ? 'Read JSON body' : title(subject(callee)) }
  if (ts.isVariableStatement(s)) return { kind, label: 'Set ' + words(s.declarationList.declarations[0].name.getText()) }
  if (ts.isExpressionStatement(s) && ts.isAwaitExpression(s.expression)) {
    const awaited = s.expression.expression
    const executor = ts.isNewExpression(awaited) && awaited.expression.getText() === 'Promise' ? awaited.arguments?.[0] : undefined
    const timer = executor && ts.isArrowFunction(executor) && ts.isCallExpression(executor.body) ? executor.body : undefined
    const delay = timer?.expression.getText() === 'setTimeout' ? timer.arguments[1] : undefined
    return { kind, label: delay && ts.isNumericLiteral(delay) ? 'Wait ' + Number(delay.text) / 1000 + ' s' : 'Wait' }
  }
  return { kind, label: node.english?.text ?? node.text }
}

/** Keep the compact reading label independent of the execution label used by
 * saved reports and step counters. Units and comparisons come from the AST. */
export function readerCaption(s: ts.Statement, flow: ReadableFlowLabel, context: SemanticContext, node: ReadableNode, resolve: ResolveSuiteHelper): string | undefined {
  const call = callFromStatement(s)
  const callee = call?.expression
  if (authoredStepLabel(call, context) !== undefined) return flow.label
  // A qualified matcher (not/resolves/rejects/custom modifiers) has different
  // semantics. Keep the chain and arguments intact unless its form is known.
  if (flow.kind === 'check' && call && callee && ts.isPropertyAccessExpression(callee)
    && !ts.isCallExpression(callee.expression)) return 'Check ' + call.getText()
  if (flow.kind === 'check' && call && callee && ts.isPropertyAccessExpression(callee) && ts.isCallExpression(callee.expression)) {
    const left = callee.expression.arguments[0], right = call.arguments[0]
    if (!left) return 'Check ' + call.getText()
    const matcher = callee.name.text
    if (!right) {
      const predicates: Record<string, string> = { toBeTruthy: 'is truthy', toBeFalsy: 'is falsy',
        toBeDefined: 'is defined', toBeUndefined: 'is undefined', toBeNull: 'is null', toBeNaN: 'is NaN',
        toBeVisible: 'is visible', toBeHidden: 'is hidden', toBeEnabled: 'is enabled', toBeDisabled: 'is disabled' }
      const predicate = predicates[matcher]
      return predicate ? 'Check ' + left.getText() + ' ' + predicate : 'Check ' + call.getText()
    }
    if (call.arguments.length > 1) return 'Check ' + call.getText()
    const origin = valueOrigin(left, context, resolve)
    const label = origin === 'http-status' ? 'HTTP status' : origin === 'duration' ? 'elapsed time' : left.getText()
    const ms = origin === 'duration' ? numericBound(right, context, resolve) : undefined
    const bound = ms !== undefined && Number.isFinite(ms) ? durationText(ms) : expectedValue(right)
    if (matcher === 'toContain') return 'Check ' + left.getText() + ' contains ' + expectedValue(right)
    if (matcher === 'toBe' || matcher === 'toEqual') {
      if (ts.isCallExpression(right) && ts.isPropertyAccessExpression(right.expression) && right.expression.name.text === 'any'
        && ts.isIdentifier(right.expression.expression) && ts.isIdentifier(callee.expression.expression)
        && right.expression.expression.text === callee.expression.expression.text && right.arguments.length === 1) {
        const constructor = right.arguments[0]
        if (ts.isIdentifier(constructor) && ['String', 'Number', 'Boolean', 'Function', 'Symbol', 'BigInt'].includes(constructor.text)
          && !context.checker.getSymbolAtLocation(constructor))
          return 'Check ' + label + ' is a ' + constructor.text.toLowerCase()
      }
      return 'Check ' + label + ' is ' + bound
    }
    const comparison: Record<string,string> = { toBeGreaterThan:'is greater than',toBeGreaterThanOrEqual:'is at least',
      toBeLessThan:'is under',toBeLessThanOrEqual:'is at most' }
    if (comparison[matcher]) return 'Check ' + label + ' ' + comparison[matcher] + ' ' + bound
    return 'Check ' + left.getText() + ' with ' + matcher + '(' + call.arguments.map(a => a.getText()).join(', ') + ')'
  }
  if (ts.isIfStatement(s)) {
    const condition = s.expression
    if (ts.isBinaryExpression(condition)) {
      const operators: Record<string, string> = { '===': 'is', '!==': 'differs from', '==': 'loosely equals', '!=': 'does not loosely equal',
        '<': 'is less than', '<=': 'is at most', '>': 'is greater than', '>=': 'is at least' }
      const relation = operators[condition.operatorToken.getText()]
      if (relation) {
        const left = condition.left, right = condition.right
        return 'Check whether ' + left.getText() + ' ' + relation + ' ' + expectedValue(right)
      }
    }
    return 'Check whether ' + condition.getText() + ' is truthy'
  }
  if ((flow.kind === 'io' || flow.kind === 'return-io') && call && callee && ts.isPropertyAccessExpression(callee)) {
    const verb = callee.name.text.toUpperCase()
    const route = call.arguments[0]?.getText()
    if (verb === 'FETCH') return (flow.kind === 'return-io' ? 'Return response from ' : 'Fetch ') + call.getText()
    return (flow.kind === 'return-io' ? 'Return response from ' : 'Send ') + verb + (route ? ' ' + route : ' request')
  }
  if (ts.isExpressionStatement(s) && ts.isBinaryExpression(s.expression) && s.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    const {left,right} = s.expression
    const offset = isoTimeOffset(right, context)
    if (offset !== undefined) return 'Set ' + left.getText() + ' to the ISO timestamp ' + durationText(offset) + ' ago'
  }
  if (node.kind === 'group' && node.origin === 'helper' && call && callee) {
    const args = call.arguments.map(a => a.getText()).join(', ')
    const first = call.arguments[0]?.getText()
    const preview = args.length <= 38 ? args : first && first.length <= 28 && call.arguments.length > 1 ? first + ', …' : '…'
    return 'Call ' + callee.getText() + '(' + preview + ')'
  }
  return statementCaption(s, context, resolve)
}

function expectedValue(value: ts.Expression) {
  return ts.isStringLiteralLike(value) ? JSON.stringify(value.text) : value.getText()
}
