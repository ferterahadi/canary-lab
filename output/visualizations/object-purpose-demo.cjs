// Run from the Canary checkout with: node -r tsx/cjs output/visualizations/object-purpose-demo.cjs
// This read-only prototype analyzes five small TypeScript programs. It never executes them.
const ts = require('typescript')
const { compileSemanticSource } = require('../../apps/web-server/src/shared/controlled-english/semantic-context.ts')

const declaration = "const value = { serverName: 'demo', serverProvider: 'MetaCloud' }"
const helper = [
  'async function submit(payload: unknown) {',
  "  return fetch('/servers', { method: 'POST', body: JSON.stringify(payload) })",
  '}',
].join('\n')
const compare = 'expect(await response.json()).toMatchObject(value)'
const examples = {
  request: [helper, 'const response = await submit(value)'],
  expected: ['', compare],
  both: [helper, 'const response = await submit(value)\n' + compare],
  spread: [helper, "const variant = { ...value, serverName: '' }\nawait submit(variant)"],
  unknown: ['', 'await publish(value)'],
}

function analyze(source, bindingName = 'value') {
  const { sourceFile, checker } = compileSemanticSource('purpose-example.ts', source)
  const bySymbol = new Map()
  let initial
  function visit(node) {
    if (ts.isIdentifier(node)) {
      const symbol = checker.getSymbolAtLocation(node)
      if (symbol) {
        if (!bySymbol.has(symbol)) bySymbol.set(symbol, [])
        bySymbol.get(symbol).push(node)
        if (ts.isVariableDeclaration(node.parent) && node === node.parent.name
          && node.text === bindingName && node.parent.initializer && ts.isObjectLiteralExpression(node.parent.initializer)) initial = symbol
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  if (!initial) throw Error('Select a declared object literal')
  const facts = []
  const globalName = (node, name) => ts.isIdentifier(node) && node.text === name && !checker.getSymbolAtLocation(node)
  const importsExpect = node => checker.getSymbolAtLocation(node)?.declarations?.some(d =>
    ts.isImportSpecifier(d) && (d.propertyName ?? d.name).text === 'expect'
      && d.parent.parent.parent.moduleSpecifier.text === '@playwright/test')
  const member = (node, name) => ts.isPropertyAccessExpression(node) && node.name.text === name
  const property = (object, name) => object.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === name)?.initializer

  function followExpression(node, path, ancestors, derived) {
    const parent = node.parent
    if (ts.isVariableDeclaration(parent) && parent.initializer === node && ts.isIdentifier(parent.name)
      && parent.parent.flags & ts.NodeFlags.Const) {
      return followBinding(parent.name, path.concat('Bind ' + parent.name.text), ancestors, derived)
    }
    if (ts.isSpreadAssignment(parent) && ts.isObjectLiteralExpression(parent.parent)) {
      return followExpression(parent.parent, path.concat('Spread into a new object'), ancestors, true)
    }
    if (ts.isPropertyAssignment(parent) && parent.initializer === node && parent.name.getText() === 'body') {
      const options = parent.parent
      const call = options.parent
      const route = ts.isCallExpression(call) && call.arguments[1] === options && call.arguments[0]
      const method = property(options, 'method')
      if (route && globalName(call.expression, 'fetch')) {
        const target = method && ts.isStringLiteralLike(method) && ts.isStringLiteralLike(route)
          ? method.text + ' ' + route.text : 'the ' + (method && ts.isStringLiteralLike(method) ? method.text + ' ' : '') + 'request'
        facts.push({ role: 'body', target, route: route.getText(), derived, path: path.concat('fetch → body') })
      }
      return
    }
    if (!ts.isCallExpression(parent)) return
    const index = parent.arguments.indexOf(node)
    if (index < 0) return
    const fn = parent.expression
    if (index === 0 && member(fn, 'stringify') && globalName(fn.expression, 'JSON')) {
      return followExpression(parent, path.concat('JSON.stringify'), ancestors, derived)
    }
    if (index === 0 && member(fn, 'toMatchObject') && ts.isCallExpression(fn.expression) && importsExpect(fn.expression.expression)) {
      facts.push({ role: 'expected', path: path.concat('toMatchObject → expected fields') })
      return
    }
    const definition = checker.getResolvedSignature(parent)?.declaration
    if (definition && ts.isFunctionDeclaration(definition) && definition.body && definition.parameters[index]
      && ts.isIdentifier(definition.parameters[index].name)) {
      const parameter = definition.parameters[index].name
      return followBinding(parameter, path.concat(fn.getText() + ' → parameter ' + parameter.text), ancestors, derived)
    }
    facts.push({ role: 'argument', target: fn.getText(), path: path.concat(fn.getText() + ' → argument ' + (index + 1)) })
  }
  function followBinding(identifier, path, ancestors, derived) {
    const symbol = checker.getSymbolAtLocation(identifier)
    if (!symbol || ancestors.has(symbol)) return
    const next = new Set([...ancestors, symbol])
    for (const ref of bySymbol.get(symbol) ?? []) {
      if (ref !== identifier) followExpression(ref, path, next, derived)
    }
  }
  followBinding(initial.valueDeclaration.name, [bindingName], new Set(), false)
  return facts
}

function caption(facts) {
  const body = facts.find(f => f.role === 'body')
  const expected = facts.some(f => f.role === 'expected')
  const argument = facts.find(f => f.role === 'argument')
  if (body) {
    if (!expected && !body.derived && body.target.startsWith('the ')) return 'Prepare the body for ' + body.target + '.'
    const phrase = body.derived ? 'Set the starting fields' : 'Prepare the request body'
    return phrase + ' for ' + body.target + (expected ? ' and reuse its fields in the assertion' : '') + '.'
  }
  if (expected) return 'Define the fields the assertion expects.'
  if (argument) return 'Prepare the object passed to ' + argument.target + '.'
  return 'Define the object.'
}

function buildExamples() {
  return Object.fromEntries(Object.entries(examples).map(([id, [definition, use]]) => {
    const headers = "import { expect } from '@playwright/test'\nimport { publish } from './external'\n"
    const parameters = id === 'expected' ? 'response: Response' : ''
    const source = headers + definition + '\nasync function example(' + parameters + ') {\n' + declaration + '\n' + use + '\n}'
    const facts = analyze(source)
    return [id, { declaration, use, definition, paths: facts.map(f => f.path), caption: caption(facts) }]
  }))
}
module.exports = { analyze, caption, buildExamples }
if (require.main === module) console.log(JSON.stringify(buildExamples(), null, 2))
