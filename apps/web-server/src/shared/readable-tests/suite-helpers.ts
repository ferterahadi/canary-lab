import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import ts from 'typescript'
import { readSpecSource, SPEC_SCAN_EXCLUDED } from '../../../../../shared/spec-files'
import { compileSemanticSource, type SemanticContext } from '../controlled-english/semantic-context'
import { isPathUnder } from '../path-containment'
import { resolveImport } from '../relative-import'

export interface AuthoredHelper {
  file: string
  semanticContext: SemanticContext
  body: ts.ConciseBody
}

export type ResolveSuiteHelper = ((name: ts.Identifier, context: SemanticContext) => AuthoredHelper | undefined) & {
  resolveDeclaration?: (name: ts.Identifier, context: SemanticContext) => ts.Declaration | undefined
}

function importedBinding(binding: ts.Declaration, checker: ts.TypeChecker) {
  if (ts.isImportSpecifier(binding) || ts.isImportClause(binding)) {
    const clause = ts.isImportClause(binding) ? binding : binding.parent.parent
    const specifier = clause.parent.moduleSpecifier
    if (clause.isTypeOnly || (ts.isImportSpecifier(binding) && binding.isTypeOnly) || !ts.isStringLiteral(specifier)) return
    return { specifier: specifier.text, name: ts.isImportClause(binding) ? 'default' : (binding.propertyName ?? binding.name).text, commonJS: false }
  }
  if (!ts.isBindingElement(binding) || !ts.isObjectBindingPattern(binding.parent) || binding.dotDotDotToken || binding.initializer) return
  const declaration = binding.parent.parent
  const key = binding.propertyName ?? binding.name
  if (!ts.isVariableDeclaration(declaration) || !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) || !(ts.isIdentifier(key) || ts.isStringLiteral(key))) return
  const call = declaration.initializer
  if (!call || !ts.isCallExpression(call) || !ts.isIdentifier(call.expression) || call.expression.text !== 'require' ||
      checker.getSymbolAtLocation(call.expression)?.declarations?.length || call.arguments.length !== 1 || !ts.isStringLiteral(call.arguments[0])) return
  return { specifier: call.arguments[0].text, name: key.text, commonJS: true }
}

/** A roster read owns the cache. A later read sees helper edits, and a recorded
 * roster resolves modules strictly inside its own retained suite. */
export function suiteHelperResolver(root: string): ResolveSuiteHelper {
  const modules = new Map<string, SemanticContext>()
  const realRoot = fs.realpathSync(root)
  function bindingFor(name: ts.Identifier, context: SemanticContext) {
    let symbol = context.checker.getSymbolAtLocation(name)
    const binding = symbol?.declarations?.[0]
    if (!binding) return
    const imported = importedBinding(binding, context.checker)
    if (imported) {
      if (!/^\.{1,2}\//.test(imported.specifier)) return
      const importer = context.sourceFile.fileName
      const base = path.resolve(path.dirname(importer), imported.specifier)
      if (!isPathUnder(base, root, false) && !isPathUnder(base, realRoot, false)) return
      let file: string
      try {
        const resolved = imported.commonJS ? createRequire(path.resolve(importer)).resolve(imported.specifier) : resolveImport(importer, imported.specifier)
        if (!resolved) return
        file = fs.realpathSync(resolved)
        if (!isPathUnder(file, realRoot, false) || !/\.(?:[cm]?[jt]s|[jt]sx)$/.test(file) ||
            path.relative(realRoot, file).split(path.sep).some(part => SPEC_SCAN_EXCLUDED.has(part))) return
        let module = modules.get(file)
        if (!module) {
          module = compileSemanticSource(file, readSpecSource(file), { semanticRules: context.config })
          modules.set(file, module)
        }
        context = module
      } catch {
        // Editors can replace an import between directory lookup and read.
        return
      }
      const moduleSymbol = context.checker.getSymbolAtLocation(context.sourceFile)
      symbol = moduleSymbol && context.checker.getExportsOfModule(moduleSymbol).find(item => item.name === imported.name)
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = context.checker.getAliasedSymbol(symbol)
    }
    if (symbol?.valueDeclaration?.getSourceFile() === context.sourceFile) return { symbol, context }
  }
  const resolve: ResolveSuiteHelper = (name, context) => {
    const target = bindingFor(name, context)
    return target && helperFromSymbol(target.symbol, target.context)
  }
  resolve.resolveDeclaration = (name, context) => bindingFor(name, context)?.symbol.valueDeclaration
  return resolve
}

/** Resolve against the supplied revision only; a before/after buffer has no
 * authority to read an imported module from the current working tree. */
export const localSourceHelper: ResolveSuiteHelper = (name, context) =>
  helperFromSymbol(context.checker.getSymbolAtLocation(name), context)

function helperFromSymbol(symbol: ts.Symbol | undefined, context: SemanticContext): AuthoredHelper | undefined {
  const declaration = symbol?.valueDeclaration
  if (!declaration || declaration.getSourceFile() !== context.sourceFile) return
  const fn = ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration
  if (fn && (ts.isFunctionDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && fn.body) {
    return { body: fn.body, file: context.sourceFile.fileName, semanticContext: context }
  }
}
