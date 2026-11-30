import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { extractTestsFromSource } from '../ast-extractor'
import { suiteHelperResolver } from './suite-helpers'

let dir: string
beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'flow-suite-'))) })
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

function extract(source: string) {
  return extractTestsFromSource(path.join(dir, 'probe.spec.ts'), source, undefined, suiteHelperResolver(dir)).tests[0].readable.nodes
}

it('relates immutable literal arguments and a single title substitution to their exact bindings', () => {
  fs.writeFileSync(path.join(dir, 'settings.ts'), "export const route = '/entries'")
  const source = [
    "import { route as endpoint } from './settings'",
    "const reason = 'Already present'",
    "let mutable = 1",
    "function check(...args) {}",
    "for (const item of items) {",
    '  test(`validate ${item} now`, () => {',
    "    check(endpoint, reason, item, mutable, lookup())",
    "    { const item = read(); check(item) }",
    "  })",
    '  test(`validate ${item} / ${item}`, () => { check(item) })',
    "}",
  ].join('\n')
  const [one, ambiguous] = extractTestsFromSource(path.join(dir, 'inputs.spec.ts'), source, undefined,
    suiteHelperResolver(dir), { kind: 'recorded-run', runId: 'example' }).tests
  const hints = { 0: { kind: 'constant', literal: '"/entries"' }, 1: { kind: 'constant', literal: '"Already present"' },
    2: { kind: 'title', prefix: 'validate ', suffix: ' now' } }
  expect(one.readable.navigation?.calls[0].argumentHints).toEqual(hints)
  expect(one.readable.nodes[0]).toMatchObject({ implementation: { argumentHints: hints } })
  expect(one.readable.navigation?.calls.at(-1)?.argumentHints).toBeUndefined()
  expect(ambiguous.readable.navigation?.calls[0].argumentHints).toBeUndefined()
})

it('resolves the bound import through a local helper and retains the definition file, lines and exit', () => {
  const helper = path.join(dir, 'health.ts')
  fs.writeFileSync(helper, [
    'export async function poll(deadline: number) {',
    '  while (Date.now() < deadline) {',
    '    if (healthy()) return',
    '  }',
    '  throw new Error("timeout")',
    '}',
  ].join('\n'))
  const nodes = extract("import {poll as wait} from './health'\nasync function recover() { await wait(3000) }\ntest('probe', async () => { await recover() })")
  expect(nodes[0]).toMatchObject({ kind: 'group', children: [{ kind: 'group',
    implementation: {
      source: { file: helper, startLine: 1, endLine: 6, snippet: expect.stringContaining('throw new Error("timeout")') },
      story: { steps: [{ kind: 'flow', flowKind: 'loop', source: { file: helper, startLine: 2 } }, { source: { startLine: 5 } }] },
    }, children: [
    { kind: 'loop', flow: { label: 'Before deadline?' }, source: { file: helper, startLine: 2 },
      children: [{ kind: 'branch', paths: [{ children: [{ flow: { kind: 'return' } }] }] }] },
    { flow: { kind: 'throw', label: 'Report timeout' } },
  ] }] })
})

it('respects bindings, recursion, and the retained suite boundary', () => {
  const root = path.join(dir, 'suite')
  fs.mkdirSync(root)
  fs.writeFileSync(path.join(dir, 'other.ts'), 'export function read() { external() }')
  fs.symlinkSync(path.join(dir, 'other.ts'), path.join(root, 'linked.ts'))
  fs.writeFileSync(path.join(root, 'local.ts'), 'export function recurse() { recurse() }')
  const source = [
    "import {read} from './linked'",
    "import {recurse} from './local'",
    "test('bound', async ({recurse}) => { await read(); await recurse() })",
    "test('cycle', async () => { recurse() })",
  ].join('\n')
  const [bound, cycle] = extractTestsFromSource(path.join(root, 'example.spec.ts'), source, undefined, suiteHelperResolver(root)).tests
  expect(bound.readable.nodes.map(n => n.kind)).toEqual(['leaf', 'leaf'])
  expect(cycle.readable.nodes[0]).toMatchObject({ kind: 'group', children: [{ fidelity: 'unresolved' }] })
})

it('uses the authored Playwright labels at the loop and timer source lines', () => {
  const nodes = extract([
    "test('poll', async () => {",
    "  while (await test.step('Before deadline?', async () => Date.now() < deadline)) {",
    "    await test.step('Wait 3 s', () => new Promise<void>(r => setTimeout(r, 3000)))",
    "  }",
    "})",
  ].join('\n'))
  expect(nodes).toMatchObject([{ kind: 'loop', source: { startLine: 2 }, flow: { label: 'Before deadline?' },
    children: [{ source: { startLine: 3 }, flow: { label: 'Wait 3 s' } }] }])
})

it('derives an object caption from the helper in the inspected revision', () => {
  const file = path.join(dir, 'case.spec.ts')
  const helper = path.join(dir, 'adapter.ts')
  const source = "import { send as deliver } from './adapter'\ntest('use object', () => { const seed = { key: 3 }; deliver(seed) })"
  function caption() {
    return extractTestsFromSource(file, source, undefined, suiteHelperResolver(dir), { kind: 'working-tree' })
      .tests[0].readable.nodes[0].flow?.caption
  }
  fs.writeFileSync(helper, "export const send = (input) => fetch('/items', { method: 'PUT', body: JSON.stringify(input) })")
  expect(caption()).toBe('Prepare the request body for PUT /items.')
  fs.writeFileSync(helper, "import { expect } from '@playwright/test'; export function send(input) { expect(result).toMatchObject(input) }")
  expect(caption()).toBe('Define the fields the assertion expects.')
})

it('resolves nested calls to destructured CommonJS exports and honors shadowing and module boundaries', () => {
  const root = path.join(dir, 'suite')
  fs.mkdirSync(root)
  fs.writeFileSync(path.join(dir, 'foreign.cjs'), 'exports.read = function read() { return 99 }')
  fs.symlinkSync(path.join(dir, 'foreign.cjs'), path.join(root, 'escape.cjs'))
  const helpers = path.join(root, 'library.cjs')
  fs.writeFileSync(helpers, 'function score(values) { return values.length }\nmodule.exports = { score }')
  const file = path.join(root, 'orchard.spec.ts')
  const source = [
    "const {score: rank} = require('./library.cjs')",
    "const {read} = require('./escape.cjs')",
    'const {missing} = require(moduleName)',
    "test('sample', () => {",
    '  expect(rank(pick())).toEqual(3); read(); missing()',
    "  { const require = customLoader; const {score} = require('./library.cjs'); score() }",
    "  { let {score} = require('./library.cjs'); score() }",
    '})',
  ].join('\n')
  const test = extractTestsFromSource(file, source, undefined, suiteHelperResolver(root), { kind: 'working-tree' }).tests[0]
  expect(test.readable.navigation?.calls).toMatchObject([{ name: 'rank', line: 5, arguments: ['pick()'] }])
  expect(test.readable.navigation?.definitions).toMatchObject([{ source: { file: helpers, startLine: 1 } }])
})
