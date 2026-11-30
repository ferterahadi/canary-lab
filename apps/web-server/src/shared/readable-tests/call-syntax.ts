import { unwrapExpression } from '../unwrap-expression'
import ts from 'typescript'
import { symbolEvidence, type SemanticContext } from '../controlled-english/semantic-context'

export function unwrapCallExpression(expression: ts.Expression): ts.Expression {
  return unwrapExpression(expression, { unwrapAwait: true })
}

export function callFromExpression(expression: ts.Expression): ts.CallExpression | undefined {
  const unwrapped = unwrapCallExpression(expression)
  return ts.isCallExpression(unwrapped) ? unwrapped : undefined
}

export function callFromStatement(statement: ts.Statement): ts.CallExpression | undefined {
  const expression = ts.isExpressionStatement(statement)
    ? statement.expression
    : ts.isReturnStatement(statement)
      ? statement.expression
      : ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1
        ? statement.declarationList.declarations[0].initializer
        : undefined
  return expression ? callFromExpression(expression) : undefined
}

export function authoredStepLabel(call?: ts.CallExpression, context?: SemanticContext): string | undefined {
  if (
    !call
    || !ts.isPropertyAccessExpression(call.expression)
    || !ts.isIdentifier(call.expression.expression)
    || call.expression.name.text !== 'step'
  ) {
    return undefined
  }
  const root = call.expression.expression
  const binding = context && symbolEvidence(root, context)
  // A relative fixture may re-export Playwright's test under an alias.
  if (binding?.declaredInSource) {
    if (!binding.importedNames.includes('test') || !binding.modules.some(m => m === '@playwright/test'
      || m === 'playwright/test' || m === 'canary-lab/feature-support/log-marker-fixture' || /^\.{1,2}\//.test(m))) return
  } else if (root.text !== 'test') return
  const label = call.arguments[0]
  return label && ts.isStringLiteralLike(label) ? label.text : undefined
}

export function authoredStep(statement: ts.Statement, context?: SemanticContext): { label: string; body: ts.Block } | undefined {
  const call = callFromStatement(statement)
  const label = authoredStepLabel(call, context)
  const callback = call?.arguments[1]
  if (
    label === undefined
    || !callback
    || (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback))
    || !ts.isBlock(callback.body)
  ) {
    return undefined
  }
  return { label, body: callback.body }
}

