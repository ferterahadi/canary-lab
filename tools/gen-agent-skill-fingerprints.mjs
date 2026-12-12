import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { createHash } from 'crypto'
import { REPO as root } from './lib/fs.mjs'

// Historical shipped bytes identify legacy installations without guessing from
// a skill's name. Custom instructions never match this migration catalogue.
const revisions = execFileSync('git', ['rev-list', 'HEAD', '--', 'agent-integrations'], { cwd: root, encoding: 'utf8' }).trim().split('\n')
// Releases can come from branches outside this checkout's ancestry. Keep
// previously recognized bytes when extending the migration catalogue.
const catalogPath = path.join(root, 'agent-integrations', 'skill-fingerprints.json')
const hashes = fs.existsSync(catalogPath) ? JSON.parse(fs.readFileSync(catalogPath, 'utf8')) : {}
for (const revision of revisions) {
  const files = execFileSync('git', ['ls-tree', '-r', revision, '--', 'agent-integrations'], { cwd: root, encoding: 'utf8' }).trim().split('\n')
  for (const line of files) {
    const match = line.match(/^\d+ blob ([\da-f]+)\tagent-integrations\/(?:codex|claude)\/skills\/([^/]+)\/(.+)$/)
    if (!match) continue
    const [, blob, skill, file] = match
    const content = execFileSync('git', ['cat-file', 'blob', blob], { cwd: root })
    const digest = createHash('sha256').update(content).digest('hex')
    const values = (hashes[skill] ??= {})[file] ??= []
    if (!values.includes(digest)) values.push(digest)
  }
}
fs.writeFileSync(catalogPath, `${JSON.stringify(hashes, null, 2)}\n`)
