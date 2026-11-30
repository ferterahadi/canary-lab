import ts from 'typescript'
import type { SemanticContext } from '../controlled-english/semantic-context'
import { unwrapExpression } from '../unwrap-expression'
import { fetchCaption, objectPurposeCaption } from './object-purpose'
import type { ResolveSuiteHelper } from './suite-helpers'

// Resolve the binding at the call site. A method called mkdirSync on an
// application object, including a shadowed import, can mean something else.
function builtinCall(call: ts.CallExpression, context: SemanticContext) {
  const callee = call.expression
  const member = ts.isPropertyAccessExpression(callee) ? callee : undefined
  const receiver = member?.expression ?? callee
  if (!ts.isIdentifier(receiver) || call.questionDotToken || member?.questionDotToken) return
  const binding = context.checker.getSymbolAtLocation(receiver)?.declarations?.[0]
  if (!binding) return
  let name: string | undefined
  let module: ts.Expression | undefined
  if (member && ts.isImportClause(binding)) {
    module = binding.parent.moduleSpecifier
    name = member.name.text
  } else if (member && ts.isNamespaceImport(binding)) {
    module = binding.parent.parent.moduleSpecifier
    name = member.name.text
  } else if (!member && ts.isImportSpecifier(binding)) {
    module = binding.parent.parent.parent.moduleSpecifier
    name = (binding.propertyName ?? binding.name).text
  } else if (member && ts.isVariableDeclaration(binding) && binding.initializer && ts.isCallExpression(binding.initializer)
    && ts.isVariableDeclarationList(binding.parent) && (binding.parent.flags & ts.NodeFlags.Const)) {
    const requireCall = binding.initializer
    if (!ts.isIdentifier(requireCall.expression) || requireCall.expression.text !== 'require'
      || context.checker.getSymbolAtLocation(requireCall.expression)?.declarations?.some(d => d.getSourceFile() === context.sourceFile)
      || requireCall.arguments.length !== 1) return
    module = requireCall.arguments[0]
    name = member.name.text
  }
  if (!module || !ts.isStringLiteral(module)) return
  return module.text.replace(/^node:/, '') + '.' + name
}

function operation(call: ts.CallExpression, context: SemanticContext): string | undefined {
  const [first, second, third] = call.arguments
  const path = first?.getText()
  switch (builtinCall(call, context)) {
    case 'fs.mkdirSync': {
      if (!first) return
      if (!second) return 'Create the directory ' + path
      if (!ts.isObjectLiteralExpression(second) || second.properties.length !== 1) return
      const option = second.properties[0]
      if (!ts.isPropertyAssignment(option) || option.name.getText().replace(/^['"]|['"]$/g, '') !== 'recursive') return
      if (option.initializer.kind === ts.SyntaxKind.TrueKeyword) return 'Create the directory and any missing parents'
      if (option.initializer.kind === ts.SyntaxKind.FalseKeyword) return 'Create the directory ' + path + ' without creating parents'
      return
    }
    case 'path.join':
      if (first) return 'Join path segments ' + call.arguments.map(arg => arg.getText()).join(', ')
      return
    case 'fs.openSync':
      if (first && second && ts.isStringLiteral(second) && second.text === 'wx')
        return 'Create ' + path + ' for writing only if absent' + (third ? ' (mode ' + third.getText() + ')' : '')
      return
    case 'fs.closeSync':
      if (first) return 'Close file descriptor ' + path
      return
    case 'fs.writeSync':
      if (first && second && call.arguments.length === 2) return 'Write data to file descriptor ' + path
      return
    case 'fs.readFileSync':
      if (first && (!second || ts.isStringLiteral(second))) return 'Read file ' + path + (second ? ' as ' + second.text : '')
      return
  }
}

function expressionCaption(expression: ts.Expression, context: SemanticContext): string {
  const value = unwrapExpression(expression, { unwrapAwait: false })
  if (ts.isAwaitExpression(value) && ts.isCallExpression(value.expression)) {
    const request = fetchCaption(value.expression, context)
    if (request) return request
  }
  if (ts.isAwaitExpression(value)) return 'Wait for ' + value.expression.getText()
  if (ts.isCallExpression(value)) return operation(value, context) ?? 'Call ' + value.getText()
  if (ts.isDeleteExpression(value)) return 'Delete ' + value.expression.getText()
  if (ts.isNewExpression(value)) return 'Construct ' + value.getText().replace(/^new\s+/, '')
  if (ts.isYieldExpression(value)) return value.asteriskToken ? 'Delegate to ' + value.expression?.getText() : value.expression ? 'Yield ' + value.expression.getText() : 'Yield undefined'
  if (ts.isPostfixUnaryExpression(value) || ts.isPrefixUnaryExpression(value)) {
    if (value.operator === ts.SyntaxKind.PlusPlusToken) return 'Increase ' + value.operand.getText() + ' by 1'
    if (value.operator === ts.SyntaxKind.MinusMinusToken) return 'Decrease ' + value.operand.getText() + ' by 1'
  }
  if (ts.isBinaryExpression(value) && value.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
    && value.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
    const { left, right, operatorToken } = value
    if (operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const action = ts.isCallExpression(right) && operation(right, context)
      return action ? action + ' → ' + left.getText() : 'Set ' + left.getText() + ' to ' + right.getText()
    }
    return 'Update ' + value.getText()
  }
  return 'Evaluate ' + value.getText()
}

export function statementCaption(s: ts.Statement, context: SemanticContext, resolve: ResolveSuiteHelper): string | undefined {
  if (ts.isVariableStatement(s)) {
    if (s.declarationList.flags & ts.NodeFlags.Using) return 'Acquire disposable resource ' + s.declarationList.getText()
    const declarations = s.declarationList.declarations
    if (declarations.length !== 1) return 'Declare ' + declarations.map(d => d.getText()).join(', ')
    const {name, initializer} = declarations[0]
    if (!initializer) return 'Declare ' + name.getText()
    const value = unwrapExpression(initializer, { unwrapAwait: false })
    if (ts.isAwaitExpression(value) && ts.isCallExpression(value.expression)) {
      const request = fetchCaption(value.expression, context)
      if (request) return request + ' → ' + name.getText()
    }
    if ((s.declarationList.flags & ts.NodeFlags.Const) && ts.isIdentifier(name) && ts.isObjectLiteralExpression(value)) {
      const caption = objectPurposeCaption(name, context, resolve)
      if (caption) return caption
    }
    const action = ts.isCallExpression(value) && operation(value, context)
    return action ? action + ' → ' + name.getText() : 'Set ' + name.getText() + ' to ' + value.getText()
  }
  if (ts.isExpressionStatement(s)) return expressionCaption(s.expression, context)
  if (ts.isReturnStatement(s)) return s.expression ? 'Return ' + s.expression.getText() : 'Return without a value'
  if (ts.isThrowStatement(s)) {
    const error = s.expression
    if (ts.isNewExpression(error) && error.arguments?.[0] && error.getText().length > 78) {
      const message = error.arguments[0]
      const preview = ts.isTemplateExpression(message) ? message.head.text : ts.isStringLiteral(message) ? message.text : undefined
      if (preview) return 'Throw ' + error.expression.getText() + ' · ' + preview.slice(0, 54).trimEnd() + '…'
    }
    return 'Throw ' + error.getText()
  }
  if (ts.isTryStatement(s)) return 'Attempt the guarded steps'
  if (ts.isDoStatement(s) || ts.isWhileStatement(s)) return 'Repeat while ' + s.expression.getText()
  if (ts.isForStatement(s)) return s.condition ? 'Repeat while ' + s.condition.getText() : 'Repeat unconditionally'
  if (ts.isForOfStatement(s) || ts.isForInStatement(s)) {
    const binding = ts.isVariableDeclarationList(s.initializer) ? s.initializer.declarations[0].name : s.initializer
    const each = ts.isForInStatement(s) ? 'key' : s.awaitModifier ? 'awaited value' : 'value'
    return 'For each ' + each + ' ' + binding.getText() + ' in ' + s.expression.getText()
  }
  if (ts.isSwitchStatement(s)) return 'Choose a case for ' + s.expression.getText()
  if (ts.isBreakStatement(s)) return s.label ? 'Leave ' + s.label.text : 'Leave the loop or switch'
  if (ts.isContinueStatement(s)) return 'Continue the next iteration' + (s.label ? ' of ' + s.label.text : '')
  if (ts.isDebuggerStatement(s)) return 'Pause if a debugger is attached'
  if (ts.isWithStatement(s)) return 'Use ' + s.expression.getText() + ' as the lookup scope'
  if (ts.isLabeledStatement(s)) return 'Enter labeled statement ' + s.label.text
  if (ts.isBlock(s)) return 'Enter block'
  if (ts.isFunctionDeclaration(s)) return 'Define function ' + (s.name?.text ?? '(default)')
  if (ts.isClassDeclaration(s)) return 'Define class ' + (s.name?.text ?? '(default)')
  if (ts.isEnumDeclaration(s)) return 'Declare enum ' + s.name.text
  if (ts.isModuleDeclaration(s)) return 'Declare namespace or module ' + s.name.getText()
  if (ts.isInterfaceDeclaration(s)) return 'Declare interface ' + s.name.text
  if (ts.isTypeAliasDeclaration(s)) return 'Define type ' + s.name.text
  if (ts.isExportAssignment(s)) return 'Export ' + s.expression.getText()
  if (ts.isImportDeclaration(s) || ts.isImportEqualsDeclaration(s) || ts.isExportDeclaration(s))
    return s.getText().replace(/^./, c => c.toUpperCase()).replace(/;$/, '')
}

export function isSourceOnly(s: ts.Statement): boolean {
  return ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEmptyStatement(s)
    || (ts.isFunctionDeclaration(s) && !s.body)
    || (ts.canHaveModifiers(s) && !!ts.getModifiers(s)?.some(m => m.kind === ts.SyntaxKind.DeclareKeyword))
    || (ts.isImportDeclaration(s) && s.importClause?.isTypeOnly === true)
    || (ts.isExportDeclaration(s) && s.isTypeOnly)
    || (ts.isImportEqualsDeclaration(s) && s.isTypeOnly)
}
