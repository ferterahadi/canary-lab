import fs from 'node:fs'
import path from 'node:path'

const SOURCE = /\.[cm]?[jt]sx?$/
const EXCLUDED = new Set(['.git', 'node_modules', 'envsets', '.runtime', 'logs', 'test-results', 'playwright-report', 'coverage', 'dist'])

export function englishSourceFiles(root: string): string[] {
  const files: string[] = []
  const visit = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (EXCLUDED.has(entry.name)) continue
      const file = path.join(directory, entry.name)
      if (entry.isSymbolicLink()) throw new Error(`Cannot audit linked suite input without an explicit source boundary: ${file}`)
      if (entry.isDirectory()) visit(file)
      else if (entry.isFile() && SOURCE.test(entry.name)) files.push(file)
    }
  }
  const stat = fs.lstatSync(root)
  if (stat.isSymbolicLink()) throw new Error(`Cannot audit linked suite input without an explicit source boundary: ${root}`)
  if (stat.isDirectory()) visit(root)
  else if (stat.isFile() && SOURCE.test(root)) files.push(root)
  if (!files.length) throw new Error(`No JavaScript or TypeScript suite inputs found in ${root}`)
  return files
}
