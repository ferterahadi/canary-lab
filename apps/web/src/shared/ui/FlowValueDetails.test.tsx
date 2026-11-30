// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { FlowInputs } from './FlowValueDetails'
import type { ReaderParameter } from '@shared/readable-tests/types'

function inputs(parameters: ReaderParameter[], args?: string[]) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<FlowInputs parameters={parameters} args={args} />)
  return host
}

it('shows the declared signature and defaults when the helper opens without a call site', () => {
  const panel = inputs([{ name: 'path', type: 'string' }, { name: 'mode', defaultValue: "'read'" }])
  expect(panel.querySelector('summary')?.textContent).toContain('Function inputs')
  expect(panel.querySelector('thead')?.textContent).toBe('ParameterDefault')
  expect(panel.querySelector('tbody tr:last-child td')?.textContent).toBe("'read'")
})

it('displays spread expressions together without guessing their parameter bindings', () => {
  const panel = inputs([{ name: 'name' }, { name: 'limit', optional: true }], ['...items', '20'])
  expect(panel.querySelector('thead')?.textContent).toBe('Parameter')
  expect(panel.querySelector('tbody tr:last-child th')?.textContent).toBe('limit?')
  expect(panel.querySelector('p code')?.textContent).toBe('...items, 20')
})

it('distinguishes omitted, rest and extra arguments', () => {
  const panel = inputs([{ name: 'name' }, { name: 'options', rest: true }], [])
  expect([...panel.querySelectorAll('td')].map(cell => cell.textContent)).toEqual(['Omitted', '[]'])
  const extra = inputs([{ name: 'name' }], ["'sample'", 'false'])
  expect(extra.querySelector('td')?.textContent).toBe("'sample'")
  expect(extra.querySelector('p')?.textContent).toBe('Additional arguments false')
})
