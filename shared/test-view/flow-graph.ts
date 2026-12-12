import { FinallyEndpoints, type Completion, type FinallyPath } from './finally-flow'
import type { ReadableFidelity, ReadableNode, ReadableSource } from '../readable-tests/types'

export type GraphOrigin = { kind: 'working-tree' | 'before' | 'after' } | { kind: 'recorded-run'; runId: string }
export type FlowRange = Omit<ReadableSource, 'snippet'>
export type EdgeKind = 'next' | 'branch' | 'loop-body' | 'loop-exit' | 'loop-back' | 'return' | 'throw' | 'break' | 'continue' | 'exception'
export interface FlowEdge { from: string; to: string; kind: EdgeKind; label: string; finallyPath?: FinallyPath }
export interface FlowBox {
  id: string
  label: string
  shape: 'terminal' | 'decision' | 'io' | 'action' | 'check'
  /** Absent for structural start/end nodes. A cleanup can have several continuations at the same source. */
  sourceId?: string
  range?: FlowRange
  fidelity?: ReadableFidelity
  reason?: string
  boundary?: 'declaration' | 'callback' | 'invocation'
  invocation?: string
  handler?: 'finally'
  collapsedCount?: number
}
export interface FlowTopology { entry: string; exit: string; boxes: FlowBox[]; edges: FlowEdge[] }
export interface InvocationGraph extends FlowTopology {
  id: string
  definition: FlowRange
  parent?: string
}
export interface TestFlowGraph {
  schemaVersion: 1
  origin: GraphOrigin
  case: { file: string; line: number; title: string }
  /** SHA-256 of each complete source file used by this graph. */
  revisions: Record<string, string>
  completeness: 'complete' | 'partial'
  sections: InvocationGraph[]
}

export function flowRange({ snippet: _snippet, ...range }: ReadableSource): FlowRange { return range }

export function flowName(node: ReadableNode) {
  const label = (node.flow?.label ?? node.english?.text ?? node.text).replace(/\s+/g, ' ').trim()
  return label.length > 52 ? label.slice(0, 51).trimEnd() + '…' : label
}

interface Destinations {
  returned: () => string
  failed: () => string
  breakTo?: () => string
  labels?: Map<string, { leave: () => string; repeat?: () => string }>
  continueTo?: () => string
}

/** Apply cleanup to every way out of a lexical scope, including labeled jumps. */
function through(dest: Destinations, cleanup: (id: string, completion: Completion) => string): Destinations {
  const wrap = (get: () => string, completion: Completion) => () => cleanup(get(), completion)
  return {
    returned:wrap(dest.returned, 'return'), failed:wrap(dest.failed, 'throw'),
    breakTo:dest.breakTo && wrap(dest.breakTo, 'break'), continueTo:dest.continueTo && wrap(dest.continueTo, 'continue'),
    labels:dest.labels && new Map([...dest.labels].map(([name, d]) => [name, {leave:wrap(d.leave, 'break'), repeat:d.repeat && wrap(d.repeat, 'continue')}])),
  }
}

/** Compile backwards from continuations. Each helper has its own section:
 * normal completion resumes its call's normal edge, an exception its error edge. */
export function buildFlowTopology(nodes: ReadableNode[], includeSourceOnly = false): FlowTopology {
  const boxes = new Map<string, FlowBox>()
  let edges: FlowEdge[] = []
  const fragments = new Map<string, { node: ReadableNode; suffix: string; exits: FlowEdge[] }>()
  const finalizers = new FinallyEndpoints()
  let extraCleanupPaths = 0
  function terminal(id: string, label: string) {
    boxes.set(id, { id, label, shape: 'terminal' })
    return id
  }
  const end = terminal('end', 'End')
  const errorEnd = () => terminal('error-end', 'End (error)')
  function edge(from: string, to: string, kind: EdgeKind = 'next', label = '') {
    edges.push({ from, to, kind, label })
  }
  function sequence(items: ReadableNode[], next: string, dest: Destinations, suffix: string): string {
    if (items.some(n => n.flow?.resources)) items = items.flatMap(n => n.flow?.resources ?? [n])
    const index = items.findIndex(n => n.flow?.disposal)
    if (index >= 0) {
      const acquire = items[index], dispose = acquire.flow!.disposal!
      const routes = new Map<string, string>()
      function release(target: string, throwing = false) {
        const key = (throwing ? 'throw:' : 'exit:') + target
        const previous = routes.get(key)
        if (previous) return previous
        const id = dispose.id + suffix + '/exit-' + routes.size
        routes.set(key, id)
        boxes.set(id, {id, sourceId:dispose.id, range:flowRange(dispose.source), label:dispose.text, shape:'action'})
        edge(id, target, throwing ? 'throw' : 'next', throwing ? 'Rethrow' : '')
        edge(id, dest.failed(), 'exception', throwing ? 'Suppressed error' : 'Disposal throws')
        return id
      }
      const tail = sequence(items.slice(index + 1), release(next), through(dest, (target, completion) => release(target, completion === 'throw')), suffix)
      // Registration takes effect only after successful acquisition and method lookup.
      const id = acquire.id + suffix
      boxes.set(id, {id, sourceId:acquire.id, range:flowRange(acquire.source), label:acquire.text, shape:'action'})
      edge(id, dest.failed(), 'exception', 'Error')
      edge(id, tail)
      return sequence(items.slice(0, index), id, dest, suffix)
    }
    for (const node of [...items].reverse()) {
      if (node.flow?.sourceOnly && !includeSourceOnly) continue
      const id = node.id + suffix
      const kind = node.flow?.kind
      const helper = node.kind === 'group' && node.origin === 'helper'
      const shape = node.kind === 'loop' || node.kind === 'branch' ? 'decision'
        : kind === 'io' || kind === 'return-io' ? 'io' : kind === 'check' ? 'check' : 'action'
      const reason = node.flow?.reason ?? (node.fidelity === 'unsupported' || node.fidelity === 'unresolved' ? node.text : undefined)
      boxes.set(id, { id, label: flowName(node), shape, sourceId: node.id, range: flowRange(node.source),
        fidelity: node.fidelity, ...(reason ? { reason } : {}), ...(node.flow?.boundary ? { boundary: node.flow.boundary } : {}),
        ...(helper ? { invocation: node.id, boundary: 'invocation' as const } : {}) })
      const successor = next
      const normal = () => successor
      if (node.flow?.evaluation) fragments.set(id, { node, suffix, exits:[] })
      if (node.flow?.mayThrow || node.flow?.evaluation?.edges.some(e => e.to === '$error')) edge(id, dest.failed(), 'exception', 'Error')
      if (node.kind === 'loop') {
        const edgeStart = edges.length
        const repeat = node.increment ? sequence([node.increment], id, dest, suffix) : id
        const labels = new Map(dest.labels)
        for (const label of node.flow?.iterationLabels ?? []) labels.set(label, {leave:normal, repeat:() => repeat})
        const body = sequence(node.children, repeat, { ...dest, labels, breakTo: normal, continueTo: () => repeat }, suffix)
        for (let i = edgeStart; i < edges.length; i++) {
          const back = edges[i]
          if (back.kind === 'next' && finalizers.resolve(back).to === id) { back.kind = 'loop-back'; back.label = 'Repeat' }
        }
        edge(id, body, 'loop-body', 'Yes')
        if (!(node.unconditional ?? (node.loopKind === 'for' && node.flow?.label === 'Repeat'))) edge(id, successor, 'loop-exit', 'No')
        next = node.initializer ? sequence([node.initializer], id, dest, suffix) : node.loopKind === 'do-while' ? body : id
        continue
      }
      if (node.flow?.suspension === 'delegate') {
        edge(id, id, 'loop-back', 'Yields, then resumes')
        edge(id, successor, 'next', 'Delegate completes')
        edge(id, dest.failed(), 'throw', 'Exception escapes')
        edge(id, dest.returned(), 'return', 'Return propagates')
      } else if (node.flow?.suspension) {
        edge(id, successor, 'next', 'next(value)')
        edge(id, dest.failed(), 'throw', 'throw(error)')
        edge(id, dest.returned(), 'return', 'return(value)')
      } else if (node.kind === 'branch') {
        let fallthrough = successor
        for (const path of [...node.paths].reverse()) {
          const clause = path.role === 'case' || path.role === 'default'
          const target = sequence(path.children, clause ? fallthrough : successor, clause ? { ...dest, breakTo: normal } : dest, suffix)
          edge(id, target, 'branch', path.role === 'then' ? 'Yes' : path.role === 'otherwise' ? 'No' : path.text)
          fallthrough = target
        }
        if (!node.paths.some(p => p.role === 'otherwise' || p.role === 'default'))
          edge(id, successor, 'branch', node.paths.some(p => p.role === 'then') ? 'No' : 'No match')
      } else if (node.kind === 'group' && kind === 'try') {
        const handler = node.children.find(n => n.kind === 'group' && n.controlRole === 'catch')
        const cleanup = node.children.find(n => n.kind === 'group' && n.controlRole === 'finally')
        const routes = new Map<string, string>()
        // A single unconditional exit from finally would lose the pending return,
        // throw, break or continue. Share a copy only for identical destinations.
        function viaCleanup(target: string, completion: Completion = 'normal'): string {
          if (!cleanup) return target
          const known = routes.get(target)
          if (known) return finalizers.enter(known, completion)
          if (routes.size && ++extraCleanupPaths > 128) {
            const boundary = cleanup.id + suffix + '/unresolved'
            boxes.set(boundary, { id: boundary, sourceId: cleanup.id, label: 'Inspect cleanup', shape: 'action',
              range: flowRange(cleanup.source), fidelity: 'unresolved', reason: 'Cleanup continuation expansion limit reached' })
            routes.set(target, boundary)
            return boundary
          }
          const finalizer = cleanup
          const exits = { ...dest, failed: () => finalizers.throws(dest.failed()) }
          const entry = finalizers.continuation(target, resume => sequence([finalizer], resume, exits, suffix + '/finally-' + routes.size))
          routes.set(target, entry)
          return finalizers.enter(entry, completion)
        }
        const guarded = cleanup ? through(dest, viaCleanup) : dest
        const after = viaCleanup(successor)
        const caught = handler ? sequence([handler], after, guarded, suffix) : undefined
        const body = node.children.filter(n => n !== handler && n !== cleanup)
        edge(id, sequence(body, after, caught ? { ...guarded, failed: () => caught } : guarded, suffix))
      } else if (node.kind === 'group' && !helper) {
        const after = kind === 'return' ? dest.returned() : successor
        const bodyDest = node.flow?.boundary === 'callback' ? { ...dest, returned: () => after } : dest
        const label = node.flow?.statementLabel
        const labels = label ? new Map(bodyDest.labels).set(label, {leave:normal}) : bodyDest.labels
        edge(id, sequence(node.children, after, { ...bodyDest, labels }, suffix))
      } else if (kind === 'return' || kind === 'return-io') edge(id, dest.returned(), 'return')
      else if (kind === 'throw') edge(id, dest.failed(), 'throw')
      else if (kind === 'break' || kind === 'continue') {
        const named = node.flow?.transferLabel
        const jump = named ? dest.labels?.get(named) : undefined
        const target = kind === 'break' ? (named ? jump?.leave : dest.breakTo) : (named ? jump?.repeat : dest.continueTo)
        if (target) edge(id, target(), kind, named ?? '')
        else boxes.get(id)!.reason = 'Transfer destination unavailable in this scope'
      }
      else if (kind !== 'opaque' && (node.fidelity !== 'unsupported' || node.flow?.boundary === 'declaration')) edge(id, successor)
      if (helper && !node.flow?.mayThrow) edge(id, dest.failed(), 'exception', 'Error')
      next = id
    }
    return next
  }
  const first = sequence(nodes, end, { returned: () => end, failed: errorEnd }, '')
  // Bind each expression exit to the statement's real continuation, including
  // catch/finally and loop back-edges. Incoming edges keep the same entry ID.
  if (fragments.size) edges = edges.filter(edge => {
    const fragment = fragments.get(edge.from)
    if (!fragment) return true
    fragment.exits.push(edge)
    return false
  })
  for (const {node, suffix, exits} of fragments.values()) {
    const plan = node.flow!.evaluation!
    for (const n of plan.nodes) boxes.set(n.id + suffix, {id: n.id + suffix, sourceId:n.id, label:n.text,
      range:flowRange(n.source), fidelity:n.fidelity, shape:n.flow?.kind === 'decision' ? 'decision' : 'action'})
    for (const part of plan.edges) {
      const exit = part.to === '$error' ? exits.find(e => e.kind === 'exception')
        : part.to === '$yes' ? exits.find(e => e.kind === 'loop-body' || e.label === 'Yes')
        : part.to === '$no' ? exits.find(e => e.kind === 'loop-exit' || e.label === 'No')
        : part.to === '$next' ? exits.find(e => e.kind !== 'exception') : undefined
      if (!exit && part.to.startsWith('$')) continue
      edge(part.from + suffix, exit?.to ?? part.to + suffix,
        part.to === '$error' ? 'exception' : part.label ? 'branch' : exit?.kind ?? 'next', part.label || exit?.label)
    }
  }
  const entry = terminal('start', 'Start')
  edge(entry, first)
  return { entry, exit: end, boxes: [...boxes.values()], edges: edges.map(e => finalizers.resolve(e)) }
}

export function buildTestFlowGraph(
  nodes: ReadableNode[], provenance: Pick<TestFlowGraph, 'origin' | 'case' | 'revisions'>, definition: ReadableSource, includeFileDeclarations = false,
): TestFlowGraph {
  const sections: InvocationGraph[] = []
  function section(id: string, body: ReadableNode[], source: ReadableSource, parent?: string) {
    sections.push({ id, definition: flowRange(source), ...(parent ? { parent } : {}), ...buildFlowTopology(body, includeFileDeclarations && id === 'test') })
    function visit(node: ReadableNode) {
      if (node.kind === 'group' && node.origin === 'helper' && node.implementation) {
        section(node.id, node.children, node.implementation.source, id)
      } else if (node.kind === 'branch') node.paths.forEach(path => path.children.forEach(visit))
      else if (node.kind !== 'leaf') node.children.forEach(visit)
    }
    body.forEach(visit)
  }
  section('test', nodes, definition)
  const sizes = new Map(sections.map(s => [s.id, s.boxes.filter(b => b.sourceId).length]))
  for (const current of sections) {
    for (const box of current.boxes) if (box.invocation) box.collapsedCount = sizes.get(box.invocation)
  }
  return { schemaVersion: 1, ...provenance, completeness: sections.some(s => s.boxes.some(b => b.reason)) ? 'partial' : 'complete', sections }
}
