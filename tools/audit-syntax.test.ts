import fs from 'node:fs'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { auditSyntax, main } from './audit-syntax'
import { trackTempDirs } from './test-helpers/temp-dir'

const makeTemp = trackTempDirs('syntax-audit-')
const originalExit = process.exitCode
afterEach(() => { vi.restoreAllMocks(); process.exitCode = originalExit })

it('checks TS, TSX and declarations without executing source or enforcing type compatibility', () => {
  expect(auditSyntax('view.tsx', 'const render = <T,>(v: T) => <span>{String(v)}</span>')).toEqual([])
  expect(auditSyntax('types.d.ts', 'type Keys<T> = { [K in keyof T]?: T[K] }')).toEqual([])
  expect(auditSyntax('source.mts', "const x: string = 2; throw Error('never executed')")).toEqual([])
})

it('reports parser diagnostics from independent files with positions and a failing exit code', async () => {
  const dir = makeTemp()
  fs.writeFileSync(path.join(dir, 'good.cts'), 'export = 1')
  const invalid = path.join(dir, 'broken.ts')
  fs.writeFileSync(invalid, 'const ok = 1\nconst b = ;\nconst c = ;')
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  await main(['--json', '--english', dir, invalid])
  const result = JSON.parse(String(log.mock.calls[0][0]))
  expect(result).toMatchObject({ typescript: expect.any(String), files: 2, unclassifiedKinds: [] })
  expect(result.findings).toMatchObject([2, 3].map(line => ({ file: expect.stringContaining('broken.ts'), line, column: 11,
    reason: 'parse-error', kind: 'TS1109' })))
  expect(process.exitCode).toBe(1)
})

it('can report parsed constructs with a source-language fallback separately', () => {
  const code = 'const view = tag`value`'
  expect(auditSyntax('view.tsx', code)).toEqual([])
  expect(auditSyntax('view.tsx', code, true)).toContainEqual(expect.objectContaining({ reason: 'syntax-fallback', kind: 'TaggedTemplateExpression' }))
})
