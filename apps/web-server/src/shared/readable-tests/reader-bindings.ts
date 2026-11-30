import ts from 'typescript'
import type { SemanticContext } from '../controlled-english/semantic-context'
import type { ResolveSuiteHelper } from './suite-helpers'

// Shared per-source index. A shorthand property references its value binding.
const indexes = new WeakMap<SemanticContext, Map<ts.Symbol, ts.Identifier[]>>()
export function references(context: SemanticContext, name: ts.Identifier) {
  let index = indexes.get(context)
  if (!index) {
    const entries = new Map<ts.Symbol, ts.Identifier[]>()
    function visit(n: ts.Node) {
      if (ts.isTypeNode(n)) return
      if (ts.isIdentifier(n)) {
        const symbol = ts.isShorthandPropertyAssignment(n.parent)
          ? context.checker.getShorthandAssignmentValueSymbol(n.parent) : context.checker.getSymbolAtLocation(n)
        if (symbol) {
          const refs = entries.get(symbol)
          if (refs) refs.push(n)
          else entries.set(symbol, [n])
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(context.sourceFile)
    indexes.set(context, entries)
    index = entries
  }
  const symbol = context.checker.getSymbolAtLocation(name)
  return symbol && index.get(symbol)
}

export function isGlobalName(expression: ts.Expression, name: string, context: SemanticContext) {
  return ts.isIdentifier(expression) && expression.text === name && !context.checker.getSymbolAtLocation(expression)
}

export function constantBinding(name: ts.Identifier, context: SemanticContext, resolve?: ResolveSuiteHelper) {
  const symbol = context.checker.getSymbolAtLocation(name)
  const binding = resolve?.resolveDeclaration?.(name, context) ?? symbol?.valueDeclaration
  if (!binding || !ts.isVariableDeclaration(binding) || !ts.isVariableDeclarationList(binding.parent)
    || !(binding.parent.flags & ts.NodeFlags.Const) || !ts.isIdentifier(binding.name)) return
  return binding
}
