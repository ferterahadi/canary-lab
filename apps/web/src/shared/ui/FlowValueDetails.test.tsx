// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { FlowInputs } from './FlowValueDetails'
import type { ReaderParameter, ReaderArguments } from '@shared/readable-tests/types'

function inputs(parameters: ReaderParameter[], args?: string[], hints?: ReaderArguments['argumentHints'], title?: string) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<FlowInputs parameters={parameters} args={args} hints={hints} recordedTitle={title} />)
  return host
}

it('retains each expression and distinguishes recorded title text from constants and unknown calls', () => {
  const params = [{ name: 'action' }, { name: 'code' }, { name: 'result' }]
  const args = ['item', 'CONFLICT', 'await read()']
  const hints = { 0: { kind: 'title', prefix: 'inspect ', suffix: ' safely' }, 1: { kind: 'constant', literal: '409' } } as const
  const panel = inputs(params, args, hints, 'inspect list items safely')
  const cells = [...panel.querySelectorAll('td')]
  expect(cells.map(cell => cell.querySelector('code')?.textContent)).toEqual(['"list items"', '409', 'await read()'])
  expect(cells.map(cell => cell.querySelector('small')?.textContent)).toEqual(['Recorded title text · item', 'Source constant · CONFLICT', 'Passed expression'])
  expect(inputs(params, args, hints, 'different case').querySelector('td code')?.textContent).toBe('item')
  expect(inputs(params, args, hints).textContent).not.toContain('Recorded title')
  expect(inputs(params, ['...args'], hints, 'inspect list items safely').textContent).not.toContain('409')
})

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
