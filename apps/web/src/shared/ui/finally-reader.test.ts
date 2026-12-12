import { expect, it } from 'vitest'
import { extractTestsFromSource } from '../../../../web-server/src/shared/ast-extractor'
import { flowSections } from '@shared/test-view/flow-layout'
import { diagramLayout } from '@shared/test-view/slim-flow'
import { foldedTopology } from './test-flow-layout'
import { readerModel } from './test-reader-model'

function read(body: string, legacy = false) {
  const file = 'archive.spec.ts'
  const test = extractTestsFromSource(file, "test('archive', () => {\n" + body + '\n})', undefined, undefined, { kind: 'working-tree' }).tests[0]
  const sections = flowSections(test.readable.nodes, test.readable.graph)
  if (legacy) for (const edge of sections[0].topology!.edges) delete edge.finallyPath
  return readerModel(test, file, sections[0], sections).section
}

it.each([
  { make: 'build', release: 'close', legacy: false },
  { make: 'readArchive', release: 'unlock', legacy: true },
])('shares one $release call through return, rethrow and replacement in both sizes', ({ make, release, legacy }) => {
  const section = read('try { return ' + make + '() } finally { ' + release + '() }', legacy)
  for (const sidebar of [true, false]) {
    const graph = diagramLayout(section.nodes, section.topology, sidebar)
    const close = graph.nodes.filter(b => b.source?.source.snippet === release + '()')
    expect(close).toHaveLength(1)
    const exits = graph.edges.filter(e => e.from === close[0].id)
    expect(exits.map(e => [e.label, e.kind, e.to]).sort()).toEqual([
      ['Cleanup throws', 'exception', 'error-end'],
      ['Rethrow the original error', 'throw', 'error-end'],
      ['Return the saved value', 'return', 'end'],
    ])
    const guarded = graph.nodes.find(b => b.source?.source.snippet.startsWith('return ' + make))!
    const incoming = graph.edges.filter(e => e.from === guarded.id)
    expect(incoming.map(e => e.label).sort()).toEqual(['Error pending', 'Value ready'])
    expect(incoming.every(e => e.to === close[0].id)).toBe(true)
    expect(guarded.label).toBe('Prepare to return ' + make + '()')
    const ids = new Set(graph.nodes.map(b => b.id))
    expect(graph.edges.every(e => ids.has(e.from) && ids.has(e.to))).toBe(true)
  }
})

it('distinguishes normal completion and return even when both reach End', () => {
  const { topology } = read('try { if (cached) return cached } finally { unlock() }')
  expect(topology.edges.map(e => e.label)).toEqual(expect.arrayContaining(['Continue normally', 'Return the saved value']))
  expect(topology.edges.some(e => e.label === 'Rethrow the original error')).toBe(false)
})

it.each(['return replacement', 'throw replacement'])('discards the pending result when finally executes %s', statement => {
  const { topology } = read('try { return build() } finally { ' + statement + ' }')
  expect(topology.edges.some(e => e.finallyPath?.resume)).toBe(false)
  const override = topology.boxes.find(box => box.range?.startColumn && box.label.toLowerCase().includes('replacement'))!
  expect(topology.edges.filter(e => e.from === override.id).map(e => e.to)).toEqual([statement.startsWith('throw') ? 'error-end' : 'end'])
})

it('keeps separate source calls and routes an inner cleanup failure through the outer finally', () => {
  const { topology } = read('try { try { return build() } finally { close() } } finally { close() }')
  const close = topology.boxes.filter(b => b.label.includes('close()'))
  expect(close).toHaveLength(2)
  const [inner, outer] = close.sort((a, b) => a.range!.startColumn! - b.range!.startColumn!)
  const exit = topology.edges.find(e => e.from === inner.id && e.label === 'Cleanup throws')!
  expect(exit.to).toBe(outer.id)
  expect(topology.edges.some(e => e.from === outer.id && e.label === 'Cleanup throws' && e.to === 'error-end')).toBe(true)
})

it('opens a saved fold for a finally wrapper that is now represented by its action', () => {
  const section = read('try { return build() } finally { close() }', true)
  const attempt = section.nodes[0]
  if (attempt.kind !== 'group') throw new Error('Expected try group')
  const cleanup = attempt.children.find(n => n.kind === 'group' && n.controlRole === 'finally')!
  expect(foldedTopology(section, [cleanup.id]).topology).toEqual(section.topology)
})
