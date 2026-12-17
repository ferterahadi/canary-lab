import {useEffect, useMemo, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {SidebarTestReader} from '@/shared/ui/SidebarTestReader'
import {Modal} from '@/shared/ui/Overlays'
import {bootstrapTheme} from '@/shared/lib/theme'
import {questions, groups} from './questions.mjs'

const numberOf = q => questions.indexOf(q)+1
const fileOf = q => q.id+'.ts'
const callbackCaption = 'Send the order'
const empty = new Map()
function questionData(q) {
  const file = fileOf(q), lines = q.source.split('\n')
  function at(range) {
    const [startLine,endLine] = Array.isArray(range) ? range : [range,range]
    return {file, startLine,endLine, snippet:lines.slice(startLine-1,endLine).join('\n')}
  }
  const nodes = q.steps.map(([id,text,line])=>({id,text, source:at(line), kind:'leaf', role:'action',fidelity:'derived'}))
  const terminals = {start:'Start',end:'End','error-end':'Uncaught'}
  const terminalIds = [...new Set(q.edges.flatMap(([from,to])=>[from,to]).filter(id=>id in terminals))]
  const topology = {entry:'start',exit:'end',boxes:[
    ...terminalIds.map(id=>({id,label:terminals[id],shape:'terminal'})),
    ...nodes.map((n,i)=>({id:n.id,sourceId:n.id,label:n.text,shape:q.steps[i][3]??'action',range:n.source})),
  ],edges:q.edges.map(([from,to,label='',kind='next'])=>({from,to,label,kind}))}
  const sections = [{id:'test',label:'Test overview',nodes,topology}]
  if(q.callback) {
    const parent=nodes.find(n=>n.id===q.callback)
    const source={...parent.source,snippet:'send(order)'}
    const child = {id:'send-order',text:callbackCaption,kind:'leaf',role:'action',fidelity:'derived',source}
    Object.assign(parent,{kind:'group',origin:'helper',children:[child],implementation:{source,story:{steps:[]}}})
    sections.push({id:parent.id,label:'Callback',parent:'test',nodes:[child],implementation:parent.implementation})
  }
  return {file,sections,test:{name:q.question,line:1,endLine:lines.length,bodySource:q.source,steps:[],
    readable:{version:2,title:q.question,completeness:'complete',nodes}}}
}
function evidence(q) {
  if(q.kind) return q.kind
  return 'Design choice'
}
function Older({q}) {
  if(q.early) return <a href="one-close-recovered.html" target="_blank" rel="noreferrer">Open recovered “One call to close()” ↗</a>
  if(!q.older) return null
  const open = q.older==='cleanup'
  return <a href={open?'cleanup-reader.html#loop':'finally-reader.html#'+q.older} target="_blank" rel="noreferrer">
    {open?'See the interrupted jump in the slim reader':'Try the original slim exercise'} ↗</a>
}
function Answer({q}) {
  return <div className="selected-answer"><span>{q.kind==='Open'?'Open question':q.kind==='Explanation'?'Explanation from the chat':q.kind==='Progress'?'Checkpoint':'Recorded answer'}</span>
    <p>{q.answer}</p>
    {(q.quote||q.note)&&<details><summary>Conversation detail</summary>
      {q.quote&&<blockquote>“{q.quote}”</blockquote>}{q.note&&<p>{q.note}</p>}</details>}
  </div>
}
function Controls({q, go}) {
  const n=numberOf(q)
  return <div className="review-controls">
    <nav aria-label="Question navigation">
      <a href="#all" onClick={event=>{event.preventDefault();go()}}>All {questions.length} questions</a>
      <div><button type="button" aria-label="Previous question" disabled={n===1} onClick={()=>go(questions[n-2])}>←</button>
        <span>{n} / {questions.length}</span>
        <button type="button" aria-label="Next question" disabled={n===questions.length} onClick={()=>go(questions[n])}>→</button></div>
    </nav>
    <Answer q={q}/>
    {(q.early||q.older)&&<div className="original-link"><Older q={q}/></div>}
  </div>
}
function OrderInput({orders,index,canAdvance,select}) {
  return <div className="order-input">
    <div><strong>Example input</strong><pre><code>{'orders = [\n'}{orders.map((order,i)=><span key={order.id}>
      {'  '}<b className={i===index?'bound-order':undefined}>{`{ id: ${order.id}, cancelled: ${order.cancelled} }`}</b>{i<orders.length-1?',\n':'\n'}
    </span>)}]</code></pre></div>
    <div><strong>Iteration {index+1}</strong><br/><code>for (const order of orders)</code><br/><code>order = orders[{index}]</code> · <code>order.id = {orders[index].id}</code>
      {canAdvance&&<button type="button" onClick={()=>select(1-index)}>{index===0?'Show iteration 2':'Show iteration 1'}</button>}
    </div>
  </div>
}
function Read({q,go}) {
  const [inspection, change] = useState({mode:'visual',expanded:true,section:'test',fit:Boolean(q.orders)})
  const [drawing,setDrawing] = useState(q.showCompletion?1:0)
  const [index,setIndex] = useState(q.showCompletion?1:0)
  const graph = useMemo(()=>index===1?{...q,...q.secondIteration}:drawing===1?{...q,...q.alternate}:q,[q,drawing,index])
  const {test,sections,file} = useMemo(()=>questionData(graph),[graph])
  const section = sections.find(s=>s.id===inspection.section)??sections[0]
  const taken = graph.taken
  const pathStyle = taken && [
    taken.map(id=>`.reader-chart .cl-flow-shape:has([data-box="${id}"])`).join(',')
      + '{--stroke:var(--diagram-link);--fill:color-mix(in srgb,var(--diagram-link) 12%,var(--diagram-paper))}',
    taken.slice(1).map((id,i)=>`.reader-chart .cl-flow-edge[data-from="${taken[i]}"][data-to="${id}"] :is(path,polyline)`).join(',')
      + '{stroke:var(--diagram-link);stroke-width:2.5}',
  ].join('\n')
  const controls=<><Controls q={q} go={go}/>{q.orders&&<OrderInput orders={q.orders} index={index}
    canAdvance={Boolean(q.secondIteration)&&drawing===1} select={setIndex}/>}
    {q.drawings&&<fieldset className="drawing-options">
    <legend>{q.legend??'Compare drawings'}</legend>{q.drawings.map((label,index)=><label key={label}>
      <input type="radio" name="drawing" checked={drawing===index} onChange={()=>{setIndex(0);setDrawing(index)}}/> {label}
    </label>)}{graph.outcome&&<span role="status">{graph.outcome}</span>}</fieldset>}
    {q.orders&&<div className="error-key"><strong>Uncaught</strong> carries the release error if cleanup throws, or the pending send error if cleanup returns.</div>}
    {pathStyle&&<style>{pathStyle}</style>}</>
  if(!q.steps.length) return <Modal open portal onClose={()=>go()} title={q.question} ariaLabel={q.question}
    width={760} bodyClassName="record-body">{controls}{q.items&&<ol>{q.items.map(item=><li key={item}>{item}</li>)}</ol>}
    {q.id==='one-view'&&<p>The original slim preview opens on the awaited-return example.</p>}</Modal>
  return <SidebarTestReader key={q.id} inlineGraph file={file} test={test} sections={sections} section={section}
    inspection={inspection} change={state=>state.expanded?change(state):go()} controls={q.orders?<aside className="loop-inspector" data-fit={!!inspection.fit}>{controls}</aside>:controls} checks={empty}/>
}
function App() {
  const current = () => questions.find(q=>'#'+q.id===location.hash)
  const [picked, setPicked] = useState(current)
  useEffect(()=>{const update=()=>setPicked(current());window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[])
  function go(q) {
    location.hash=q?q.id:'all'
    setPicked(q)
  }
  useEffect(()=>{document.documentElement.dataset.example=picked?.id??'all';document.documentElement.dataset.comparison=String(!!picked?.diff)},[picked])
  return <><main className="qa-index">
    <header><p className="context">Canary Lab / Visual reader</p><h1>Design questions &amp; visual choices</h1>
      <p>{questions.length} questions · Milestone 4 of 7</p>
      <p>Each answer opens in Canary’s expanded reader. The diagrams illustrate the recorded choices. Links inside the reader reopen the earlier exercises.</p>
      <a className="recovered-link" href="one-close-recovered.html" target="_blank" rel="noreferrer">Open the recovered early preview: One call to close() ↗</a>
    </header>
    {groups.map((group,i)=><section key={group} aria-label={group}><h2>{group}</h2>
      <div className="question-list">{questions.filter(q=>q.group===i).map(q=><article key={q.id}>
        <span className="q-num">{String(numberOf(q)).padStart(2,'0')}</span>
        <div><h3><a href={'#'+q.id}>{q.question}</a></h3><p>{q.answer}</p>
          {q.kind&&<small>{evidence(q)}</small>}</div>
        <a className="open-q" aria-label={'Open question '+numberOf(q)} href={'#'+q.id}>{q.steps.length?'View graph':'View answer'} <span aria-hidden="true">↗</span></a>
      </article>)}</div></section>)}
  </main>{picked&&<Read key={picked.id} q={picked} go={go}/>}</>
}
bootstrapTheme()
createRoot(document.getElementById('root')).render(<App/>)
