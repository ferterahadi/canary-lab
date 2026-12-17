import React, { useMemo,useRef,useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flowSections } from '@shared/test-view/flow-layout'
import { VisualTestView } from '@/shared/ui/VisualTestView'
import { readerModel, readerSections, definitionFor } from '@/shared/ui/test-reader-model'
import rows from './cases.json'
import before from './before-source.json'
import after from './after-source.json'

function Panel({ entry, size, title, initial, onSection }) {
  const { test,file } = entry
  const all = useMemo(()=>readerSections(flowSections(test.readable.nodes,test.readable.graph),test.readable),[test])
  const section = all.find(s=>s.id===initial || s.label===initial) ?? all[0]
  const model = useMemo(()=>readerModel(test,file,section,all),[section,test,all])
  const [selected,select]=useState(), [fit,setFit]=useState(false)
  const [fold,setFold]=useState([]), [source,setSource]=useState('')
  const viewport=useRef(null)
  const enter=id=>{const child=all.find(s=>s.id===id); if (child) onSection(definitionFor(child,test.readable)?.name+'()')}
  return <section className="revision"><h2>{title}</h2><div className={'test-reader '+(size==='expanded'?'full':'slim')}>
    <VisualTestView test={test.readable} section={model.section} reader={{stepByBox:model.stepByBox,hints:model.hints,
      openSource:id=>setSource(model.stepByBox.get(id)?.source.snippet),openCall:call=>enter(call.target)}}
      sidebar={size==='slim'} visits={undefined} checks={new Map()} following={false} fit={fit} onFit={setFit}
      viewport={viewport} onInspect={()=>{}} selected={selected} onSelect={(_,id)=>select(id)} onHelper={enter}
      collapsed={fold} onFold={id=>setFold(fold.includes(id)?fold.filter(i=>i!==id):[...fold,id])}/></div>
    {source&&<aside><button onClick={()=>setSource('')}>Close source</button><pre>{source}</pre></aside>}
    <h3>Edges</h3><ol className="edge-list">{model.section.topology.edges.map((e,i)=>{
      const name=id=>model.stepByBox.get(id)?.label ?? model.section.topology.boxes.find(b=>b.id===id)?.label
      return <li key={i}><span>{name(e.from)}</span><b>{e.label||e.kind}</b><span>{name(e.to)}</span></li>
    })}</ol></section>
}

function App(){
  const [id,choose]=useState(location.hash.slice(1)||'14'), [size,resize]=useState('slim'), [scope,setScope]=useState('test')
  const row=rows.find(r=>r.id===id)??rows[0]
  const defs=after[row.id].test.readable.navigation?.definitions??[]
  return <main><header><p>Canary Lab 2.4.0 · Visual reader</p><h1>Language paths, before and after</h1></header>
    <nav><label>Example <select aria-label="Example" value={row.id} onChange={e=>{choose(e.target.value);location.hash=e.target.value;setScope('test')}}>{rows.map(r=><option key={r.id} value={r.id}>{r.id.match(/^\d/) ? '#'+r.id+' · ':''}{r.title}</option>)}</select></label>
    <label>Graph <select aria-label="Graph" value={size} onChange={e=>resize(e.target.value)}><option value="slim">Slim</option><option value="expanded">Expanded</option></select></label>
    {defs.length>0&&<label>Section <select aria-label="Section" value={scope} onChange={e=>setScope(e.target.value)}><option value="test">Overview</option>{defs.map(d=><option key={d.id}>{d.name}()</option>)}</select></label>}</nav>
    <pre className="example">{row.code}</pre><p className="expected">{row.expected ?? 'Additional regression example.'}</p>
    {row.id==='36'&&<button className="scope-link" onClick={()=>setScope(scope==='test'?'seq()':'test')}>{scope==='test'?'Inspect suspension in seq()':'Back to iterator creation'}</button>}
    <div className="pair" key={row.id+size+scope}>{[[before,'Before'],[after,'After']].map(([data,title])=><Panel key={title} entry={data[row.id]} title={title} size={size} initial={scope} onSection={setScope}/>)}</div>
    <footer>Both panels render the same independent source with Canary’s Visual reader. Edges show possible control flow. No fixture was executed.</footer></main>
}
document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme:dark)').matches)
createRoot(document.getElementById('root')).render(<App/>)
