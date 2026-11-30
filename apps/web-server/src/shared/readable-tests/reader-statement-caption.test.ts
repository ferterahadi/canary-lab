import { expect, it } from 'vitest'
import { extractTestsFromSource } from '../ast-extractor'
import { localSourceHelper } from './suite-helpers'
import { diagramLayout } from '../../../../../shared/test-view/slim-flow'

function parse(body: string, imports = '') {
  const result = extractTestsFromSource('example.spec.ts', imports + "\ntest('sample', async () => {\n" + body + '\n})',
    undefined, localSourceHelper, { kind: 'working-tree' })
  return result.tests[0].readable
}

it('describes awaited fetch from its binding and effective options across different helpers', () => {
  const captions = (code: string, imports = '') => parse(code, imports).nodes.map(node => node.flow?.caption)
  expect(captions(`const document = await fetch('/articles', {method: 'PATCH', signal: AbortSignal.timeout(2500)})
const ticket = await fetch(host() + resource, { method: verb, signal: AbortSignal.timeout(30000) })
await fetch(queue)`)).toEqual([
    'Fetch /articles using PATCH (2500 ms timeout) → document',
    'Fetch host() + resource (30 s timeout) → ticket',
    'Fetch queue',
  ])
  expect(captions("const x = await fetch(url, {method: 'DELETE', signal: AbortSignal.timeout(42), ...overrides})")).toEqual(['Fetch url → x'])
  expect(captions("const note = await fetch(key)", "function fetch(key) { return local[key] }")[0]).toMatch(/^Call fetch\(/)
  expect(captions('const x = await fetch(url, { signal: AbortSignal.timeout(100) })', 'const AbortSignal = custom')).toEqual(['Fetch url → x'])
})

it('uses the same wording for renamed helpers and keeps the operands of containment checks', () => {
  for (const name of ['call', 'deliver']) {
    const test = parse(`${name}(region, options); expect(result.tags).toContain(tag)`,
      `function ${name}(target, settings) { send(target, settings) }`)
    expect(test.nodes.map(n => n.flow?.caption)).toEqual([
      'Call ' + name + '(region, options)', 'Check result.tags contains tag',
    ])
  }
})

it('translates Node operations using their actual import and options', () => {
  const test = parse(`disk.mkdirSync(root, { recursive: true })
disk.mkdirSync(root, { recursive: false })
disk.mkdirSync(root, { recursive: setting })
disk.mkdirSync(root, { recursive: true, ...options })
const file = joinParts(root, key)
let fd: number
fd = disk.openSync(file, 'wx', 0o600)
disk.writeSync(fd, payload)
disk.closeSync(fd)
disk.readFileSync(file, 'utf8')
mock.mkdirSync(root, { recursive: true })
{ const disk = mock; disk.mkdirSync(root, { recursive: true }) }`,
    "import disk from 'node:fs'; import { join as joinParts } from 'path'")
  expect(test.nodes.slice(0, 11).map(n => n.flow?.caption)).toEqual([
    'Create the directory and any missing parents', 'Create the directory root without creating parents',
    'Call disk.mkdirSync(root, { recursive: setting })', 'Call disk.mkdirSync(root, { recursive: true, ...options })',
    'Join path segments root, key → file', 'Declare fd', 'Create file for writing only if absent (mode 0o600) → fd',
    'Write data to file descriptor fd', 'Close file descriptor fd', 'Read file file as utf8',
    'Call mock.mkdirSync(root, { recursive: true })',
  ])
  const block = test.nodes.at(-1)!
  expect(block.kind === 'group' && block.children[1].flow?.caption).toBe('Call disk.mkdirSync(root, { recursive: true })')
})

it('retains operands, optional access, comparison types, matcher arguments and units', () => {
  const test = parse(`if (value == 0) return 0
if (value !== "0") return "0"
if (obj?.enabled) submit()
expect(reply.elapsedMs).toBeLessThan(500)
expect(reply.elapsedMs).toBeLessThan(1000)
expect(count).toBeGreaterThanOrEqual(2)
expect(item).toEqual(build(2))
expect(item).not.toEqual("id")
record[key] += 2
delete record[key]
count++
await task()
debugger
throw problem`)
  const labels = test.nodes.map(n => n.flow?.caption)
  expect(labels.slice(0, 7)).toEqual([
    'Check whether value loosely equals 0', 'Check whether value differs from "0"', 'Check whether obj?.enabled is truthy',
    'Check reply.elapsedMs is under 500', 'Check reply.elapsedMs is under 1000', 'Check count is at least 2', 'Check item is build(2)',
  ])
  expect(labels[7]).toContain('.not.toEqual("id")')
  expect(labels.slice(8)).toEqual(['Update record[key] += 2', 'Delete record[key]', 'Increase count by 1',
    'Wait for task()', 'Pause if a debugger is attached', 'Throw problem'])
})

it('retains runtime declarations and omits erased syntax from execution paths', () => {
  const test = parse('type Key = string; interface Row { key: Key }; let key: Key; for (const k in row) { if (k) continue }')
  const graph = test.graph!.sections[0]
  expect(test.nodes.filter(n => n.flow?.sourceOnly)).toHaveLength(3)
  expect(test.nodes.filter(n => n.flow?.sourceOnly).some(n => graph.boxes.some(b => b.sourceId === n.id))).toBe(false)
  expect(test.nodes.at(-2)?.flow?.caption).toBe('Declare key')
  expect(test.nodes.at(-1)?.flow?.caption).toBe('For each key k in row')
})

it('fits distinct catch and finally continuations on one column while retaining the full graph edges', () => {
  const test = parse('try { open() } catch (err) { if (err.code === "BUSY") throw err }\ntry { write() } finally { close() }')
  const topology = test.graph!.sections[0]
  const small = diagramLayout(test.nodes, topology, true)
  const full = diagramLayout(test.nodes, topology)
  expect(new Set(small.nodes.map(n => n.x)).size).toBe(1)
  expect(small.width).toBeLessThan(300)
  const edges = (chart: typeof small) => chart.edges.map(e => [e.from, e.to, e.kind, e.label]).sort()
  expect(edges(small)).toEqual(edges(full))
  for (const role of ['catch', 'finally']) {
    const handler = small.nodes.filter(n => n.source?.kind === 'group' && n.source.controlRole === role)
    expect(small.edges.some(e => handler.some(n => n.id === e.to) && e.kind === 'exception')).toBe(true)
  }
})

it('names each control transfer and preserves constructs with unresolved intent', () => {
  const test = parse(`let a = 1, b = 2
const { key } = record
while (ready()) { break }
do { continue } while (ready())
for (;;) break
for await (const item of stream) submit(item)
switch (kind) { case 'ok': break }
outer: for (;;) break outer
new Worker()
record?.[key]?.(arg)
counter--
return build(value)`)
  expect(test.nodes.map(n => n.flow?.caption)).toEqual([
    'Declare a = 1, b = 2', 'Set { key } to record', 'Repeat while ready()', 'Repeat while ready()',
    'Repeat unconditionally', 'For each awaited value item in stream', 'Choose a case for kind',
    'Enter labeled statement outer', 'Construct Worker()', 'Call record?.[key]?.(arg)', 'Decrease counter by 1',
    'Return build(value)',
  ])
  const loop = test.nodes[2]
  expect(loop.kind === 'loop' && loop.children[0].flow?.caption).toBe('Leave the loop or switch')
  const labeled = test.nodes[7]
  expect(labeled).toMatchObject({kind:'group', flow:{statementLabel:'outer'}, children:[{kind:'loop', flow:{iterationLabels:['outer']}}]})
  expect(labeled.source.snippet).toContain('break outer')
})

it('supports namespace, named and CommonJS filesystem imports and preserves unknown options', () => {
  for (const [binding, prefix] of [
    ["import * as local from 'node:fs'", 'local.mkdirSync'],
    ["import { mkdirSync as make } from 'fs'", 'make'],
    ["const local = require('node:fs')", 'local.mkdirSync'],
  ]) {
    const test = parse(prefix + "(root, { 'recursive': true })", binding)
    expect(test.nodes[0].flow?.caption, binding).toBe('Create the directory and any missing parents')
  }
  const test = parse("const local = require('node:fs'); local.mkdirSync(root, {recursive:true})",
    'function require(name: string) { return mock }')
  expect(test.nodes[1].flow?.caption).toBe('Call local.mkdirSync(root, {recursive:true})')
})

it('includes the subject of no-argument matchers and retains explicit tolerances', () => {
  const test = parse('expect(flags.active).toBeTruthy(); expect(total).toBeCloseTo(5.55, 2)')
  expect(test.nodes.map(n => n.flow?.caption)).toEqual([
    'Check flags.active is truthy', 'Check expect(total).toBeCloseTo(5.55, 2)',
  ])
})

it('follows variants into the request and keeps the original source', () => {
  const test = parse(`const settings = { gatewayName: 'demo', gatewayProvider: 'Example', account: customer }
const outcomes = [
  { body: { ...settings, gatewayName: '' }, status: 400 },
  { body: { ...settings, account: undefined }, status: 422 },
]
for (const row of outcomes) await fetch('/accounts', { method: 'PUT', body: JSON.stringify(row.body) })`)
  const step = test.nodes[0]
  expect(step.flow?.caption).toBe('Prepare the base request body for PUT /accounts.')
  expect(step.source.snippet).toContain("gatewayName: 'demo'")
})

it('keeps similar-looking case tables literal when nothing consumes them', () => {
  const test = parse(`const first = { port: 10 }
const second = { port: 20 }
const mixed = [{ body: { ...first }, status: 400 }, { body: { ...second }, status: 403 }]
const successes = [{ body: { ...first }, status: 400 }, { body: { ...first }, status: 200 }]
const dynamic = [{ body: { ...first }, status: 400 }, { body: { ...first }, status: 404, ...extra }]
const errors = [{ body: { ...second }, status: 400 }, { body: { ...second }, status: 403 }]`)
  expect(test.nodes[0].flow?.caption).toBe('Set first to { port: 10 }')
  expect(test.nodes[1].flow?.caption).toBe('Set second to { port: 20 }')
})

it('infers purpose from the consumer across aliases, helper parameters and returns', () => {
  const imports = `import { expect as verify } from '@playwright/test'
    const relay = (data: unknown) => data
    function submit(path: string, payload: unknown) {
      return fetch(path, { method: 'PATCH', body: JSON.stringify(relay(payload)) })
    }`
  const test = parse(`const value = { enabled: true }
    const alias = value
    const response = await submit('/settings', alias)
    verify(await response.json()).toMatchObject(value)
    const fields = { version: 2 }
    verify(result).toStrictEqual(fields)
    const opaque = { size: 10 }
    await publish(opaque)`, imports)
  expect(test.nodes[0].flow?.caption).toBe('Prepare the request body for PATCH /settings and reuse its fields in the assertion.')
  expect(test.nodes[4].flow?.caption).toBe('Define the fields the assertion expects.')
  expect(test.nodes[6].flow?.caption).toBe('Prepare the object passed to publish.')
})

it('follows the same object through a case table and a direct call', () => {
  const test = parse(`const seed = { flag: true }
    const trials = [{ input: { ...seed, flag: false }, expected: 200 }, { input: { ...seed }, expected: 500 }]
    for (const trial of trials) deliver(trial.input)
    deliver(seed)`, "function deliver(payload) { return fetch('/jobs', { method: 'POST', body: JSON.stringify(payload) }) }")
  expect(test.nodes[0].flow?.caption).toBe('Prepare the shared request body for POST /jobs.')
})

it('recognizes query parameters by their URL consumer', () => {
  const test = parse(`const settings = { mode: 'list' }
    build(settings)
    const extra = { page: '2' }
    new URLSearchParams(extra)`, `function build(data) {
      const url = new URL('/jobs', location.origin)
      for (const [key, val] of Object.entries(data)) url.searchParams.append(key, val)
    }`)
  expect(test.nodes[0].flow?.caption).toBe('Prepare values for the URL query parameters.')
  expect(test.nodes[2].flow?.caption).toBe('Prepare values for the URL query parameters.')
})

it('respects bindings, overrides, serialized comparisons, and helper recursion', () => {
  const test = parse(`const seed = { flag: true }
    { const seed = other; fetch('/wrong', { body: JSON.stringify(seed) }) }
    fetch('/override', { body: JSON.stringify(seed), ...external })
    expect(result).toEqual(JSON.stringify(seed))
    const fake = { count: 3 }
    { const expect = custom; expect(result).toMatchObject(fake) }
    const packet = { count: 4 }
    forward(packet)`, 'function forward(x) { forward(x) }')
  expect(test.nodes[0].flow?.caption).toBe('Set seed to { flag: true }')
  expect(test.nodes[4].flow?.caption).toBe('Set fake to { count: 3 }')
  expect(test.nodes[6].flow?.caption).toBe('Prepare the object passed to forward.')
})

it('retains the comparator across aliases and destructuring and declines unsupported units and origins', () => {
  const test = parse(`const tick = Date.now()
const measured = { width: Date.now() - tick }
const alias = measured
const { width: interval } = alias
expect(interval).toBeLessThanOrEqual(1000)
const minimum = 250
expect(interval).toBeGreaterThan(minimum)
expect(interval / 1000).toBeLessThan(1)
expect(performance.now() - tick).toBeLessThan(50)
const pending = fetch(url)
expect(pending.status).toBe(200)
const unstable = { width: interval }
unstable.width = 77
expect(unstable.width).toBeLessThan(50)
state.saved = new Date(Date.now() - 5_000).toISOString()`)
  expect(test.nodes.map(n => n.flow?.caption)).toEqual(expect.arrayContaining([
    'Check elapsed time is at most 1 second', 'Check elapsed time is greater than 250 ms',
    'Check interval / 1000 is under 1', 'Check performance.now() - tick is under 50',
    'Check pending.status is 200', 'Check unstable.width is under 50',
    'Set state.saved to the ISO timestamp 5 seconds ago',
  ]))
})

it('keeps source for shadowed platform calls, overwritten fields and ambiguous helper exits', () => {
  const test = parse(`const start = performance.now()
expect(performance.now() - start).toBeLessThan(10)
const response = await fetch(url)
expect(response.status).toBe(400)
const sample = { t: Date.now() - Date.now(), ...override }
expect(sample.t).toBeLessThan(20)
expect(maybe()).toBeLessThan(20)`, `const fetch = fake, performance = clock
function maybe() { if (flag) return 7; return Date.now() - Date.now() }`)
  expect(test.nodes.map(n => n.flow?.caption)).toEqual(expect.arrayContaining([
    'Check performance.now() - start is under 10', 'Check response.status is 400',
    'Check sample.t is under 20', 'Check maybe() is under 20',
  ]))
})

it('reads an authored step through its imported symbol and leaves a shadowed step as a call', () => {
  const test = parse("await scenario.step('Prepare the data', async () => { seed() })\n{ const test = custom(); await test.step('ignored', callback) }",
    "import { test as scenario } from '@playwright/test'")
  expect(test.nodes[0].flow?.caption).toBe('Prepare the data')
  const block = test.nodes[1]
  expect(block.kind === 'group' && block.children[1].flow?.caption).toContain("test.step('ignored', callback)")
})
