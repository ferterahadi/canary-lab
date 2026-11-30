import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { runAsScript } from '../apps/cli/run-as-script'
import { parseSource } from '../apps/web-server/src/shared/controlled-english/compiler-context'
import { canonicalKindName, isMarkerName, SYNTAX_KIND_INFO_BY_NAME } from '../apps/web-server/src/shared/controlled-english/syntax-kinds'
import { statementEnglish, UnsupportedSyntaxKindError } from '../apps/web-server/src/shared/controlled-english/ast-to-ir'
import { errorMessage } from '../shared/lib/error-message'
import { auditEnglishSource } from './english-audit'
import { englishSourceFiles } from './english-source-files'

const usage = 'npm run audit:syntax -- [--json] [--english] [file-or-directory ...]'
type Reason = 'parse-error' | 'unsupported-translation' | 'translation-error' | 'missing' | 'syntax-fallback'
interface Finding { reason: Reason; kind: string; file: string; line: number; column: number; message: string }

export function auditSyntax(file: string, text: string, english = false): Finding[] {
  const source = parseSource(file, text).sourceFile
  const findings: Finding[] = []
  function record(reason: Reason, kind: string, pos: number, message: string) {
    const position = source.getLineAndCharacterOfPosition(pos)
    findings.push({ reason, kind, file, line: position.line + 1, column: position.character + 1, message })
  }
  const diagnostics = (source as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics
  for (const diagnostic of diagnostics) {
    record('parse-error', 'TS' + diagnostic.code, diagnostic.start ?? 0, ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
  }
  // Recovery nodes from malformed input are not evidence of a translator gap.
  if (diagnostics.length) return findings
  for (const statement of source.statements) {
    try { statementEnglish(statement) }
    catch (error) {
      if (error instanceof UnsupportedSyntaxKindError) {
        record('unsupported-translation', error.kindName, (error.sourceNode ?? statement).getStart(source), error.message)
      } else record('translation-error', canonicalKindName(statement.kind), statement.getStart(source), errorMessage(error))
    }
  }
  if (english) {
    const seen = new Set<string>()
    for (const issue of auditEnglishSource(file, text).issues) {
      const key = JSON.stringify([issue.reason, issue.syntaxKind, issue.line, issue.column, issue.message])
      if (!seen.has(key)) findings.push({ reason: issue.reason, kind: issue.syntaxKind, file,
        line: issue.line, column: issue.column, message: issue.message })
      seen.add(key)
    }
  }
  return findings
}

export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) { console.log(usage); return }
  const unknown = args.find(arg => arg.startsWith('-') && arg !== '--json' && arg !== '--english')
  if (unknown) throw new Error('Unknown option ' + unknown + '. ' + usage)
  const paths = args.filter(arg => !arg.startsWith('-'))
  const files = [...new Set((paths.length ? paths : ['templates/project/features']).flatMap(input => englishSourceFiles(path.resolve(input))))].sort()
  const english = args.includes('--english')
  const findings = files.flatMap(file => auditSyntax(path.relative(process.cwd(), file), fs.readFileSync(file, 'utf8'), english))
  const kinds = Object.entries(ts.SyntaxKind).flatMap(([name, value]) =>
    typeof value === 'number' && !isMarkerName(name) ? [canonicalKindName(value)] : [])
  const unclassifiedKinds = [...new Set(kinds)].filter(kind => !SYNTAX_KIND_INFO_BY_NAME.has(kind)).sort()
  const summary = { typescript: ts.version, files: files.length, unclassifiedKinds, english, findings }
  if (args.includes('--json')) console.log(JSON.stringify(summary, null, 2))
  else {
    console.log(`TypeScript ${ts.version} · ${files.length} source files · ${unclassifiedKinds.length} unclassified compiler kinds · ${findings.length} findings`)
    for (const kind of unclassifiedKinds) console.log('unclassified-kind ' + kind)
    const groups = new Map<string, Finding[]>()
    for (const finding of findings) {
      const key = finding.reason + ' ' + finding.kind
      const existing = groups.get(key)
      if (existing) existing.push(finding)
      else groups.set(key, [finding])
    }
    for (const [key, items] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`${key} (${items.length})`)
      for (const item of items) console.log(`  ${item.file}:${item.line}:${item.column}  ${item.message}`)
    }
  }
  process.exitCode = findings.length || unclassifiedKinds.length ? 1 : 0
}
runAsScript(module, main)
