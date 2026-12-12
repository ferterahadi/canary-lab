# Visual reader design Q&A

**Checkpoint: 3 of 7 design milestones settled.** Milestone 4 is in progress. The [current question](#one-block-for-the-loop-header) is how the one-block preference applies when a condition and a `continue` share a line. The condition-value and two-error questions remain open.

The first-principles exercise began on November 30–December 1, 2026 (Singapore time) and resumed on December 8. The questions are condensed. Quoted replies preserve the owner's wording. Preview observations describe what we tried during the conversation. [Original design chat](codex://threads/01a21353-3a89-7ae0-813d-6613a90f5314) · [Continuation](codex://threads/01a25527-e701-7b61-9f51-632efdbb526a)

[Browse all questions and visual choices](../../output/visualizations/design-questions.html). The catalogue uses Canary's expanded Visual/Code reader to draw the recorded choices. It marks scope and progress questions separately, identifies interpreted replies, and leaves the unanswered question open. Earlier exercises are linked alongside their reconstructions.

## 1. What should Canary be able to explain?

**Q. What input should count as a fair test of the visualizer?**

**A.** An unfamiliar JavaScript or TypeScript codebase. Canary should derive the order, choices, and captions from the language and facts it can establish about the code. The owner asked how to do this “deterministically , without LLM , just code”.

## 2. What earns a box or an arrow?

| Question | Answer from the exercise |
| --- | --- |
| How many boxes for `const receipt = await send(build(order))`? | **One.** The owner's caption was “Build the order, send the result, wait for the response, and store it in `receipt`”. The proposed caption rule follows the value from the inner call to the outer call, then through the wait and assignment. “Response” needs evidence about the return value. With only the syntax, “wait for the result” is justified. |
| What if a formatter puts `build(order)` on a separate line? | “yes this should still be one box”. This refined the initial “one line of code” answer to **one logical statement** for straight-line work. The box links to its full source range. |
| Is one caption enough for `const item = cached ?? load()`? | “should be two boxes”. Show **Check cached** and **Call load and store its result**. A present value skips the second box. A following `use(item)` is a third box reachable from either successful path. |
| Does `const retries = configured ?? 3` still split when the fallback is only a literal? | “two boxes”. The choice itself is visible, even when the skipped expression has no side effect. For `configured = 0`, the path skips **Store 3**. |

## 3. Which parts of the syntax represent runtime work?

| Question | Answer from the exercise |
| --- | --- |
| What should the box say for `const receipt = value as Receipt`? | The owner accepted **Store `value` in `receipt`**. Source hover shows `as Receipt`. A standalone type declaration contributes zero runtime boxes. |
| What can Canary show for `register(() => send(order))` when it cannot establish when the callback runs? | “pass a callback to register, and make the callback clickable”. Opening it reveals **Send the order**. Back returns to the caller. The caller shows that a function was passed. |
| If Canary can prove `orders.forEach(...)` uses the built-in array method, where does the loop appear? | The reply to the two-option question was “yes agree”. The next turn interpreted that as **show the loop in the caller**, with an exit for an empty array and a clickable callback. The interpretation depends on proving which method runs. |
| For `const receipt = await send(order)` followed by `save(receipt)`, what if the author wrote no `catch`? | The owner agreed to a solid success arrow to **Save the receipt** and a dotted **If rejected** arrow to **Uncaught**. Only an actual handler earns a **Catch** box. The next turn treated the failure path as visible by default. |

The parser inventory milestone classified 33 statement kinds and 54 expression kinds. That count covers recognizing individual constructs. The next questions tested whether their rules still worked together. [Syntax inventory](typescript-ast-vocabulary.md)

## 4. What happens when the rules combine?

### A choice inside a function argument

**Q. In `publish(primary ?? fallback())`, how can the reader tell what reaches `publish`?**

**A.** Draw **Publish** once, where the two paths rejoin. The owner wanted the incoming arrows labeled `primary` and `result of fallback()`. If `primary` is `0`, Publish receives `0` directly. If it is `null`, Publish receives the result of the fallback call.

**Q. Where does `makeHeader()` belong in `publish(makeHeader(), primary ?? fallback())`?**

**A.** “give make the header its own box”. It runs before the choice. If it throws, neither the fallback nor Publish runs. The conversation proposed swapping the arguments as a check: with `publish(primary ?? fallback(), makeHeader())`, **Make the header** must move after the paths rejoin. At this checkpoint the reader still rendered the original example as one box. The four-box version was the agreed target.

### Return, await, and shared cleanup

**Q. Should `try { return build() } finally { close() }` draw Close twice?**

**A.** Draw **one Close box**. The owner selected the proposal to label the paths **Return the built value** and **Rethrow the original error**. If cleanup itself throws, its error escapes. When the conversation briefly moved into implementation, the owner asked to continue the seven design milestones. Composition remained the current milestone.

**Q. Does `return await build()` need a separate Wait box? How do we see the timing difference?**

**A.** “keep the call and wait in one box”. The owner asked to switch between both versions in the same preview. With a pending promise, `return build()` runs Close immediately after receiving the promise. With `return await build()`, the Close counter stays at zero until the promise settles. The owner then narrowed the exercise to the **slim view only**.

**Q. Where should Fulfilled and Rejected land?**

**A.** The first sketch sent both arrows straight into Close. The owner corrected it: “fullfil and reject should land to different box”. The accepted preview placed **Keep the value to return** and **Keep the reason to rethrow** side by side. Both paths then enter the single Close box. After trying it, the owner said, “i like how you split it into two boxes for fulfilled and rejected”.

**Q. How should someone see what an agent changed and which path ran?**

**A.** Show all source edits in the **same diagram**. Use green **+ Added**, yellow **~ Modified**, and red **− Removed**. Show the old and new value at a modified step and retain a removed step in its original position. The owner reserved those colors for edits. The preview used neutral **Fulfilled** and **Rejected** labels, a blue **Taken** path, and a **Skipped** label on the other path.

### A catch that recovers

```js
try {
  return await loadOrders()
} catch {
  return []
} finally {
  close()
}
```

**Q. Does `catch` need its own box here?**

**A.** “put catch on the rejected arrow and keep “Use [] as the fallback” in its own box.” The owner requested both paths in the same preview. **Rejected → catch** selects the empty list. **Fulfilled** keeps the loaded orders. Both run Close once before returning the selected value.

### Continue inside try/finally

```js
for (const order of orders) {
  try {
    if (order.cancelled) continue
    await send(order)
  } finally {
    release(order)
  }
  markSent(order)
}
```

**Q. Does `continue` need a box, or is a Next order arrow enough?**

**A.** “give `continue` its own box and put “Next order” on the arrow after cleanup.” The box shows where the jump was chosen. The arrow shows when it takes effect.

**Q. Can we try two orders so we can see whether the second one runs?**

**A.** Yes. The owner asked to try cancellation, a successful send, and a rejected send. The preview lets the reader choose what happens to order 42. Order 43 succeeds if reached. [Local interactive preview](../../output/visualizations/finally-reader.html#loop)

| Order 42 outcome | What happens to order 42 | Does order 43 run? |
| --- | --- | --- |
| Cancelled | Take `continue`, release once, skip Send and Mark sent. | Yes, via **Next order** after Release. |
| Send succeeds | Send, release once, then mark as sent. | Yes, on the next iteration. |
| Send rejects | Keep the error, release once, then exit the loop with the error. | No. The preview showed **Not reached** and zero calls. |

### When cleanup interrupts continue

**December 8, 2026.** Keep the loop above. Order 42 is cancelled and order 43 is ready to send. Vary only what happens inside `release(order)` for order 42.

| What happens in `release(42)` | Was `continue` reached? | Does order 43 start? |
| --- | --- | --- |
| Returns normally | Yes | Yes. The loop takes **Next order**. |
| Throws `Error("release failed")` | Yes | No. The error leaves the loop. |

Both traces were checked in Node.js. In the second trace, the `continue` statement was reached, cleanup ran once, and the **Next order** arrow was skipped.

![Continue is reached. Release order 42 throws. The Next order arrow is skipped, order 43 never starts, and the release error leaves the loop.](cleanup-interrupts-continue.png)

**December 10 preview feedback.** The owner found the isolated diagram unclear and supplied a screenshot of Canary's expanded test reader with Visual/Code tabs, Test overview, Fit to width and a dotted canvas. The original exercise used more than one viewer. The [early “One call to close()” page](../../output/visualizations/one-close-recovered.html) was rebuilt from the React entry and example saved in the chat with the current Canary components. The later [two-order exercise](../../output/visualizations/finally-reader.html#loop) is the saved slim preview. Its [cleanup-failure variant](../../output/visualizations/cleanup-reader.html#loop) adds **Cancelled · release throws**.

**Q. When release throws, is “Skipped” on the Next order arrow enough, or should the Continue box also say “Reached · cleanup prevented the jump”?**

**A.** “i'd put “Reached · cleanup prevented the jump” in the Continue box too. that way i can see that continue was reached and why order 43 never started.”

**Q. Where do normal and exceptional paths meet when the code has a `finally`?**

**A.** “if the code throws, it should go on separate branch, and then if it goes to finally, it should converge again”

In the [cancelled-order example in Canary’s expanded reader](../../output/visualizations/design-questions.html#finally-branches), Continue, Send fulfilled, and Send rejected each enter the same **Finally · Release order** box. A successful release lets the pending jump take effect. If release throws, the release error leaves the loop.

### Make the loop, input, and uncaught exit visible

**Q.** “how do we know if this is a loop” and “where does 42 comes from ? because the code only says if (order.cancelled) continue”

**A.** The earlier drawing began inside the first iteration. The revised [loop example](../../output/visualizations/design-questions.html#loop-and-errors) starts at `for (const order of orders)`. Show the loop header, the return arrow, and the normal exit when the iterator runs out. Display the example input beside the graph:

```js
const orders = [{ id: 42, cancelled: true }, { id: 43, cancelled: false }]
```

On iteration 1, the loop binds `order` to `orders[0]`. That object supplies both `order.id === 42` and `order.cancelled === true`. The condition reads the flag. Captions in the loop use the variable name so they also apply to iteration 2.

**Owner’s choice for escaping errors.** “uncaught would be nice if it has separate branch and group all uncaught together, rather than have one branch of each uncaught”

Use one **Error escapes** branch into one **Uncaught** exit. If send rejects and cleanup returns, the send error escapes. If cleanup throws, the release error escapes. The viewer highlights the exit for the selected iteration. After a successful release for order 42, the reader can select iteration 2 and follow order 43 to normal loop completion.

![The for…of header is a single block. Both return arrows lead back to it. The input panel identifies the current order.](finally-branches-order-42.png)

**Q.** On iteration 2, should the condition box itself show `order.cancelled → false`, or is the highlighted input enough?

**A.** Open.

### One block for the loop header

**Q.** Does `for (const order of orders)` need a separate “Set order to the next item” block?

**A.** “it's better to represent one line as one block, otherwise it is confusing”. The owner explained that the loop header already says how the next item is selected. In the [revised drawing](../../output/visualizations/design-questions.html#one-loop-block), one block links to that header. **Item found** enters the body, **No more items** exits, and the return arrows go straight back to the same block. The example input shows the value of `order` for the selected iteration.

**Q.** For `if (order.cancelled) continue`, should the check and `continue` share one block, or should Continue keep its own block to show when the jump was reached?

**A.** Open. The preview still uses the earlier choice of a separate Continue block while this case is under discussion.

### Put normal loop completion on the far left

**Q.** Where should **No more items → End** appear?

**A.** “no more items should go out of the loop, so put at the left most graph, no more items -> end”

The [rearranged loop example](../../output/visualizations/design-questions.html#loop-exit-left) opens on order 43, the last item. After that iteration, the loop checks for another item and follows the left branch to **End**. The loop body and both return arrows are to its right. An escaping error still goes to **Uncaught**.

![The loop header leads left to No more items and End. The highlighted final iteration returns to the header and takes this exit.](loop-exit-left.png)

**Q.** How should arrows turn between blocks?

**A.** Use horizontal and vertical segments, with a 90° bend wherever the direction changes. The owner found the mix of straight and diagonal connectors harder to read. The [updated viewer](../../output/visualizations/design-questions.html#right-angle-arrows) applies this to the branches, the return arrows, and the shared error exit.

### When Send and Release both fail

Use the same loop. Order 42 is ready to send. `await send(order)` rejects with `send failed`. The loop enters `finally` with that error pending. Then `release(order)` throws `release failed`. Only the release error reaches the caller. Order 43 never starts.

**Q. Should replacing the pending send error get its own box, or should the arrow leaving Release explain the replacement?** [Compare the two drawings](../../output/visualizations/design-questions.html#two-errors)

**A.** Open. After this example, resume the first-principles exercise with different code snippets and their visualizations, one question at a time.

## Where to resume

| Milestone | Current design status |
| --- | --- |
| 1. Define the objective | Settled. Unfamiliar JS/TS is a valid input. |
| 2. Define boxes and arrows | Settled. Straight-line work can share a box. A conditional choice exposes separate paths. |
| 3. Inventory the language | Settled for the design exercise. The inventory distinguishes runtime work, parts of expressions, and erased syntax. |
| 4. Combine the rules | **In progress.** One block for the loop header is settled. Next, consider the single-line conditional jump. |
| 5. Follow values and calls | Ahead. Trace aliases and helpers across files and identify targets that depend on runtime data. |
| 6. Generate captions and views | Ahead. Use one graph for captions, source links, and the slim and expanded views. |
| 7. Prove the rules generalize | Ahead. Try unseen code, rename identifiers, then change an operator or branch and compare the diagrams. |
