import ts from 'typescript'
import type { ExpressionFlow, ReadableLeafNode, ReadableSource } from '../../../../../shared/readable-tests/types'

const logical = new Map<ts.SyntaxKind, 'and' | 'or' | 'nullish'>([
  [ts.SyntaxKind.AmpersandAmpersandToken, 'and'], [ts.SyntaxKind.BarBarToken, 'or'], [ts.SyntaxKind.QuestionQuestionToken, 'nullish'],
])
const assignment = new Map<ts.SyntaxKind, 'and' | 'or' | 'nullish'>([
  [ts.SyntaxKind.AmpersandAmpersandEqualsToken, 'and'], [ts.SyntaxKind.BarBarEqualsToken, 'or'], [ts.SyntaxKind.QuestionQuestionEqualsToken, 'nullish'],
])

function unwrap(expr: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr) ||
    ts.isTypeAssertionExpression(expr) || ts.isSatisfiesExpression(expr)) expr = expr.expression
  return expr
}
function splitExpression(input: ts.Expression): boolean {
  const x = unwrap(input)
  return ts.isBinaryExpression(x) && (logical.has(x.operatorToken.kind) || assignment.has(x.operatorToken.kind)) ||
    ts.isConditionalExpression(x) || ts.isOptionalChain(x) || ts.isAwaitExpression(x) && splitExpression(x.expression)
}

/** A value passed along an edge is the result already evaluated on that path.
 * In particular, selecting the left operand or writing a reference must never
 * introduce a second read, method invocation, getter, or computed-key lookup. */
export function expressionFlow(statement: ts.Statement, owner: string, source: (n: ts.Node) => ReadableSource,
  canThrow: (n: ts.Node) => boolean): ExpressionFlow | undefined {
  let input: ts.Expression | undefined
  let finish: string | undefined
  let target: ts.Node = statement
  let reference: ts.Expression | undefined
  const guard = ts.isIfStatement(statement) || ts.isWhileStatement(statement) || ts.isDoStatement(statement) || ts.isForStatement(statement)
  if (guard) input = ts.isForStatement(statement) ? statement.condition : statement.expression
  else if (ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1 &&
    !(statement.declarationList.flags & ts.NodeFlags.Using)) {
    const d = statement.declarationList.declarations[0]
    input = d.initializer
    finish = 'Bind ' + d.name.getText() + ' to the selected value'
    target = d.name
  } else if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) {
    input = statement.expression
    finish = ts.isThrowStatement(statement) ? 'Throw the selected value' : 'Return the selected value'
  } else if (ts.isExpressionStatement(statement)) {
    input = unwrap(statement.expression)
    if (ts.isBinaryExpression(input) && input.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      reference = input.left
      finish = 'Write the selected value to ' + reference.getText()
      target = reference
      input = input.right
    }
  }
  if (!input || !splitExpression(input)) return
  const nodes: ReadableLeafNode[] = []
  const edges: ExpressionFlow['edges'] = []
  function box(at: ts.Node, label: string, exits: [string, string][], throws = false) {
    const id = owner + '/expr-' + nodes.length
    const kind = exits.length > 1 ? 'decision' : 'action'
    nodes.push({ id, kind: 'leaf', role: 'action', source: source(at), text: label, fidelity: 'derived',
      flow: { kind, label, caption: label } })
    for (const [to, edge] of exits) edges.push({ from: id, to, label: edge })
    if (throws) edges.push({ from: id, to: '$error', label: 'Error' })
    return id
  }
  const action = (x: ts.Node, label: string, next: string, throws = false) => box(x, label, [[next,'']], throws)
  function check(at: ts.Node, subject: string, test: 'truthy' | 'nullish', yes: string, no: string, throws = false) {
    const nullish = test === 'nullish'
    return box(at, 'Check whether ' + subject + (nullish ? ' is null or undefined' : ' is truthy'),
      [[yes, nullish ? 'Nullish' : 'Truthy'], [no, nullish ? 'Present' : 'Falsy']], throws)
  }
  function condition(input: ts.Expression, yes: string, no: string): string {
    const x = unwrap(input)
    if (ts.isBinaryExpression(x)) {
      const op = logical.get(x.operatorToken.kind)
      if (op === 'and') return condition(x.left, condition(x.right, yes, no), no)
      if (op === 'or') return condition(x.left, yes, condition(x.right, yes, no))
    }
    if (ts.isConditionalExpression(x)) return condition(x.condition, condition(x.whenTrue, yes, no), condition(x.whenFalse, yes, no))
    if (ts.isOptionalChain(x)) return optional(x, check(x, 'the selected value', 'truthy', yes, no), no)
    if (splitExpression(x)) return value(x, check(x, 'the selected value', 'truthy', yes, no))
    return check(x, x.getText(), 'truthy', yes, no, canThrow(x))
  }
  function optional(x: ts.OptionalChain, next: string, onMissing = next) {
    const missing = action(x, 'Use undefined', onMissing)
    // Build from the outside in: the first optional receiver guards all
    // remaining links in this chain. Parentheses end an optional chain.
    let part: ts.Expression = x
    let entry = next
    while (ts.isOptionalChain(part)) {
      if (ts.isNonNullExpression(part)) { part = part.expression; continue }
      const receiver: ts.Expression = part.expression
      const label = ts.isCallExpression(part)
        ? (ts.isPropertyAccessExpression(receiver) || ts.isElementAccessExpression(receiver)
          ? 'Call the method on its saved receiver' : 'Call the selected function') +
          (part.arguments.length ? ' with ' + part.arguments.map(a => a.getText()).join(', ') : '')
        : ts.isPropertyAccessExpression(part) ? 'Read property ' + part.name.text : 'Read property at ' + part.argumentExpression.getText()
      entry = action(part, label, entry, true)
      if (part.questionDotToken) entry = check(receiver, 'the receiver or callee', 'nullish', missing, entry)
      part = receiver
    }
    return value(part, entry)
  }
  function value(input: ts.Expression, next: string): string {
    const x = unwrap(input)
    if (ts.isBinaryExpression(x)) {
      const op = logical.get(x.operatorToken.kind)
      const write = assignment.get(x.operatorToken.kind)
      if (op || write) {
        const operation = op ?? write!
        const rhs = value(x.right, write ? action(x.left, 'Write the result through the saved reference', next, true) : next)
        const decide = check(x.left, write ? 'the current value' : 'the left value', operation === 'nullish' ? 'nullish' : 'truthy',
          operation === 'or' ? next : rhs, operation === 'or' ? rhs : next)
        const left = unwrap(x.left)
        if (!write && ts.isOptionalChain(left)) return optional(left, decide, operation === 'and' ? next : rhs)
        return write ? action(x.left, 'Read ' + x.left.getText() + ' and keep its reference', decide, true) : value(x.left, decide)
      }
    }
    if (ts.isConditionalExpression(x)) return condition(x.condition, value(x.whenTrue, next), value(x.whenFalse, next))
    if (ts.isOptionalChain(x)) return optional(x, next)
    if (ts.isAwaitExpression(x)) return value(x.expression, action(x, 'Await the selected value', next, true))
    const caption = (ts.isCallExpression(x) ? 'Call ' : 'Read ') + x.getText()
    return action(x, caption, next, canThrow(x))
  }
  const done = finish ? action(target, finish, '$next', !!reference || ts.isObjectBindingPattern(target) || ts.isArrayBindingPattern(target)) : '$next'
  let entry = guard ? condition(input, '$yes', '$no') : value(input, done)
  if (reference) entry = action(reference, 'Locate ' + reference.getText() + ' for assignment', entry, canThrow(reference))
  // Kahn ordering also keeps a shared join below both arms in the slim column.
  const count = new Map(nodes.map(n => [n.id, 0]))
  const byId = new Map(nodes.map(n => [n.id, n]))
  const outgoing = new Map<string, string[]>()
  for (const e of edges) if (count.has(e.to)) {
    count.set(e.to, count.get(e.to)! + 1)
    const targets = outgoing.get(e.from) ?? []
    targets.push(e.to)
    outgoing.set(e.from, targets)
  }
  const sorted: ReadableLeafNode[] = [], ready = [entry]
  for (let i = 0; i < ready.length; i++) {
    const id = ready[i]
    sorted.push(byId.get(id)!)
    for (const to of outgoing.get(id) ?? []) {
      const left = count.get(to)! - 1
      count.set(to, left)
      if (!left) ready.push(to)
    }
  }
  const entryNode = byId.get(entry)!
  entryNode.id = owner
  for (const edge of edges) if (edge.from === entry) edge.from = owner
  return { nodes: sorted, edges, entry: owner }
}
