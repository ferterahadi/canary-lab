// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const readerStyles = readFileSync(join(__dirname, 'test-reader.css'), 'utf8')

it.each(['slim', 'full'])('paints connectors in a standalone %s reader', size => {
  const style = document.createElement('style')
  style.textContent = readerStyles
  const reader = document.createElement('div')
  reader.className = 'test-reader ' + size
  reader.style.cssText = '--text-secondary: #888; --bg-surface: #eee;'
  reader.innerHTML = `<div class="reader-chart"><div class="cl-flow-sheet"><svg>
    <g class="cl-flow-edge"><path /></g>
    <g class="cl-flow-edge" data-error><path /></g>
    <g class="flow-error-rail"><path /></g>
    <defs><marker><path class="flow-arrowhead" /></marker></defs>
  </svg></div></div>`
  document.head.append(style)
  document.body.append(reader)
  try {
    for (const path of reader.querySelectorAll('path')) {
      const stroke = getComputedStyle(path).getPropertyValue('stroke')
      expect(stroke).toBeTruthy()
      expect(stroke).not.toBe('none')
    }
  } finally {
    reader.remove()
    style.remove()
  }
})
