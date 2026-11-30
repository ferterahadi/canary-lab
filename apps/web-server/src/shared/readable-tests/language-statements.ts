import ts from 'typescript'
import type { ReadableLeafNode, ReadableNode, ReadableSource } from '../../../../../shared/readable-tests/types'

export function operation(id: string, source: ReadableSource, caption: string, mayThrow = false): ReadableLeafNode {
  return { id, source, kind:'leaf', role:'action', fidelity:'derived', text:caption,
    flow:{ kind:'action', label:caption, caption, ...(mayThrow && {mayThrow}) } }
}

/** `using` registers a disposer only after the binding and method lookup succeed. */
export function resourceAcquisition(declaration: ts.VariableDeclaration, owner: string, async: boolean,
  at: (n: ts.Node) => ReadableSource) {
  const name = declaration.name.getText()
  const from = declaration.initializer?.getText() ?? 'the iteration value'
  const step = operation(owner, at(declaration), 'Acquire ' + name + ' from ' + from, true)
  step.flow!.disposal = operation(owner + '/dispose', at(declaration.name),
    (async ? 'Await disposal of ' : 'Dispose ') + name + ' if registered', true)
  return step
}

/** A suspended expression receives the next argument when the caller resumes it.
 * A delegated iterator may handle an injected throw or return itself. */
export function generatorStep(s: ts.Statement, id: string, at: (n: ts.Node) => ReadableSource,
  canThrow: (n: ts.Node) => boolean): ReadableNode | undefined {
  const declaration = ts.isVariableStatement(s) && s.declarationList.declarations.length === 1
    ? s.declarationList.declarations[0] : undefined
  const expression = declaration?.initializer ?? (ts.isExpressionStatement(s) || ts.isReturnStatement(s) ? s.expression : undefined)
  if (!expression || !ts.isYieldExpression(expression)) return
  const delegated = !!expression.asteriskToken
  const caption = (delegated ? 'Delegate to ' : 'Yield ') + (expression.expression?.getText() ?? 'undefined')
  const standalone = ts.isExpressionStatement(s)
  const pause = operation(standalone ? id : id + '/suspend', at(expression), caption, !!expression.expression && canThrow(expression.expression))
  pause.flow!.suspension = delegated ? 'delegate' : 'yield'
  if (delegated) pause.flow!.reason = 'Subsequent values and completion depend on the delegated iterator'
  if (standalone) return pause
  const value = delegated ? 'the delegate’s completion value' : 'the resumed value'
  const done = operation(id + '/resume', at(declaration?.name ?? s),
    declaration ? 'Bind ' + declaration.name.getText() + ' to ' + value : 'Return ' + value)
  if (!declaration) done.flow!.kind = 'return'
  const title = declaration ? 'Initialize ' + declaration.name.getText() + ' from yield' : 'Return a generator result'
  return { kind: 'group', id, source: at(s), text: title, fidelity: 'derived',
    flow: {kind: 'action', label: title, caption: title}, children: [pause, done] }
}

function erased(s: ts.Statement): boolean {
  if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEmptyStatement(s) ||
    ts.canHaveModifiers(s) && ts.getModifiers(s)?.some(m => m.kind === ts.SyntaxKind.DeclareKeyword)) return true
  if (ts.isModuleDeclaration(s)) {
    let body = s.body
    while (body && ts.isModuleDeclaration(body)) body = body.body
    return !body || ts.isModuleBlock(body) && body.statements.every(erased)
  }
  return false
}

/** Expand only operations performed during the declaration itself. Instance
 * fields, method bodies and decorator execution have different timing. */
export function declarationFlow(s: ts.Statement, id: string, at: (n: ts.Node) => ReadableSource,
  lower: (s: ts.Statement, index: number) => ReadableNode, preserveConstEnums: boolean): ReadableNode | undefined {
  if (!(ts.isClassDeclaration(s) || ts.isEnumDeclaration(s) || ts.isModuleDeclaration(s))) return
  const name = s.name?.getText() ?? '(anonymous)'
  const noun = ts.isClassDeclaration(s) ? 'class' : ts.isEnumDeclaration(s) ? 'enum' : 'namespace'
  const title = 'Define ' + noun + ' ' + name
  const children: ReadableNode[] = []
  const add = (n: ts.Node, label: string) => children.push(operation(id + '/init-' + children.length, at(n), label, true))
  const node: ReadableNode = { kind:'group', id, source:at(s), fidelity:'derived', text:title,
    flow:{ kind:'action', label:title, caption:title, boundary:'declaration' }, children }
  if (erased(s) || ts.isEnumDeclaration(s) && !preserveConstEnums && s.modifiers?.some(m => m.kind === ts.SyntaxKind.ConstKeyword)) {
    node.flow!.sourceOnly = true
    return node
  }
  if (ts.isClassDeclaration(s)) {
    for (const clause of s.heritageClauses ?? []) if (clause.token === ts.SyntaxKind.ExtendsKeyword)
      for (const type of clause.types) add(type.expression, 'Evaluate base class ' + type.expression.getText())
    for (const m of s.members) if (m.name && ts.isComputedPropertyName(m.name))
      add(m.name.expression, 'Evaluate member key ' + m.name.expression.getText())
    for (const m of s.members) {
      if (ts.isClassStaticBlockDeclaration(m)) children.push(lower(m.body, children.length))
      else if (ts.isPropertyDeclaration(m) && m.initializer && m.modifiers?.some(mod => mod.kind === ts.SyntaxKind.StaticKeyword)) {
        const key = ts.isComputedPropertyName(m.name) ? 'the computed key' : m.name.getText()
        add(m.initializer, 'Initialize static ' + key + ' with ' + m.initializer.getText())
      }
    }
    if (ts.getDecorators(s)?.length || s.members.some(m => ts.canHaveDecorators(m) && ts.getDecorators(m)?.length))
      node.flow!.reason = 'Decorator evaluation, replacement and initializers depend on the decorator and compiler settings'
  } else if (ts.isEnumDeclaration(s)) {
    for (const m of s.members) add(m.initializer ?? m, 'Initialize ' + name + '.' + m.name.getText() +
      (m.initializer ? ' with ' + m.initializer.getText() : ' with its automatic enum value'))
  } else if (s.body) {
    if (ts.isModuleBlock(s.body)) s.body.statements.forEach((statement, i) => children.push(lower(statement, i)))
    else if (ts.isModuleDeclaration(s.body)) children.push(lower(s.body, 0))
  }
  return node
}
