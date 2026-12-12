import fs from 'node:fs'
import path from 'node:path'
import { REPO, walk } from './lib/fs.mjs'

// .codex/skills/ is generated from .claude/skills/ so Codex and Claude read the
// same contributor conventions. `.claude/skills/` is the single source of truth;
// this script mirrors it for Codex (same content, Codex paths), the way
// gen-agents-md.mjs mirrors CLAUDE.md into AGENTS.md. Run `npm run gen:skills`
// after adding or editing a skill, or rely on the build (`npm run build`).
// `--check` exits non-zero if .codex/skills is stale (used by smoke:pack).

const sourceDir = path.join(REPO, '.claude', 'skills')
const targetDir = path.join(REPO, '.codex', 'skills')

// Local-only and gitignored (`.gitignore`: `.claude/skills/cl_apply-local/`). It
// overrides a shipped hard rule for one machine, so it must never be copied into
// a tracked directory. CLAUDE.md still *describes* the opt-in — that prose has no
// `.claude/skills/…` path in it, so it generates no dead link in AGENTS.md.
const EXCLUDED = new Set(['cl_apply-local'])

const BANNER = `<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run \`npm run gen:skills\` after editing the source skill (the build does this too). -->
`

function render(source, relPath) {
  const body = source.replaceAll('.claude/skills', '.codex/skills')
  if (!relPath.endsWith('.md')) return body
  // YAML frontmatter has to stay the first thing in the file — skill loaders parse
  // it before anything else — so the banner goes after the closing delimiter, not
  // above it like AGENTS.md's.
  const close = body.startsWith('---\n') ? body.indexOf('\n---\n', 3) : -1
  if (close === -1) return `${BANNER}\n${body}`
  const cut = close + '\n---\n'.length
  return `${body.slice(0, cut)}\n${BANNER}${body.slice(cut)}`
}

// Native separators, unlike `walk`'s `relativeTo`: the keys are compared
// against `path.join` output below.
function filesUnder(dir) {
  return walk(dir).map((full) => path.relative(dir, full))
}

function renderAll() {
  const rendered = new Map()
  for (const name of fs.readdirSync(sourceDir).sort()) {
    if (EXCLUDED.has(name)) continue
    const skillDir = path.join(sourceDir, name)
    if (!fs.statSync(skillDir).isDirectory()) continue
    for (const rel of filesUnder(skillDir)) {
      const source = fs.readFileSync(path.join(skillDir, rel), 'utf8')
      rendered.set(path.join(name, rel), render(source, rel))
    }
  }
  return rendered
}

// Shipped skill prose has one authoring tree. Codex's agents/openai.yaml
// belongs to that channel and is never generated from Claude.
function syncFiles(dir, expected, managed = () => true) {
  const actual = fs.existsSync(dir) ? filesUnder(dir).filter(managed) : []
  const stale = actual.filter((rel) => !expected.has(rel))
  const changed = [...expected].filter(([rel, content]) => {
    const full = path.join(dir, rel)
    return !fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== content
  })

  if (process.argv.includes('--check')) {
    for (const rel of [...stale, ...changed.map(([rel]) => rel)]) {
      console.error('Skill mirror differs: %s. Run npm run gen:skills.', path.relative(REPO, path.join(dir, rel)))
      process.exitCode = 1
    }
    return
  }
  for (const rel of stale) {
    const full = path.join(dir, rel)
    fs.unlinkSync(full)
    // Skill loaders enumerate directories. Remove an empty retired skill as
    // well as its entrypoint, while preserving channel-owned metadata.
    let parent = path.dirname(full)
    while (parent !== dir && fs.readdirSync(parent).length === 0) {
      fs.rmdirSync(parent)
      parent = path.dirname(parent)
    }
  }
  for (const [rel, content] of changed) {
    const full = path.join(dir, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
}

syncFiles(targetDir, renderAll())
const integrations = path.join(REPO, 'agent-integrations')
const shippedSource = path.join(integrations, 'claude', 'skills')
const isSkillMarkdown = (rel) => rel.endsWith('.md') && rel.split(path.sep)[1] !== 'agents'
const shipped = new Map(filesUnder(shippedSource).filter(isSkillMarkdown).map((rel) =>
  [rel, fs.readFileSync(path.join(shippedSource, rel), 'utf8')]))
for (const channel of ['codex', path.join('plugin', 'canary-lab')]) {
  syncFiles(path.join(integrations, channel, 'skills'), shipped, isSkillMarkdown)
}
