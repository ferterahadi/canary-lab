import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RunPane } from './RunPane'
import { healEmptyCopy } from './RunDetailColumn'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  root.unmount()
  container.remove()
})

describe('RunPane', () => {
  it('uses the shared inset and header even without actions', async () => {
    await act(async () => {
      root.render(<RunPane heading="Activity timeline">body</RunPane>)
    })
    const header = container.querySelector('header')!
    expect(header.textContent).toBe('Activity timeline')
    expect(header.classList.contains('h-9')).toBe(true)
    expect(header.parentElement?.classList.contains('p-4')).toBe(true)
    expect(header.parentElement?.classList.contains('gap-3')).toBe(true)
    expect(header.nextElementSibling?.textContent).toBe('body')
  })

  it('keeps controls on the same heading row', async () => {
    await act(async () => {
      root.render(<RunPane heading="Run evidence" actions={<button type="button">Playwright</button>}>body</RunPane>)
    })
    expect(container.querySelector('header h2')?.textContent).toBe('Run evidence')
    expect(container.querySelector('header button')?.textContent).toBe('Playwright')
  })

  it('scrolls its content with a stable gutter so a growing pane does not shift sideways', async () => {
    await act(async () => {
      root.render(<RunPane heading="Activity timeline">body</RunPane>)
    })
    const scroller = container.firstElementChild?.lastElementChild as HTMLElement
    expect(scroller.style.scrollbarGutter).toBe('stable')
    expect(scroller.textContent).toBe('body')
  })
})

describe('healEmptyCopy', () => {
  it('reads a passing run with no cycles as a good outcome, not a missing file', () => {
    const copy = healEmptyCopy('passed', 0)
    expect(copy.reason).toBe('nothing-to-report')
    expect(copy.title).toBe('No repairs needed')
  })

  it('distinguishes a run that never reached a repair cycle', () => {
    expect(healEmptyCopy('aborted', 0)).toMatchObject({ title: 'No repair agent ran', reason: 'never-ran' })
  })

  it('names the cycle count when the transcript itself is missing', () => {
    expect(healEmptyCopy('failed', 1).body).toContain('1 repair cycle')
    expect(healEmptyCopy('failed', 3).body).toContain('3 repair cycles')
  })
})
