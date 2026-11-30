import { expect, it } from 'vitest'
import { extractTestsFromSource } from '../ast-extractor'
import { localSourceHelper } from './suite-helpers'

function read(body: string, helpers = '') {
  const source = helpers + "\ntest('example', () => {\n" + body + '\n})'
  return extractTestsFromSource('sample.spec.ts', source, undefined, localSourceHelper, { kind: 'working-tree' }).tests[0].readable
}

it('keeps parameter declarations separate from each invocation, including a nested call', () => {
  const t = read("make('first'); make('second', 'fr'); use(make('nested'))", `function make(this: void, name: string, language = 'en', ...tags: string[]) {
    return { name, language, category: 'STANDARD', components: [{ type: 'TEXT', text: name }] }
  }`)
  expect(t.navigation?.definitions[0].parameters).toEqual([
    { name: 'name', type: 'string' }, { name: 'language', defaultValue: "'en'" }, { name: 'tags', type: 'string[]', rest: true },
  ])
  expect(t.navigation?.calls.map(call => call.arguments)).toEqual([["'first'"], ["'second'", "'fr'"], ["'nested'"]])
  const first = t.nodes[0]
  expect(first.kind === 'group' && first.implementation?.arguments).toEqual(["'first'"])
  const flow = first.kind === 'group' ? first.children[0].flow : undefined
  expect(flow?.caption).toBe("Return category 'STANDARD' with one item in components (type 'TEXT')")
  expect(flow?.values?.rows).toContainEqual(['name', 'name'])
})

it('turns a literal matrix into a concise story and an inspectable set of pairs', () => {
  const t = read(`const problem = 'Too long'
const cases = [
  [{ ...valid, name: 'BAD' }, 'Invalid'],
  [{ ...valid, parts: [] }, 'Empty'],
  [{ ...valid, parts: [{ type: 'BODY', text: 'x'.repeat(1025) }] }, problem],
  [{ ...valid }, 'OK'],
]
for (const [input, message] of cases) submit(input, message)`)
  const flow = t.nodes[1].flow!
  expect(flow.caption).toBe('Prepare 4 cases pairing input with message')
  expect(t.story?.steps.map(s => s.text)).toContain(flow.caption)
  expect(flow.values).toMatchObject({ total: 4, columns: ['Changes from valid', 'message'],
    rows: [["name = 'BAD'", 'Invalid'], ['parts = an empty list', 'Empty'], ["parts = [{type = 'BODY', text = 'x' repeated 1025 times}]", 'Too long'], ['No overrides', 'OK']] })
  expect(t.nodes[1].source.snippet).toContain('repeat(1025)')
})

it('keeps ambiguous pairs neutral and counts spread operands as source entries', () => {
  const t = read(`let result = 'Mutable'
const pairs = [[1, result], [2, f()], [3, 'ok'], [4, 0]]
const merged = [...left, item, ...right, last]`)
  expect(t.nodes[1].flow?.values).toMatchObject({ caption: 'Prepare 4 pairs for pairs', columns: ['First value', 'Second value'] })
  expect(t.nodes[1].flow?.values?.rows.slice(0, 2)).toEqual([['1', 'result'], ['2', 'f()']])
  expect(t.nodes[2].flow?.caption).toBe('Build merged from 4 source entries')
})

it('uses the actual field names of a returned record and keeps multiple possible tags neutral', () => {
  const first = read('box(input)', "function box(id) { return { id, family: 'A', rows: [{ kind: 'B', id }] } }").nodes[0]
  expect(first.kind === 'group' && first.children[0].flow?.caption).toBe("Return family 'A' with one item in rows (kind 'B')")
  const second = read('box(input)', "function box(id) { return { id, family: 'A', color: 'red', rows: [{ kind: 'B' }] } }").nodes[0]
  expect(second.kind === 'group' && second.children[0].flow?.caption).toBe('Return an object with 4 fields')
})
