import { expect, it } from 'vitest'
import type { ReadableTest } from '../../../../../shared/readable-tests/types'
import { buildFlowTopology, type FlowTopology } from '../../../../../shared/test-view/flow-graph'
import { diagramLayout } from '../../../../../shared/test-view/slim-flow'
import { extractTestsFromSource } from '../ast-extractor'
import { reviewStories } from './translator'
import { localSourceHelper } from './suite-helpers'

function read(body: string): ReadableTest {
  return extractTestsFromSource('orchard.spec.ts', "test('orchard', async () => {\n" + body + '\n})', undefined,
    localSourceHelper, {kind:'working-tree'}).tests[0].readable
}
function chart(body: string) {
  const test = read(body)
  const graph = test.graph!.sections[0]
  for (const slim of [true, false]) {
    const rendered = diagramLayout(test.nodes, graph, slim)
    expect(rendered.edges.map(e => [e.from,e.to,e.kind,e.label]).sort()).toEqual(graph.edges.map(e => [e.from,e.to,e.kind,e.label]).sort())
    const ids = new Set(rendered.nodes.map(n => n.id))
    expect(rendered.edges.every(e => ids.has(e.from) && ids.has(e.to))).toBe(true)
  }
  return graph
}
function named(g: FlowTopology, label: string) {
  const matches = g.boxes.filter(b => b.label === label)
  expect(matches.map(b => b.label), label).toEqual([label])
  return matches[0].id
}
function target(g: FlowTopology, from: string, via: string) {
  const edges = g.edges.filter(e => e.from === from && e.label === via)
  expect(edges, from + ' via ' + via).toHaveLength(1)
  return edges[0].to
}

it.each([['&&','Truthy','Falsy'],['||','Falsy','Truthy']])('preserves the bypass destination for %s across renamed calls', (op, evaluate, skip) => {
  for (const [left,right,load] of [['hasToken','isFresh','load'],['inSeason','isRipe','pick']]) {
    const g = chart('if (' + left + ' ' + op + ' ' + right + '()) await ' + load + '();')
    const first = named(g, 'Check whether ' + left + ' is truthy')
    const second = named(g,'Check whether ' + right + '() is truthy')
    const run = named(g,load[0].toUpperCase() + load.slice(1))
    expect(target(g,g.entry,'')).toBe(first)
    expect(target(g,first,evaluate)).toBe(second)
    expect(target(g,first,skip)).toBe(op === '&&' ? g.exit : run)
    expect(target(g,second,'Truthy')).toBe(run)
    expect(target(g,second,'Falsy')).toBe(g.exit)
  }
})

it('retains operand values and joins mutually exclusive alternatives before binding', () => {
  const g = chart('const fruit = cache || pick();')
  const decision = target(g,named(g,'Read cache'),'')
  const bind = named(g,'Bind fruit to the selected value')
  expect(target(g,decision,'Truthy')).toBe(bind)
  expect(target(g,decision,'Falsy')).toBe(named(g,'Call pick()'))
  expect(target(g,named(g,'Call pick()'),'')).toBe(bind)
  const t = chart('const fruit = ripe ? pick() : wait();')
  const gate = named(t,'Check whether ripe is truthy')
  for (const [branch,call] of [['Truthy','pick'],['Falsy','wait']]) {
    expect(target(t,gate,branch)).toBe(named(t,'Call '+call+'()'))
    expect(target(t,named(t,'Call '+call+'()'),'')).toBe(named(t,'Bind fruit to the selected value'))
  }
})

it.each([['??=','Nullish','Present'],['&&=','Truthy','Falsy'],['||=','Falsy','Truthy']])(
  'captures an effectful assignment reference once and writes only on the selected %s path', (op,write,skip) => {
    const g = chart('store()[key()] ' + op + ' refill();')
    const read = named(g,'Read store()[key()] and keep its reference')
    const decide = target(g,read,'')
    expect(target(g,decide,skip)).toBe(g.exit)
    expect(target(g,decide,write)).toBe(named(g,'Call refill()'))
    expect(target(g,named(g,'Call refill()'),'')).toBe(named(g,'Write the result through the saved reference'))
    expect(target(g,named(g,'Write the result through the saved reference'),'')).toBe(g.exit)
  })

it('skips the method and its arguments on a nullish receiver, and uses the fallback only when missing', () => {
  const g = chart('const x = basket()?.take(seed()) ?? refill();')
  const receiver = named(g,'Call basket()')
  const gate = target(g,receiver,'')
  const fallback = named(g,'Call refill()')
  const bind = named(g,'Bind x to the selected value')
  expect(target(g,target(g,gate,'Nullish'),'')).toBe(fallback)
  const lookup = target(g,gate,'Present')
  const method = target(g,lookup,'')
  expect(method).toBe(named(g,'Call the method on its saved receiver with seed()'))
  const check = target(g,method,'')
  expect(target(g,check,'Present')).toBe(bind)
  expect(target(g,check,'Nullish')).toBe(fallback)
  expect(target(g,fallback,'')).toBe(bind)
})

it.each(['break','continue'])('takes a labeled %s through finally to the named outer destination', transfer => {
  const g = chart('outer: while (ready) { while (more) { try { '+transfer+' outer; } finally { clean(); } } } after();')
  const jump = named(g,transfer+' outer')
  const cleanup = target(g,jump,'outer')
  const run = target(g,cleanup,'')
  expect(g.boxes.find(b => b.id === run)?.label).toBe('Clean')
  expect(target(g,run,transfer === 'continue' ? 'Repeat' : '')).toBe(named(g,transfer === 'break' ? 'After' : 'Ready?'))
})

it('keeps dynamic lookup opaque while showing the body and its exit', () => {
  const text = 'function read(x) { return x }\nwith (record) { read(value) }\nafter()'
  const r = reviewStories('scope.js',text,undefined,{side:'after',moduleFile:'scope.js',resolveHelper:localSourceHelper}).fileFlow!
  const g = r.graph!.sections[0]
  const body = named(g,'Evaluate read(value) with dynamic name lookup')
  expect(g.boxes.find(b => b.id === body)?.reason).toContain('runtime object')
  expect(target(g,body,'')).toBe(named(g,'After'))
  expect(r.navigation?.calls.some(c => c.name === 'read')).toBe(false)
})

it('creates an iterator without entering the body and shows each generator entry and resumption separately', () => {
  const r = read('function* harvest() { yield 1; return 2; }\nconst it = harvest();')
  const overview = r.graph!.sections[0]
  expect(overview.boxes.some(b => b.label.includes('Yield'))).toBe(false)
  const definition = r.navigation!.definitions.find(d => d.name === 'harvest')!
  const g = buildFlowTopology(definition.nodes!)
  const first = target(g,g.entry,'')
  const pause = target(g,first,'next(value)')
  expect(definition.nodes!.find(n => n.id === pause)?.flow?.caption).toBe('Yield 1')
  expect(g.boxes.find(b => b.id === target(g,pause,'next(value)'))?.label).toBe('Return 2')
  for (const state of [first,pause]) {
    expect(target(g,state,'return(value)')).toBe(g.exit)
    expect(target(g,state,'throw(error)')).toBe('error-end')
  }
})

it('evaluates class keys before static setup and keeps instance and method work deferred', () => {
  const g = chart('class Ticket extends Base { static seed = make(); [key()] = later(); static { ready(); } read() { serve(); } }')
  const base = named(g,'Evaluate base class Base')
  const key = named(g,'Evaluate member key key()')
  expect(target(g,base,'')).toBe(key)
  expect(target(g,key,'')).toBe(named(g,'Initialize static seed with make()'))
  expect(g.boxes.map(b => b.label).join(' ')).not.toMatch(/later|serve/)
  expect(named(g,'Ready')).toBeTruthy()
})

it('runs enum and namespace initializers in order and skips erased declarations', () => {
  const g = chart('enum Tone {Warm = tick()} namespace Plot {export const n = boot()} namespace Types {export type X=number} const enum C {X=4}')
  const first = named(g,'Initialize Tone.Warm with tick()')
  expect(target(g,first,'')).toBe(named(g,'Define namespace Plot'))
  expect(target(g,named(g,'Define namespace Plot'),'')).toBe(named(g,'Boot'))
  expect(g.boxes.some(b => /Types|enum C/.test(b.label))).toBe(false)
})

it('disposes only registered resources in reverse order on success, return and failure', () => {
  const g = chart('using a = first(), b = second(); if (stop) return; work();')
  const a = named(g,'Acquire a from first()')
  const b = named(g,'Acquire b from second()')
  const label = (id:string) => g.boxes.find(box=>box.id === id)?.label
  expect(target(g,a,'')).toBe(b)
  expect(target(g,a,'Error')).toBe('error-end')
  expect(label(target(g,b,'Error'))).toBe('Dispose a if registered')
  const work = named(g,'Work')
  const ret = named(g,'Return')
  const normal = target(g,work,'')
  const failure = target(g,work,'Error')
  expect(target(g,ret,'')).toBe(normal)
  expect(label(normal)).toBe('Dispose b if registered')
  expect(label(failure)).toBe('Dispose b if registered')
  expect(label(target(g,normal,''))).toBe('Dispose a if registered')
  expect(label(target(g,failure,'Rethrow'))).toBe('Dispose a if registered')
  expect(target(g,target(g,failure,'Suppressed error'),'Rethrow')).toBe('error-end')
  expect(target(g,target(g,normal,''),'')).toBe(g.exit)
  const async = chart('await using tool = acquire(); work(tool);')
  expect(async.boxes.some(b=>b.label === 'Await disposal of tool if registered')).toBe(true)
})

it('sends a resumed value to its binding and keeps delegated iteration open until completion', () => {
  const r = read('function* pulse() { const x = yield 1; return yield* others(x); } const it = pulse();')
  const def = r.navigation!.definitions.find(d => d.name === 'pulse')!
  const g = buildFlowTopology(def.nodes!)
  const pause = named(g, 'Yield 1')
  const bind = named(g, 'Bind x to the resumed value')
  expect(target(g, pause, 'next(value)')).toBe(bind)
  expect(target(g, pause, 'throw(error)')).toBe('error-end')
  const delegate = named(g, 'Delegate to others(x)')
  expect(target(g, delegate, 'Yields, then resumes')).toBe(delegate)
  expect(target(g, delegate, 'Delegate completes')).toBe(named(g, 'Return the delegate’s completion value'))
  expect(target(g, delegate, 'Return propagates')).toBe(g.exit)
})

it('disposes a per-iteration binding before continuing or leaving its loop', () => {
  const g = chart('for (using tool of tools) { if (done) break; continue; } after();')
  const acquire = named(g, 'Acquire tool from the iteration value')
  const loop = g.edges.find(e => e.to === acquire && e.kind === 'loop-body')!.from
  for (const kind of ['break','continue']) {
    const transfer = g.edges.find(e => e.kind === kind)!
    expect(g.boxes.find(b => b.id === transfer.to)?.label).toBe('Dispose tool if registered')
    expect(target(g, transfer.to, kind === 'continue' ? 'Repeat' : '')).toBe(kind === 'break' ? named(g,'After') : loop)
  }
})
