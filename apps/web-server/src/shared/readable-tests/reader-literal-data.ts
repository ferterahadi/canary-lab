import ts from 'typescript'
import { unwrapExpression } from '../unwrap-expression'
import type { ReaderValueTable } from '../../../../../shared/readable-tests/types'

const rowLimit = 100
function preview(node: ts.Node) {
  const text = node.getText()
  return text.length > 240 ? text.slice(0, 237) + '…' : text
}

function displayValue(node: ts.Expression, checker: ts.TypeChecker) {
  if (ts.isStringLiteralLike(node)) return node.text.length > 240 ? preview(node) : node.text
  if (ts.isIdentifier(node)) {
    const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration
    if (declaration && ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent)
      && (declaration.parent.flags & ts.NodeFlags.Const) && declaration.initializer && ts.isStringLiteralLike(declaration.initializer))
      return declaration.initializer.text.length > 240 ? preview(declaration.initializer) : declaration.initializer.text
  }
  return preview(node)
}

function pairNames(statement: ts.VariableStatement, binding: ts.Identifier) {
  const parent = statement.parent
  if (!ts.isBlock(parent) && !ts.isSourceFile(parent)) return
  const loop = parent.statements[parent.statements.indexOf(statement) + 1]
  if (!loop || !ts.isForOfStatement(loop) || !ts.isIdentifier(loop.expression) || loop.expression.text !== binding.text
    || !ts.isVariableDeclarationList(loop.initializer)) return
  const names = loop.initializer.declarations[0]?.name
  if (!names || !ts.isArrayBindingPattern(names) || names.elements.length !== 2) return
  const fields = names.elements.map(e => ts.isBindingElement(e) && !e.dotDotDotToken && ts.isIdentifier(e.name) ? e.name.text : undefined)
  if (fields[0] && fields[1]) return [fields[0], fields[1]]
}

function caseValue(expr: ts.Expression): string {
  if (ts.isCallExpression(expr) && ts.isPropertyAccessExpression(expr.expression)
    && expr.expression.name.text === 'repeat' && ts.isStringLiteralLike(expr.expression.expression)
    && expr.arguments.length === 1 && ts.isNumericLiteral(expr.arguments[0]))
    return preview(expr.expression.expression) + ' repeated ' + expr.arguments[0].text + ' times'
  if (ts.isArrayLiteralExpression(expr) && expr.elements.length === 0) return 'an empty list'
  if (ts.isArrayLiteralExpression(expr) && expr.elements.length <= 3)
    return '[' + expr.elements.map(caseValue).join(', ') + ']'
  if (ts.isObjectLiteralExpression(expr) && expr.properties.length <= 4) {
    const fields = expr.properties.filter(ts.isPropertyAssignment)
    if (fields.length !== expr.properties.length) return preview(expr)
    const tag = fields.find(p => p.name.getText() === 'type' && ts.isStringLiteralLike(p.initializer))
    if (tag && ts.isStringLiteralLike(tag.initializer)) {
      const values = fields.filter(p => p !== tag).map(p => p.name.getText() + ' = ' + caseValue(p.initializer))
      return tag.initializer.text + (values.length ? ' (' + values.join(', ') + ')' : '')
    }
  }
  return preview(expr)
}

function baseName(expr: ts.Expression) {
  const first = ts.isObjectLiteralExpression(expr) && expr.properties[0]
  if (first && ts.isSpreadAssignment(first) && ts.isIdentifier(first.expression)) return first.expression.text
}

function arrayTable(statement: ts.VariableStatement, name: ts.Identifier, array: ts.ArrayLiteralExpression, checker: ts.TypeChecker): ReaderValueTable {
  const entries = array.elements
  const pairs = entries.filter(ts.isArrayLiteralExpression)
  const total = entries.length
  if (pairs.length && pairs.length === total && pairs.every(p => p.elements.length === 2 && p.elements.every(e => !ts.isSpreadElement(e) && !ts.isOmittedExpression(e)))) {
    const names = pairNames(statement, name)
    const base = baseName(pairs[0].elements[0])
    const sharedBase = base && pairs.every(p => baseName(p.elements[0]) === base) ? base : undefined
    const rows = pairs.slice(0, rowLimit).map((p): [string, string] => {
      const [input, value] = p.elements
      const overrides = sharedBase && ts.isObjectLiteralExpression(input) ? input.properties.slice(1) : undefined
      return [overrides ? overrides.map(prop => ts.isPropertyAssignment(prop)
        ? prop.name.getText() + ' = ' + caseValue(prop.initializer) : preview(prop)).join(', ') || 'No overrides' : preview(input), displayValue(value, checker)]
    })
    const caption = names && sharedBase && names[1] === 'message' ? 'Pair ' + total + ' ' + names[0] + ' variations with messages'
      : names ? 'Prepare ' + total + ' cases pairing ' + names[0] + ' with ' + names[1]
      : 'Prepare ' + total + ' pairs for ' + name.text
    return { caption, total, columns: [sharedBase ? 'Changes from ' + sharedBase : names?.[0] ?? 'First value', names?.[1] ?? 'Second value'], rows }
  }
  const caption = entries.some(e => ts.isSpreadElement(e)) ? 'Build ' + name.text + ' from ' + total + ' source entries'
    : 'Prepare ' + total + ' entries for ' + name.text
  return { caption, total, columns: ['Entry', 'Expression'], rows: entries.slice(0, rowLimit).map((e, i) => [String(i + 1), ts.isOmittedExpression(e) ? '(empty slot)' : preview(e)]) }
}

function returnedObject(object: ts.ObjectLiteralExpression): ReaderValueTable | undefined {
  const properties = object.properties.filter((p): p is ts.PropertyAssignment | ts.ShorthandPropertyAssignment =>
    ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p))
  if (properties.length < 2 || properties.length !== object.properties.length) return
  const rows = properties.slice(0, rowLimit).map((p): [string, string] => [p.name.getText(), ts.isPropertyAssignment(p) ? preview(p.initializer) : p.name.getText()])
  const category = properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === 'category')
  const components = properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === 'components')
  let caption = 'Return an object with ' + properties.length + ' fields'
  if (category && ts.isPropertyAssignment(category) && ts.isStringLiteralLike(category.initializer)
    && components && ts.isPropertyAssignment(components) && ts.isArrayLiteralExpression(components.initializer)) {
    const items = components.initializer.elements
    const single = items.length === 1 && ts.isObjectLiteralExpression(items[0]) ? items[0] : undefined
    const type = single?.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === 'type')
    if (type && ts.isPropertyAssignment(type) && ts.isStringLiteralLike(type.initializer)
      && single?.properties.every(p => ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)))
      caption = 'Return category ' + category.initializer.text + ' with one ' + type.initializer.text + ' component'
  } else if (properties.length < 4 && object.getWidth() < 100) return
  return { caption, columns: ['Returned field', 'Value expression'], total: properties.length, rows }
}

export function returnedData(expr: ts.Expression) {
  const value = unwrapExpression(expr, { unwrapAwait: false })
  return ts.isObjectLiteralExpression(value) ? returnedObject(value) : undefined
}

/** Reader projection only. Exact expressions and the canonical statement remain available in Code. */
export function literalData(node: ts.Node, checker: ts.TypeChecker): ReaderValueTable | undefined {
  if (ts.isReturnStatement(node) && node.expression) return returnedData(node.expression)
  if (!ts.isVariableStatement(node) || node.declarationList.declarations.length !== 1) return
  const binding = node.declarationList.declarations[0]
  const array = binding.initializer && unwrapExpression(binding.initializer, { unwrapAwait: false })
  if (array && ts.isIdentifier(binding.name) && ts.isArrayLiteralExpression(array)
    && (array.elements.length >= 4 || array.getWidth() > 160)) return arrayTable(node, binding.name, array, checker)
}
