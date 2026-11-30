// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { extractTestsFromSource } from '../../../../web-server/src/shared/ast-extractor'
import { localSourceHelper } from '../../../../web-server/src/shared/readable-tests/suite-helpers'
import { TestPresentation } from './TestPresentation'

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
