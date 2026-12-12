import type { ReadableNode } from '../readable-tests/types'
import type { FlowEdge, FlowTopology } from './flow-graph'

export type Completion = 'normal' | 'return' | 'throw' | 'break' | 'continue'
export interface FinallyPath {
  /** Completion carried into this cleanup. */
  enter?: Completion
  /** Cleanup entries that finished normally and are resuming a pending completion. */
  resume?: string[]
  throws?: true
}

/** Temporary endpoints retain which edges completed a finally block normally.
 * A throw from its last statement may have exactly the same destination. */
export class FinallyEndpoints {
  private entries = new Map<string, { target: string; completion: Completion }>()
  private resumes = new Map<string, { target: string; entry: string }>()
  private thrown = new Map<string, string>()

  throws(target: string) {
    const id = '@throws:' + target
    this.thrown.set(id, target)
    return id
  }

  enter(target: string, completion: Completion) {
    const id = '@enter:' + completion + ':' + target
    this.entries.set(id, { target, completion })
    return id
  }

  continuation(target: string, compile: (resume: string) => string) {
    const id = '@resume:' + this.resumes.size
    const route = { target, entry: '' }
    this.resumes.set(id, route)
    route.entry = compile(id)
    return route.entry
  }

  resolve(edge: FlowEdge): FlowEdge {
    if (!edge.to.startsWith('@')) return edge
    let to = edge.to
    const resume: string[] = []
    let throws = false
    while (true) {
      const route = this.resumes.get(to)
      if (route) {
        resume.push(route.entry)
        to = route.target
        continue
      }
      const failed = this.thrown.get(to)
      if (failed === undefined) break
      throws = true
      to = failed
    }
    const entry = this.entries.get(to)
    if (!resume.length && !entry && !throws) return edge
    return { ...edge, to: entry?.target ?? to, finallyPath: {
      ...(resume.length && { resume }), ...(entry && { enter: entry.completion }), ...(throws && { throws: true }),
    } }
  }
}

const appendLabel = (prefix: string, part: string) => prefix ? prefix + ' · ' + part : part

const entering: Record<Completion, string> = {
  normal: 'Normal completion', return: 'Value ready', throw: 'Error pending', break: 'Break pending', continue: 'Continue pending',
}
const resuming: Record<Completion, string> = {
  normal: 'Continue normally', return: 'Return the saved value', throw: 'Rethrow the original error', break: 'Resume break', continue: 'Resume continue',
}

/** Execution keeps separate continuations. The reader shows each finally
 * statement once, with the pending completion on both sides of cleanup. */
export function sharedFinallyView(graph: FlowTopology, nodes: ReadableNode[]): FlowTopology {
  const outgoing = new Map<string, FlowEdge[]>()
  for (const edge of graph.edges) {
    const edges = outgoing.get(edge.from)
    if (edges) edges.push(edge)
    else outgoing.set(edge.from, [edge])
  }
  const reachable = new Set([graph.entry])
  const pending = new Map<string, Set<Completion>>()
  for (const id of reachable) {
    for (const edge of outgoing.get(id) ?? []) {
      reachable.add(edge.to)
      if (edge.finallyPath?.enter) {
        const reasons = pending.get(edge.to) ?? new Set()
        reasons.add(edge.finallyPath.enter)
        pending.set(edge.to, reasons)
      }
    }
  }

  // Keep a real execution box ID for source selection and helper navigation.
  // Disposal copies have their own semantics and retain their /exit suffix.
  const bySource = new Map<string, string>()
  const visible = new Map<string, string>()
  const boxes = graph.boxes.filter(box => {
    if (!box.sourceId || !reachable.has(box.id)) return !box.sourceId || !box.id.includes('/finally-')
    const suffix = box.id.slice(box.sourceId.length)
    if (!suffix.includes('/finally-')) return true
    const key = box.sourceId + suffix.replace(/\/finally-\d+/g, '')
    const representative = bySource.get(key) ?? box.id
    bySource.set(key, representative)
    visible.set(box.id, representative)
    return representative === box.id
  })
  // A single action can serve as its own finally entry. Keep the group
  // and its fold control for blocks with several statements or branches.
  const single = new Map<string, string>()
  for (const node of nodes) {
    if (node.kind !== 'group' || node.controlRole !== 'finally' || node.children.length !== 1) continue
    const child = node.children[0]
    if (child.kind === 'leaf' || (child.kind === 'group' && child.origin === 'helper')) single.set(node.id, child.id)
  }
  const sourceIds = new Map(boxes.map(box => [box.id, box.sourceId]))
  const omit = new Set<string>()
  const handlers = new Set<string>()
  for (const id of pending.keys()) {
    const box = visible.get(id) ?? id
    const next = outgoing.get(id)
    if (next?.length !== 1 || next[0].kind !== 'next') continue
    const target = next[0].to
    const child = visible.get(target) ?? target
    const expected = single.get(sourceIds.get(box) ?? '')
    if (!expected || sourceIds.get(child) !== expected) continue
    visible.set(id, child)
    handlers.add(child)
    omit.add(id)
  }
  const result = new Map<string, FlowEdge>()
  for (const edge of graph.edges) {
    if (omit.has(edge.from)) continue
    if (!reachable.has(edge.from) && (edge.finallyPath || edge.from.includes('/finally-') || edge.to.includes('/finally-'))) continue
    let paths = [{ label: edge.label, kind: edge.kind }]
    const path = edge.finallyPath
    for (const entry of path?.resume ?? []) {
      paths = paths.flatMap(({ label, kind }) => [...(pending.get(entry) ?? [])].map(reason => ({
        label: appendLabel(label, resuming[reason]),
        kind: kind === 'next' && reason !== 'normal' ? reason : kind,
      })))
    }
    if (path?.throws && !path.resume) {
      paths = [{ kind: edge.kind, label: edge.label && edge.label !== 'Error' ? appendLabel(edge.label, 'Cleanup throws') : 'Cleanup throws' }]
    } else if (path?.enter && !path.resume) {
      const completion = entering[path.enter]
      paths = paths.map(({ kind, label }) => ({ kind, label: appendLabel(label === 'Error' ? '' : label, completion) }))
    }
    for (const { label, kind } of paths) {
      const mapped = { ...edge, from: visible.get(edge.from) ?? edge.from, to: visible.get(edge.to) ?? edge.to, label, kind }
      result.set(JSON.stringify([mapped.from, mapped.to, mapped.kind, label]), mapped)
    }
  }
  return { ...graph, boxes: boxes.filter(b => !omit.has(b.id)).map(b => handlers.has(b.id) ? { ...b, handler: 'finally' } : b), edges: [...result.values()] }
}
