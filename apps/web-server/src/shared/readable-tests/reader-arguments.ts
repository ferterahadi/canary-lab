import ts from 'typescript'
import type { ReaderArgumentHint, ReaderArguments } from '../../../../../shared/readable-tests/types'
import type { SemanticContext } from '../controlled-english/semantic-context'
import { constantBinding } from './reader-bindings'
import { isTestCall, testFunctionBody } from '../test-declaration'
import { unwrapExpression } from '../unwrap-expression'
import type { ResolveSuiteHelper } from './suite-helpers'

function argumentHint(expr: ts.Expression, context: SemanticContext, resolve?: ResolveSuiteHelper): ReaderArgumentHint | undefined {
  const name = unwrapExpression(expr, { unwrapAwait: false })
  if (!ts.isIdentifier(name)) return
  const binding = constantBinding(name, context, resolve)
  if (!binding) return
  if (binding.initializer) {
    const value = unwrapExpression(binding.initializer, { unwrapAwait: false })
    if (ts.isStringLiteralLike(value)) return { kind: 'constant', literal: JSON.stringify(value.text) }
    if (ts.isNumericLiteral(value) || ts.isBigIntLiteral(value) ||
      [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(value.kind))
      return { kind: 'constant', literal: value.getText() }
    return
  }
  // A single substitution of the same immutable loop binding can be read back
  // from the recorded title. Multiple substitutions have ambiguous boundaries.
  if (!ts.isForOfStatement(binding.parent.parent)) return
  for (let parent: ts.Node | undefined = name.parent; parent; parent = parent.parent) {
    if (!ts.isCallExpression(parent) || !isTestCall(parent) || !testFunctionBody(parent)) continue
    const title = parent.arguments[0]
    if (!title || !ts.isTemplateExpression(title) || title.templateSpans.length !== 1) return
    const span = title.templateSpans[0]
    if (ts.isIdentifier(span.expression) && context.checker.getSymbolAtLocation(span.expression) === context.checker.getSymbolAtLocation(name))
      return { kind: 'title', prefix: title.head.text, suffix: span.literal.text }
    return
  }
}

export function readerArguments(call: ts.CallExpression, context: SemanticContext, resolve?: ResolveSuiteHelper): ReaderArguments {
  const hints: Record<number, ReaderArgumentHint> = {}
  call.arguments.forEach((arg, index) => {
    const hint = argumentHint(arg, context, resolve)
    if (hint) hints[index] = hint
  })
  return { arguments: call.arguments.map(arg => arg.getText()), ...(Object.keys(hints).length && { argumentHints: hints }) }
}
