import type { TestFlowGraph } from '../test-view/flow-graph'

export const READABLE_TEST_VERSION = 2 as const

export type ReadableFidelity = 'exact' | 'derived' | 'unsupported' | 'unresolved'
export type ReadableCompleteness = 'complete' | 'partial'
export type ReadableLeafRole = 'syntax' | 'setup' | 'action' | 'check' | 'helper' | 'unknown'
export type ReadableLoopKind = 'for' | 'for-in' | 'for-of' | 'for-await-of' | 'while' | 'do-while'

/** What a rendered span is in the source language. This stays independent
 *  from semantic meaning so a theme can emphasize either layer. */
export type ReadableSyntaxCategory =
  | 'keyword'
  | 'identifier'
  | 'literal'
  | 'operator'
  | 'function'
  | 'property'
  | 'type'

/** What a source construct is proven to do. Categories are evidence, not
 *  colours: several categories may coexist on one span. */
export type ReadableSemanticCategory =
  | 'error-control-flow'
  | 'assertion'
  | 'external-api'
  | 'database'
  | 'branch'
  | 'iteration'
  | 'return'
  | 'declaration'
  | 'assignment'
  | 'function-call'
  | 'async'
  | 'filesystem'
  | 'logging'
  | 'unknown'

/** Extra module specifiers whose imported clients carry known semantics.
 *  Matching a method name alone is never sufficient. */
export interface ReadableSemanticRuleConfig {
  apiClients?: readonly string[]
  databaseClients?: readonly string[]
}

export interface ReadableSourceRange {
  /** Zero-based offsets in the complete source file. */
  start: number
  end: number
}

export interface ReadableEnglishSpan {
  text: string
  kind?: 'code'
  syntaxCategory?: ReadableSyntaxCategory
  /** Ordered from most specific to least specific; no category is discarded. */
  semanticCategories?: ReadableSemanticCategory[]
  sourceRange?: ReadableSourceRange
}

/** Structured controlled English. `text` is the exact deterministic plain
 *  rendering of `spans`; consumers that support highlighting render the spans. */
export interface ReadableEnglishBlock {
  kind: 'sentence' | 'control-flow'
  text: string
  spans: ReadableEnglishSpan[]
  semanticCategories?: ReadableSemanticCategory[]
  sourceRange?: ReadableSourceRange
}

export interface ReadableSource {
  /** One-based columns; the end column is exclusive. Offsets index the original UTF-16 source. */
  startColumn?: number
  endColumn?: number
  startOffset?: number
  endOffset?: number
  file: string
  startLine: number
  endLine: number
  snippet: string
}

export type ReadableStoryRole = 'test' | 'setup' | 'action' | 'output' | 'check' | 'note'

export type ReadableStoryFlowKind =
  | 'scope'
  | 'condition'
  | 'then'
  | 'otherwise'
  | 'switch'
  | 'case'
  | 'loop'
  | 'retry'
  | 'try'
  | 'catch'
  | 'finally'

export interface ReadableStorySpan {
  text: string
  kind?: 'variable' | 'literal' | 'number' | 'operator' | 'keyword' | 'verb'
}

interface ReadableStoryItemBase {
  id: string
  text: string
  spans: ReadableStorySpan[]
  fidelity: 'exact' | 'derived'
  /** A syntax dump is retained for inspection but is not a complete English explanation. */
  presentation?: 'english' | 'syntax-fallback'
  source: ReadableSource
}

/** One plain-language fact in the default test story. `kind` is optional so
 * cached version-2 payloads written before nested flows remain valid. */
export interface ReadableStoryStep extends ReadableStoryItemBase {
  kind?: 'step'
  role: ReadableStoryRole
}

/** A source-authored execution boundary. Children stay in authored order, so
 * a callback, loop, branch, or retry never reads as if it ran only once. */
export interface ReadableStoryFlow extends ReadableStoryItemBase {
  kind: 'flow'
  role: ReadableStoryRole
  flowKind: ReadableStoryFlowKind
  /** Last source line described by the header; the body has its own rows. */
  headerEndLine?: number
  /** A do/while condition follows its body but is described by the loop row. */
  footerStartLine?: number
  children: ReadableStoryItem[]
}

export type ReadableStoryItem = ReadableStoryStep | ReadableStoryFlow

/** The reader-first altitude in authored execution order. Each row carries its
 * test/setup/action/check role instead of being moved into a role-based bucket. */
export interface ReadableTestStory {
  steps: ReadableStoryItem[]
}

export interface ReaderValueTable {
  caption: string
  columns: [string, string]
  rows: [string, string][]
  total: number
}

export interface ReaderParameter {
  name: string
  type?: string
  defaultValue?: string
  optional?: boolean
  rest?: boolean
}

/** A source-backed expression fragment. Exit names are bound to the owning
 * statement's continuations when compiling a particular section. */
export interface ExpressionFlow {
  entry: string
  nodes: ReadableLeafNode[]
  edges: { from: string; to: string; label: string }[]
}

export interface ReadableFlowLabel {
  evaluation?: ExpressionFlow
  statementLabel?: string
  iterationLabels?: string[]
  transferLabel?: string
  suspension?: 'initial' | 'yield' | 'delegate'
  resources?: ReadableLeafNode[]
  disposal?: ReadableLeafNode
  values?: ReaderValueTable
  sourceOnly?: boolean
  caption?: string
  reason?: string
  boundary?: 'declaration' | 'callback'
  mayThrow?: boolean
  kind: 'action' | 'io' | 'check' | 'decision' | 'try' | 'return' | 'return-io' | 'throw' | 'break' | 'continue' | 'opaque'
  label: string
}

interface ReadableNodeBase {
  flow?: ReadableFlowLabel
  id: string
  /** Exhaustive syntax-level wording retained for version-2 clients. */
  text: string
  /** Natural, structured wording used by current clients when present. */
  english?: ReadableEnglishBlock
  fidelity: ReadableFidelity
  source: ReadableSource
}

export interface ReadableLeafNode extends ReadableNodeBase {
  kind: 'leaf'
  role: ReadableLeafRole
}

export interface ReadableGroupNode extends ReadableNodeBase {
  kind: 'group'
  // Present when the group is an expanded helper-call body rather than an
  // authored `test.step` block. Consumers pick their altitude: the web UI
  // shows only the call as a single line, while the evaluation flowchart
  // keeps descending into the children.
  origin?: 'helper'
  /** Definition body in its own file, distinct from the call-site source.
   * Older saved rosters may only contain the expanded diagram nodes. */
  implementation?: { source: ReadableSource; story: ReadableTestStory } & ReaderArguments
  /** Catch/finally headers align with their owning Try header in English. */
  controlRole?: 'catch' | 'finally'
  children: ReadableNode[]
}

export interface ReadableBranchPath extends ReadableNodeBase {
  role?: 'then' | 'otherwise' | 'case' | 'default'
  children: ReadableNode[]
}

export interface ReadableBranchNode extends ReadableNodeBase {
  kind: 'branch'
  paths: ReadableBranchPath[]
}

export interface ReadableLoopNode extends ReadableNodeBase {
  kind: 'loop'
  initializer?: ReadableLeafNode
  increment?: ReadableLeafNode
  unconditional?: boolean
  loopKind: ReadableLoopKind
  children: ReadableNode[]
}

export type ReadableNode =
  | ReadableLeafNode
  | ReadableGroupNode
  | ReadableBranchNode
  | ReadableLoopNode

export type ReaderArgumentHint = { kind: 'constant'; literal: string } | { kind: 'title'; prefix: string; suffix: string }
export interface ReaderArguments {
  arguments?: string[]
  argumentHints?: Record<number, ReaderArgumentHint>
}

export interface ReaderCall extends ReaderArguments {
  name: string
  line: number
  column: number
  direct?: boolean
  contentColumn?: number
  target: string
}

export interface ReaderDefinition {
  parameters?: ReaderParameter[]
  /** Revision-independent identity for comparing definitions from different suite roots. */
  suiteFile?: string
  id: string
  name: string
  source: ReadableSource
  bodyOffset: number
  calls: ReaderCall[]
  /** Supplied only when the execution graph does not already retain this body. */
  nodes?: ReadableNode[]
  story?: ReadableTestStory
}

export interface ReadableTest {
  navigation?: { calls: ReaderCall[]; definitions: ReaderDefinition[] }
  graph?: TestFlowGraph
  version: typeof READABLE_TEST_VERSION
  title: string
  completeness: ReadableCompleteness
  /** Optional so version-2 payloads cached by an older server still render. */
  story?: ReadableTestStory
  /** Optional compact summary; may omit details and is never the complete review. */
  summary?: ReadableTestStory
  nodes: ReadableNode[]
}
