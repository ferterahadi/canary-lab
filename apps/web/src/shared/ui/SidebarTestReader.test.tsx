// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { extractTestsFromSource } from '../../../../web-server/src/shared/ast-extractor'
import { localSourceHelper } from '../../../../web-server/src/shared/readable-tests/suite-helpers'
import { TestPresentation } from './TestPresentation'
import { flowAttempts } from '@shared/test-view/flow-execution'

it('carries a verified assertion observation into the opened helper in both chart sizes', async () => {
  const file = 'recorded.spec.ts'
  const source = "function inspect(status) {\n  expect(status).toBe(200)\n}\ntest('checks status', () => { inspect(reply.status) })"
  const origin = { kind: 'recorded-run', runId: 'run' } as const
  const test = extractTestsFromSource(file, source, undefined, localSourceHelper, origin).tests[0]
  const stamp = { stream: 'worker', retry: 0, revision: test.readable.graph!.revisions[file] }
  const identity = { id: 'case', title: test.name, name: test.name, location: file + ':4' }
  const step = { title: 'toBe', category: 'expect', location: file + ':2' }
  const attempts = flowAttempts('run', [
    { type: 'test-begin', time: '', test: identity, flow: { ...stamp, sequence: 0 } },
    { type: 'step-begin', time: '', test: identity, step, flow: { ...stamp, sequence: 1, stepId: 1 } },
    { type: 'step-end', time: '', test: identity, step, flow: { ...stamp, sequence: 2, stepId: 1, outcome: 'completed' } },
  ]).get('case')
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const click = (selector: string) => act(async () => document.querySelector<HTMLElement>(selector)!.click())
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={test} attempts={attempts} />))
    await click('[data-helper=true] .cl-flow-node')
    expect(document.querySelector('[data-observation=observed]')?.textContent).toContain('Observed ×1')
    await click('.location-action')
    expect(document.querySelector('.full [data-observation=observed]')?.textContent).toContain('Observed ×1')
  } finally { act(() => root.unmount()); host.remove() }
})

it('navigates the same helper, paths and source in the sidebar and expanded reader', async () => {
  const file = 'example.spec.ts'
  const source = `import fs from 'node:fs'
function prepare(root: string, format = 'text') {
  try { fs.mkdirSync(root, { recursive: true }) }
  catch (problem) { throw problem }
  finally { finish() }
}
test('prepare a directory', () => { prepare(folder) })`
  const { tests } = extractTestsFromSource(file, source, undefined, localSourceHelper, { kind: 'working-tree' })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const reader = () => document.querySelector<HTMLElement>('.test-reader')!
  const button = (selector: string) => reader().querySelector<HTMLButtonElement>(selector)!
  const labels = () => [...reader().querySelectorAll('.diagram-label')].map(el => el.textContent).sort()
  const click = (el: HTMLElement) => act(async () => el.click())
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={tests[0]} />))
    expect(reader().classList.contains('slim')).toBe(true)
    const caller = button('[data-helper=true] .cl-flow-node').dataset.box
    await click(button('[data-helper=true] .cl-flow-node'))
    const helper = labels()
    function checkInputs() {
      const inputs = reader().querySelector('.flow-inputs')!
      expect(inputs.querySelector('summary')?.textContent).toContain('Call inputs')
      const [rootRow, formatRow] = inputs.querySelectorAll('tbody tr')
      expect(rootRow.querySelector('th code')?.textContent).toBe('root')
      expect(rootRow.querySelector('th small')?.textContent).toBe('string')
      expect(rootRow.querySelector('td')?.textContent).toBe('folder')
      expect(formatRow.querySelector('td')?.textContent).toBe("Default 'text'")
    }
    checkInputs()
    expect(helper).toContain('Create the directory and any missing parents')
    const paths = [...reader().querySelectorAll('.cl-flow-edge text')].map(el => el.textContent)
    expect(paths.some(label => label?.includes('catch'))).toBe(true)
    expect(paths.some(label => label?.includes('finally'))).toBe(true)
    await click(button('.location-action'))
    expect(reader().classList.contains('full')).toBe(true)
    checkInputs()
    expect(labels()).toEqual(helper)
    await click(button('[aria-label="Back to caller"]'))
    expect(button('[aria-current="location"]').dataset.box).toBe(caller)
    await act(async () => button('[aria-current="location"]').dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true })))
    expect(reader().querySelector('[aria-label="Test source"]')).toBeTruthy()
    await click(button('[aria-label="Back to caller"]'))
    expect(button('[aria-current="location"]').dataset.box).toBe(caller)
  } finally { act(() => root.unmount()); host.remove() }
})

it('opens the same case table in either graph and preserves access to the source', async () => {
  const file = 'matrix.spec.ts'
  const source = `test('try inputs', () => {
    const rows = [[1, 'one'], [2, 'two'], [3, 'three'], [4, 'four']] as const
    for (const [input, result] of rows) check(input, result)
  })`
  const { tests } = extractTestsFromSource(file, source, undefined, localSourceHelper, { kind: 'working-tree' })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const select = (selector: string) => document.querySelector<HTMLElement>('.test-reader ' + selector)!
  const click = (el: HTMLElement) => act(async () => el.click())
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={tests[0]} />))
    await click(select('[data-values] button'))
    expect(select('table').querySelectorAll('tbody tr').length).toBe(4)
    await click(select('.location-action'))
    expect(select('table').textContent).toContain('4four')
    await click(select('.flow-value-details header button'))
    expect(select('[aria-label="Test source"]')).toBeTruthy()
    await click(select('[aria-label="Back to caller"]'))
    expect(select('table').textContent).toContain('inputresult')
    await click(select('[aria-label="Close value details"]'))
    expect(select('table')).toBeNull()
  } finally { act(() => root.unmount()); host.remove() }
})

it('opens a numbered source excerpt on hover, including comments and the complete multiline statement', async () => {
  const file = 'settings.spec.ts'
  const fields = Array.from({ length: 14 }, (_, i) => "    setting" + i + ": 'configured value',")
  const lines = ["test('read settings', () => {", '  // Use the configured values.', '  const settings = {', ...fields, '  }', '})']
  const { tests } = extractTestsFromSource(file, lines.join('\n'), undefined, localSourceHelper, { kind: 'working-tree' })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={tests[0]} />))
    const trigger = host.querySelector<HTMLElement>('.cl-flow-node[data-source$=":3"][data-box^="rt_"]')!
    expect(document.querySelector('[aria-label="Step source preview"]')).toBeNull()
    await act(async () => trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    const tip = document.getElementById(trigger.getAttribute('aria-describedby')!)!
    const rows = [...tip.querySelectorAll<HTMLElement>('.cm-line[data-source-line]')]
    expect(rows[0].dataset.sourceLine).toBe('2')
    expect(rows[0].textContent).toBe('// Use the configured values.')
    expect(rows[1].textContent).toBe('const settings = {')
    expect(rows.at(-2)?.textContent).toBe("  setting13: 'configured value',")
    expect(rows.at(-1)?.textContent).toBe('}')
    expect(tip.querySelector('[aria-label="Step source preview"]')?.getAttribute('tabindex')).toBe('-1')
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
  } finally { act(() => root.unmount()); host.remove() }
})

it.each([
  ['call', 'elapsedMs', 'status', 'reply'],
  ['sample', 'span', 'outcome', 'measurement'],
])('traces the producers through %s in both rendered graphs', async (helper, elapsed, status, result) => {
  const file = 'duration.spec.ts'
  const source = `async function ${helper}() {
    const begin = performance.now()
    const transport = await fetch('/resource')
    const ${elapsed} = Math.round(performance.now() - begin)
    return { ${elapsed}, ${status}: transport.status }
  }
  test('checks the measurement', async () => {
    const ${result} = await ${helper}()
    expect(${result}.${elapsed}).toBeLessThan(1500)
    expect(${result}.${elapsed}).toBeLessThanOrEqual(1500)
    expect(${result}.${status}).toBe(201)
    const other = { elapsedMs: entries.length, status: 9 }
    expect(other.elapsedMs).toBeLessThan(1500)
    expect(other.elapsedMs).toBeLessThanOrEqual(1500)
    expect(other.status, 'POST result').toBe(9)
  })`
  const test = extractTestsFromSource(file, source, undefined, localSourceHelper, { kind: 'working-tree' }).tests[0]
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={test} />))
    for (const size of ['slim', 'full']) {
      const view = document.querySelector('.test-reader.' + size)!
      const labels = [...view.querySelectorAll('.diagram-label')].map(node => node.textContent)
      expect(labels).toEqual(expect.arrayContaining(['Check elapsed time is under 1.5 seconds', 'Check HTTP status is 201',
        'Check elapsed time is at most 1.5 seconds', 'Check other.elapsedMs is under 1500',
        'Check other.elapsedMs is at most 1500', 'Check other.status is 9']))
      if (size === 'slim') await act(async () => view.querySelector<HTMLButtonElement>('.location-action')!.click())
    }
  } finally { act(() => root.unmount()); host.remove() }
})

it('opens each helper inside an assertion in either chart and returns to its precise caller', async () => {
  const file = 'orchard.spec.ts'
  const source = [
    'function baskets() { return [1, 2] }',
    'function ripe(fruit) { return fruit.filter(Boolean) }',
    "test('check harvest', () => {",
    '  expect(ripe(baskets())).toEqual([])',
    '  expect(baskets()).toHaveLength(2)',
    '})',
  ].join('\n')
  const test = extractTestsFromSource(file, source, undefined, localSourceHelper, { kind: 'working-tree' }).tests[0]
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const click = (el: Element | null) => act(async () => (el as HTMLElement).click())
  try {
    await act(async () => root.render(<TestPresentation view="single" inlineGraph sourceFile={file} test={test} />))
    for (const size of ['slim', 'full']) {
      const reader = () => document.querySelector('.test-reader.' + size)!
      expect(reader().querySelector('.flow-error-rail text')?.textContent).toBe('If thrown')
      expect(reader().querySelector('[data-error-end=true] .diagram-label')?.textContent).toBe('Uncaught')
      expect(reader().querySelector('button button')).toBeNull()
      const sites = () => [...reader().querySelectorAll('.flow-call-link')]
      expect(sites().map(el => el.textContent)).toEqual(['ripe', 'baskets', 'baskets'])
      for (const [i, expected] of ['Return fruit.filter(Boolean)', 'Return [1, 2]', 'Return [1, 2]'].entries()) {
        const site = sites()[i]
        const id = site.closest('[data-box]')!.getAttribute('data-box')
        await click(site)
        expect(reader().querySelector('svg[aria-label$="() flowchart"]')).toBeTruthy()
        expect([...reader().querySelectorAll('.diagram-label')].map(el => el.textContent)).toContain(expected)
        await click(reader().querySelector('[aria-label="Back to caller"]'))
        expect(reader().querySelector('[aria-current=location]')?.getAttribute('data-box')).toBe(id)
      }
      await act(async () => sites()[0].dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true })))
      expect(reader().querySelector('[aria-label="Test source"]')).toBeTruthy()
      await click(reader().querySelector('[aria-label="Back to caller"]'))
      if (size === 'slim') await click(reader().querySelector('.location-action'))
    }
  } finally { act(() => root.unmount()); host.remove() }
})
