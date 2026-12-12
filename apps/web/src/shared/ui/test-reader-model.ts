import type { ExtractedTest } from '@shared/extracted-test'
import type { ReaderCall, ReaderValueTable, ReadableNode, ReadableSource, ReadableTest } from '@shared/readable-tests/types'
import { readableStorySequenceEntries } from '@shared/readable-tests/story-source-map'
import { sharedFinallyView } from '@shared/test-view/finally-flow'
import { buildFlowTopology } from '@shared/test-view/flow-graph'
import { sectionNodes, type FlowSection } from '@shared/test-view/flow-layout'
import { testViewSource } from '@shared/test-view/render-model'

export function definitionFor(section: FlowSection, test: ReadableTest) {
  const range = section.implementation?.source
  return test.navigation?.definitions.find(
    (d) => d.id === section.id || (range && d.source.file === range.file && d.bodyOffset === range.startOffset)
  )
}

export function readerSections(sections: FlowSection[], test: ReadableTest): FlowSection[] {
  const result = [...sections]
  for (const def of test.navigation?.definitions ?? []) {
    const existing = sections.find(
      (s) => s.implementation?.source.file === def.source.file && s.implementation.source.startOffset === def.bodyOffset
    )
    result.push({
      id: def.id,
      label: def.name + '()',
      nodes: existing?.nodes ?? def.nodes ?? [],
      implementation: { source: def.source, story: existing?.implementation?.story ?? def.story ?? { steps: [] } },
    })
  }
  return result
}

export const changeLabels = {
  added: '+ Added',
  removed: '− Removed',
  modified: '~ Modified',
  inside: '↳ Changed inside',
}
export type StepChange = { kind: keyof typeof changeLabels; detail?: string }

export interface ReaderStep {
  values?: ReaderValueTable
  change?: StepChange
  side?: 'before' | 'after'
  order?: number
  id: string
  source: ReadableSource
  label: string
  kind: 'check' | 'action' | 'helper' | 'decision'
  helper?: string
  nestedCalls?: ReaderCall[]
  depth: number
}

export function readerModel(test: ExtractedTest, file: string, section: FlowSection, sections: FlowSection[]) {
  const def = definitionFor(section, test.readable)
  const definition = def?.source ?? section.implementation?.source
  const source = definition
    ? {
        file: definition.file,
        startLine: definition.startLine,
        endLine: definition.endLine,
        source: definition.snippet,
        lineMap: definition.snippet
          .split('\n')
          .map((_, i) => ({ sourceLine: definition.startLine + i, sourceLines: [definition.startLine + i] })),
      }
    : section.id !== 'test'
      ? { file, startLine: 0, endLine: 0, source: '', lineMap: [] }
      : testViewSource(test.readable.navigation ? { ...test, codeDisplay: undefined } : test, file)
  const nodes = sectionNodes(section)
  const children = sections.filter((s) => s.parent === section.id)
  function callTarget(call: ReaderCall) {
    const child = children.find((s) => {
      const n = nodes.find((n) => n.id === s.id)
      return n && n.source.startLine <= call.line && call.line <= n.source.endLine
        && (call.line !== n.source.startLine || call.column >= (n.source.startColumn ?? 1))
        && (call.line !== n.source.endLine || call.column < (n.source.endColumn ?? Infinity))
        && definitionFor(s, test.readable)?.id === call.target
    })
    return { ...call, target: child?.id ?? call.target }
  }
  const savedCalls = section.id === 'test' ? test.readable.navigation?.calls : def?.calls
  const calls: ReaderCall[] =
    savedCalls?.map(callTarget) ??
    children.flatMap((child) => {
      const n = nodes.find((n) => n.id === child.id)
      const match = n?.source.snippet.match(/(?:^|\bawait\s+|=\s*)([\w$]+)\s*\(/)
      return n && match
        ? [{ name: match[1], line: n.source.startLine, column: n.source.startColumn ?? 1, target: child.id }]
        : []
    })
  let topology = section.topology ?? buildFlowTopology(section.nodes)
  if (nodes.some(n => n.kind === 'group' && n.controlRole === 'finally')) {
    // Older recorded graphs retain the source nodes but lack completion metadata.
    if (section.topology && !topology.edges.some(e => e.finallyPath)) {
      const retained = new Set(topology.boxes.map(b => b.sourceId))
      topology = buildFlowTopology(section.nodes, nodes.some(n => n.flow?.sourceOnly && retained.has(n.id)))
    }
    topology = sharedFinallyView(topology, nodes)
  }
  const ranks = new Map<string, number>()
  function depth(list: ReadableNode[], level: number) {
    for (const n of list) {
      ranks.set(n.id, level)
      if (n.kind === 'branch') for (const p of n.paths) depth(p.children, level + 1)
      else if (n.kind === 'loop' || (n.kind === 'group' && n.origin !== 'helper')) depth(n.children, level + 1)
    }
  }
  depth(section.nodes, 0)
  const bySource = new Map(nodes.map((node) => [node.id, node]))
  // A block and its statements overlap. Attach each call to its innermost
  // visible statement, including calls on continuation lines.
  const innermost = nodes.filter(n => n.source.file === source.file)
    .sort((a, b) => (ranks.get(b.id) ?? 0) - (ranks.get(a.id) ?? 0) || a.source.snippet.length - b.source.snippet.length)
  const owned = new Map<string, ReaderCall[]>()
  for (const call of calls) {
    const owner = innermost.find(({ source: s }) => s.startLine <= call.line && call.line <= s.endLine &&
      (s.startLine !== call.line || call.column >= (s.startColumn ?? 1)) &&
      (s.endLine !== call.line || call.column < (s.endColumn ?? Infinity)))
    if (owner) {
      const list = owned.get(owner.id) ?? []
      list.push(call)
      owned.set(owner.id, list)
    }
  }
  const pendingReturns = new Set(topology.edges.filter(e => e.finallyPath?.enter === 'return' && !e.finallyPath.resume).map(e => e.from))
  const stepByBox = new Map<string, ReaderStep>()
  const boxes = topology.boxes.map((box) => {
    const node = box.sourceId && bySource.get(box.sourceId)
    if (!node) return box
    const call =
      calls.find((c) => c.target === node.id) ??
      (node.kind === 'leaf'
        ? calls.find(
            (c) =>
              c.direct &&
              c.line === node.source.startLine &&
              c.column >= (node.source.startColumn ?? 1) &&
              (c.line !== node.source.endLine || c.column < (node.source.endColumn ?? Infinity))
          )
        : undefined)
    const helper = call?.target ?? (children.some((s) => s.id === node.id) ? node.id : undefined)
    const nestedCalls = owned.get(node.id)?.filter(c => c !== call)
    let label = node.flow?.caption ?? box.label.replaceAll('`', '')
    if (pendingReturns.has(box.id) && node.flow?.kind === 'return') {
      label = label.replace(/^Return\b/, 'Prepare to return')
    }
    stepByBox.set(box.id, {
      id: box.id,
      source: node.source,
      values: node.flow?.values,
      label,
      helper,
      ...(nestedCalls?.length && { nestedCalls }),
      depth: ranks.get(node.id) ?? 0,
      kind: helper ? 'helper' : box.shape === 'decision' ? 'decision' : box.shape === 'check' ? 'check' : 'action',
    })
    return { ...box, label }
  })
  const steps = [...stepByBox.values()].sort(
    (a, b) => a.source.startLine - b.source.startLine || (a.source.startColumn ?? 0) - (b.source.startColumn ?? 0)
  )
  const story = section.id === 'test' ? test.readable.story : section.implementation?.story
  const notes = readableStorySequenceEntries(story?.steps ?? []).filter((e) => e.item.role === 'note')
  const hints = new Map<string, string>()
  const noteEndingAt = new Map(notes.map(({ item }) => [item.source.endLine, item]))
  for (const step of steps) {
    const comments: string[] = []
    let note = noteEndingAt.get(step.source.startLine - 1)
    while (note) {
      comments.unshift(note.source.snippet)
      note = noteEndingAt.get(note.source.startLine - 1)
    }
    if (comments.length) hints.set(step.id, comments.join('\n'))
  }
  return { source, calls, steps, notes, hints, stepByBox, section: { ...section, topology: { ...topology, boxes } } }
}
export type ReaderModel = ReturnType<typeof readerModel>
