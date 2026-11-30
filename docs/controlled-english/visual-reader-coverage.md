# Visual reader coverage

Canary parses JavaScript, JSX, TypeScript and TSX with TypeScript 5.9.3. The [grammar inventory](typescript-ast-vocabulary.md) covers individual syntax kinds. The [compiler inventory test](../../apps/web-server/src/shared/readable-tests/syntax-coverage.test.ts) checks the public expression and statement families against the installed compiler. This map describes the **visible caption** and the limits of the **control-flow graph**. Understanding the syntax of a call does not establish what the callee does.

The compiler inventory lists **33 statement kinds and 54 expression kinds**. For statements, 18 are executable statements or control containers, 13 are declaration, type, nested or module forms, and 2 are recovery/compiler-only forms. For expressions, 38 have direct translation probes, 12 belong to their parent, and 4 are recovery/compiler-only forms. Those counts describe parser coverage. The table identifies where Visual can also offer a more specific caption.

Both graphs use the same readable nodes, source ranges and caption precedence. In the sidebar, a column routes branches to their actual destinations. Expand keeps the section and gives the same graph more room. An ordinary helper click enters its definition, Back returns to the caller, and Command-click or Control-click opens the selected step in Code.

| Executable syntax or source construct | Earlier Visual label | Current caption and behavior |
| --- | --- | --- |
| Authored Playwright steps and direct helper calls | Authored title or split function name | Keep the author's title. Name the helper and show short arguments. Long argument lists remain available in Code. Resolved calls inside a step have individual definition links in its caption, or directly below it when the caption abbreviates the call. The reader also lists them in the function picker. |
| Equality, ordering, type matchers and latency checks | Descriptive for common matchers, some operands reduced to their last name | Keep the comparison operator, including inclusive bounds. Trace a duration to a difference between readings of the same clock and HTTP status to an awaited fetch response. Keep the full source operand when its origin is unclear. |
| Other matchers and assertion chains | Generic matcher name | Keep the matcher and arguments or the qualified assertion expression, including negation and asynchronous modifiers. Custom matcher semantics require its implementation. |
| If, switch and loops | Questions, sometimes just an identifier | Identify the condition or switch input, distinguish loose and strict comparisons, and name the binding for key/value iteration. The graph carries true/false, case, repeat and exit paths. |
| Try, catch, finally, throw, return, break, continue | Short syntax names or a generic error | Name the guarded steps, handler, cleanup, thrown value, returned expression or jump target. Long constructed error messages get a preview. The dotted “If thrown” path ends at “Uncaught” when an exception would leave the current test or helper. An explicit catch routes to its handler. Both are possible paths until a matching run supplies evidence. Cleanup is drawn separately when normal completion and rethrow have different destinations. |
| Variables, destructuring, assignments and updates | Often just “Set” and the name | Show the binding and initializer, or distinguish a declaration without an initializer. Preserve compound operators. Describe increment, decrement and deletion. A destructuring pattern stays recognizable as source. |
| Verified Node filesystem and path calls | Method name, such as “Mkdir sync” or “Join” | Describe creating directories, joining path segments, exclusive file creation, reading, writing and closing. Recognize supported import forms and options. An uncertain receiver, spread option or different overload retains the actual call. |
| Other calls, constructors, await, yield and debugger | Often just the final method name | Show the call expression, constructed value, awaited expression, yielded value or debugger action. A familiar spelling alone does not prove an external effect. |
| Literals, member/index access, arithmetic, logical/conditional expressions, template/JSX/tagged expressions, spread, functions and classes inside expressions | Controlled English or generic surrounding statement | Describe the enclosing evaluation, binding or return and retain its operands as source where needed. Guards, selected operands, ternaries and conditional writes have explicit paths in the contexts below. Unresolved callback execution stays with its caller. |
| Blocks, declarations, imports and exports | Generic syntax or controlled English | Name the block, function, class, enum, namespace, import or export. Definitions describe registration or creation. Class-definition work, enum members, runtime namespace bodies and scoped resource disposal have explicit steps. Loading external modules remains an execution boundary. |
| Labels, with-scopes, dynamic calls and unsupported syntax | Generic or unresolved | Resolve jumps to enclosing lexical labels. Inside a non-strict script’s with-scope, show the body and mark unqualified calls as dynamically resolved. Show retained source for unknown behavior. |
| Empty statements, interfaces, type aliases, ambient declarations, overload signatures and explicit type-only imports/exports | Could appear between runtime steps | Omit them from newly compiled test/helper execution paths. Whole-file comparison retains source declarations so a type change is still reviewable. Type annotations and assertions belong to the owning expression; comments are available with the source. |
| Tokens, modifiers, punctuation, compiler-only and malformed nodes | Structural input or source fallback | Produce no independent executable step. A parser recovery or unsupported node can yield a partial reading. |

## Helper inputs and literal values

Helper graphs show the parameter names, declared types and defaults above Start. Entering from a call also shows the supplied source expressions. A spread argument keeps its original argument list because its runtime length determines the binding. A definition opened without a caller shows its declaration.

The input panel keeps the expression beside a value when its origin can be shown. A named constant initialized with a primitive literal is labeled **Source constant**. The reader also recognizes a single title interpolation of the same constant loop binding passed to the helper. A matching recorded attempt supplies the **Recorded title text** for that case. The title preserves a string representation; it cannot recover an object's identity or fields. Calls, mutable bindings and ambiguous title substitutions retain their expressions. The reporter does not snapshot arbitrary JavaScript arguments.

Awaited global `fetch` calls use the destination, supported literal method and a directly supplied numeric `AbortSignal.timeout` when available. The full options remain in Code and the source tooltip. Custom functions called `fetch` follow the regular helper or call rules. Assertion colors identify syntax in both charts; an observed execution badge additionally requires playback for the matching source revision.

Large array literals (four or more entries, or over 160 source characters) have a short caption and an inspectable table. For arrays of pairs consumed by an immediately following destructuring loop, the loop supplies the column names. When each first value spreads the same identifier, the first column shows the overrides. String constants can supply message text. Other expressions stay visible as source. Returned objects can expose field mappings in the same inspector. Tables preview up to 100 rows and shorten long expressions. Code retains the whole statement.

Object declarations can take their graph caption from how the value is used. The reader follows TypeScript bindings through constant aliases, object spreads, literal case arrays, for-of loops and resolvable suite helpers. A fetch body, URL query parameter or expected assertion operand supplies the role. Returning the object or passing it to a named helper can supply a simpler caption. The analyzer bounds traversal and keeps source available when it cannot establish the use. Slim and expanded graphs share the caption.

## How the graphs choose wording

| Source evidence | Shared Visual caption |
| --- | --- |
| Two readings of the same global `performance.now()` or `Date.now()` are subtracted, optionally rounded, and checked against 1500 | “Check elapsed time is under 1.5 seconds.” The matcher sets the relation. A direct numeric literal or a bound numeric constant supplies the threshold. |
| A helper returns a value taken from an awaited global fetch response's `status` | “Check HTTP status is 201.” The helper, result, returned property and local binding may all be renamed. |
| A field called `elapsedMs` holds a counter, or the failure message mentions POST alongside an unrelated `status` field | Keep the operand and number as written, for example “Check metrics.elapsedMs is under 1500.” |
| An assignment calls `toISOString()` on a date built from `Date.now()` minus a literal millisecond offset | Name the actual assignment target and the ISO timestamp offset. |
| A pair table is unpacked by a loop, or a returned object has a single literal tag and a list containing one tagged object | Take the names from the binding or property keys. Multiple plausible tags use the field-count summary. |
| Authored step titles, fixture aliases, filesystem operations and test matchers | Recognize the framework binding, import or API member. A framework method such as `toBeLessThan` has defined behavior. Ordinary helper names and unresolved operands stay visible as source. |

The [value tracer](../../apps/web-server/src/shared/readable-tests/reader-value-origin.ts) follows constant aliases, static property selection, object destructuring and the sole final return of a resolved local or suite helper. A mutable or escaping wrapper, ambiguous returns, different clocks, unknown unit conversion, or traversal limit can end the trace. It does not measure elapsed time or read runtime values. Captions use the current source model. Older execution labels and story text have separate compatibility rules.

## Trace from source to a box

The TypeScript parser supplies the syntax tree and source ranges. Canary resolves symbols in the inspected suite revision, translates each statement into a readable operation, and compiles the possible paths between operations. Both chart sizes use the same caption and edges. A definition link inside a box is available for inspection even if that particular call did not execute.

| Example source | Syntax and role | Operation and paths | Shared Visual result |
| --- | --- | --- | --- |
| `expect(ripe(baskets())).toEqual([])` | An outer matcher call, with two local function calls in its operand | From the previous step, evaluate the argument before invoking its caller, then compare. Success continues; an exception follows the nearest enclosing handler or leaves the section. | One assertion box, “Check ripe(baskets()) is []”. Each function name opens its own definition. Inspecting a helper does not add a visit to the run. |
| `expect(batch.span).toBeLessThan(1500)` where the helper returns `performance.now() - start` from the same clock | Property selection and call expression, with a proven duration and a matcher | Normal path continues if the assertion holds. Changing the matcher to `toBeLessThanOrEqual` includes the boundary. | “Check elapsed time is under 1.5 seconds” becomes “Check elapsed time is at most 1.5 seconds”. Renaming the helper and the field preserves the unit. |
| `expect(other.elapsedMs).toBeLessThan(1500)` where `elapsedMs: entries.length` | Same matcher shape, different property producer | Compare a count to a number. The property name gives no evidence of a duration. | “Check other.elapsedMs is under 1500”. |
| `if (queue.length < 5) take()` | Binary comparison in a condition | Yes enters the body, No continues past it. An exception during evaluation follows the error destination. | “Check whether queue.length is less than 5”. Changing `<` to `<=` changes the relation to “is at most 5”. |
| `await transport[mode](parcel)` | Awaited call through a computed property | Await the result, then continue, or take the exception path. The callee is unknown. | “Wait for transport[mode](parcel)”. Code and the hover preview retain the expression. |
| `type Score = number` | Type alias, erased at runtime | No incoming or outgoing runtime edge. | No execution box. The declaration is still visible in Code and whole-file comparison. |

### How source expressions become paths

The [expression compiler](../../apps/web-server/src/shared/readable-tests/expression-flow.ts) translates a guard with two continuations (truthy and falsy). In value position it passes the selected operand to the enclosing operation. It applies these rules recursively to nested logical, conditional, optional and awaited expressions. The [graph compiler](../../shared/test-view/flow-graph.ts) connects exits to the enclosing statement, handler, loop, or cleanup. Source ranges also supply the hover excerpt and definition links. These are static possibilities. The independent [edge regressions](../../apps/web-server/src/shared/readable-tests/language-flow.test.ts) exercise the two layouts and inspect destinations.

| Map row and source | Earlier graph | Shared graph and caption |
| --- | --- | --- |
| 14 · `if (hasToken && isFresh()) await load()` | One decision for the entire guard | “Check whether hasToken is truthy”. Falsy goes to the continuation. Truthy checks `isFresh()`. Its truthy branch reaches “Wait for load()”. Both falsy paths skip the body. |
| 15 · Same guard with logical OR | Same paths as AND | Truthy on `hasToken` jumps straight to the body. Only its falsy branch calls `isFresh()`. |
| 16 · `const v = box?.read() ?? fallback()` | One binding | Read the receiver once. Nullish bypasses method lookup and invocation. A present receiver calls its method. Only a missing receiver or nullish result calls `fallback()`. Both alternatives bind the selected value. |
| 17 · `const x = ok ? left() : right()` | One binding | Test `ok`, call exactly one arm, then “Bind x to the selected value”. |
| 25 · `break outer` inside nested loops | Opaque label | Target the statement after the labeled loop. A labeled continue targets that loop’s next iteration. Enclosing cleanup runs on the way out. |
| 26 · `with (record) { read(value) }` in a non-strict script | Opaque scope | Enter the scope, then “Evaluate read(value) with dynamic name lookup”. The runtime object can override the enclosing bindings. |
| 36 · `function* seq() { yield 1; return 2 } const it = seq()` | One declaration and one binding | The caller creates the iterator. Its definition waits for the first advance. “Yield 1” has separate next, throw and return destinations. A normal next reaches “Return 2”. |
| 42 · `class Ticket { static seed = make(); #id = 1 }` | One declaration | Evaluate heritage and computed member keys, then static initializers and static blocks in source order. “Initialize static seed with make()” runs at class definition. Instance fields and method bodies wait. |
| 44 · `enum Tone { A = tick() } namespace Plot { export const n = boot() }` | Two declaration boxes | Initialize the enum member, then enter the namespace and evaluate `boot()`. Type-only namespaces disappear from a runtime graph. The revision’s compiler options govern const-enum preservation. |
| 45 · `using item = acquire(); work(item)` | Acquisition and use | Acquire, use, then “Dispose item if registered”. Successful registrations unwind in reverse order on normal and abrupt exits. Failed registration skips that resource’s disposer. A second error during unwinding has a suppressed-error path. |
| 53 · `const token = cached &#124;&#124; load()` | One assignment | Truthy selects `cached` itself. Falsy calls `load()`. Both feed the same binding. |
| 54 · `state.limit ??= limit()` | One update | Read the target and save its reference. Only null or undefined reaches the call and write. Zero skips both. |
| 59 · `state.ready &&= refresh()` | One update | Only truthy reaches the call and write through the saved reference. The related logical OR assignment writes only on falsy. |

A condition caption asks about truthiness even when the operand is a call. A guard with AND requires successive truthy outcomes. OR skips the right side when the left is truthy. A nullish check uses the two named outcomes **Nullish** and **Present**. A known optional-chain miss supplies undefined. A value join carries the actual selected operand. These distinctions follow [JavaScript expression evaluation](https://tc39.es/ecma262/multipage/ecmascript-language-expressions.html).

**Boundaries.** Arbitrary calls, callbacks, embedded expressions inside opaque argument lists and computed API implementations can still occupy a single source-backed box. Generator sections describe possible iterator entries and outcomes. They do not predict an external caller’s schedule or inline each call to next. Decorator behavior, dynamic scope bindings, externally emitted code and a delegated iterator’s implementation require source or runtime evidence. Automatic enum values are described as automatic unless the initializer is explicit. Shared switch-case resource lifetimes across fallthrough and yields nested in arbitrary enclosing expressions require source inspection.

The default execution labels used by older reports still contain spelling-based shortcuts for `Date.now()`, methods named `ok` or `json`, and timeout message text. A new Visual caption takes precedence when one is available. These shortcuts are weaker than the reader's binding-checked directory, fetch and duration rules. Dynamic dispatch, custom matchers and conflicting helper return values still need source inspection.

## Run the syntax audit

From the Canary Lab source checkout:

```sh
npm run audit:syntax -- ../canary-lab-workspace/features
npm run --silent audit:syntax -- --english --json ../canary-lab-workspace/features/04-cns-wa-inline-send
```

Supply one or more files or directories. With no paths the audit scans the bundled example suites. It reads source without executing tests and checks the installed compiler's syntax-kind inventory. Parser diagnostics include the TypeScript error code, file, line and column. For a clean parse it runs Canary's grammar translator on each top-level statement and reports the first unsupported construct or translator failure in each such statement. A file with parse errors lists its diagnostics and skips its recovery tree.

`--english` also checks the file and test English views for missing explanations and syntax-only fallbacks. These are rendering findings. An ordinary source-backed Visual caption can still be the most accurate wording available. The command exits with 0 for a clean scan and 1 for findings or invalid inputs.

## Remaining limits

The reader does not infer application-specific intent from an unresolved call, simulate a callback, or predict runtime values and errors. File and path captions currently cover selected synchronous Node operations. Arbitrary CommonJS re-exports, computed method names and dynamically assembled options retain a call or assignment caption. Unknown expression internals stay inside the source-backed step. Previously recorded graphs retain their original labels and topology when their source is unavailable for retranslation.

The [caption rules](../../apps/web-server/src/shared/readable-tests/flow-label.ts), [statement and Node operation rules](../../apps/web-server/src/shared/readable-tests/reader-statement-caption.ts) and [regression cases](../../apps/web-server/src/shared/readable-tests/reader-statement-caption.test.ts) are the executable references.
