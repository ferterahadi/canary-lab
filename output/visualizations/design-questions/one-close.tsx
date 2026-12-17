import React, { useState } from 'react'
import {createRoot} from 'react-dom/client'
import { TestPresentation } from '@/shared/ui/TestPresentation'
import example from './example.cjs'
import fixture from './fixture.json'

const cases = ['Both succeed', 'Build throws', 'Close throws', 'Both throw']
function App() {
  const [mode, select] = useState(0)
  const [value, original, replacement] = [{}, Error('build'), Error('close')]
  let calls = 0, outcome = ''
  try {
    const actual = example(() => { if (mode & 1) throw original; return value }, () => { calls++; if (mode & 2) throw replacement })
    if (actual === value) outcome = 'Return the built value'
  } catch (error) {
    outcome = error === original ? 'Rethrow the original error' : error === replacement ? 'Throw the cleanup error' : 'Unexpected outcome'
  }
  return <main><section className="case-info"><h1>One call to close()</h1><pre>{fixture.source}</pre>
    <fieldset><legend>Try an outcome</legend>{cases.map((name,i)=><label key={name}><input type="radio" name="outcome" checked={i===mode} onChange={()=>select(i)}/>{name}</label>)}</fieldset>
    <p aria-live="polite"><strong>{outcome}</strong><br/>close() ran {calls} time{calls!==1&&'s'}.</p></section>
    <section className="case-reader" aria-label="Canary Lab Visual reader"><TestPresentation view="single" sourceFile="cleanup.spec.ts" test={fixture.test} inlineGraph /></section></main>
}
document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)
createRoot(document.getElementById('root')!).render(<App/>)
