// Each step is [id, caption, source line, shape]. Edges are [from, to, label, kind].
const plain = (id, group, question, answer, source, steps, edges, options={}) =>
  ({id, group, question, answer, source, steps, edges, ...options})
const sequence = (...ids) => ids.slice(1).map((id,i)=>[ids[i],id])
const commonCall = 'const receipt = await send(build(order))'
const nested = [['compose','Build the order, send the result, wait for it, and store it in receipt',1]]
const nullish = [
  ['start','check'],['check','use','Present'],['check','load','Null or undefined'],['load','use'],['use','end']
]
const wrapped='try {\n  return build()\n} finally {\n  close()\n}'
const awaited=wrapped.replace('return build()', 'return await build()')
const caught='try {\n  return await loadOrders()\n} catch {\n  return []\n} finally {\n  close()\n}'
const loop='for (const order of orders) {\n  try {\n    if (order.cancelled) continue\n    await send(order)\n  } finally {\n    release(order)\n  }\n  markSent(order)\n}'
const exampleOrders = [{id:42,cancelled:true},{id:43,cancelled:false}]
const readyOrders = exampleOrders.map(order=>({...order,cancelled:false}))
const loopHeader = 'for (const order of orders)'
const loopHead = ['iterate',loopHeader,1,'decision']
const enterLoop = [
  ['start','iterate'],['iterate','check','Item found','loop-body'],['iterate','end','No more items','loop-exit'],
]
const sendOutcomes = [
  ['send','Send order and wait',4],
  ['sent','Send succeeded',4],
  ['reason','Keep the send error',4],
  ['release','Finally · Release order',6],
]
const enterFinally = [
  ['send','sent','Fulfilled'], ['send','reason','Rejected','exception'],
  ['sent','release'], ['reason','release'],
]
function orderIteration(releaseThrows, index=0) {
  const {cancelled} = exampleOrders[index]
  const interrupted = cancelled && releaseThrows
  const sendTaken = !cancelled
  return {
    outcome: interrupted ? 'release failed leaves the loop. Order 43 never starts.'
      : cancelled ? 'Cleanup returns. Next order goes back to the loop and selects orders[1].'
      : 'Send and Release succeed. Mark sent runs, then the loop finds no more items.',
    steps: [
      loopHead,
      ['check','Is order.cancelled true?',3,'decision'],
      ['jump',interrupted?'Continue · Reached · cleanup prevented the jump':cancelled?'Continue · Reached':'Continue',3],
      ...sendOutcomes,
      ['mark','Mark order as sent',8],
    ],
    edges: [
      ...enterLoop, ['check','jump',cancelled?'Yes · Taken':'Yes · Skipped'], ['check','send',sendTaken?'No · Taken':'No · Skipped'],
      ['jump','release'], ...enterFinally,
      ['release','iterate',cancelled&&!releaseThrows?'Next order · Taken':'Next order · Skipped','continue'],
      ['release','mark','If sent and released'], ['mark','iterate','Repeat loop','loop-back'],
      ['release','error-end',interrupted?'Error escapes · Taken':'Error escapes · Skipped','throw'],
    ],
    taken: [...(index===0?['start']:[]),'iterate','check',...(cancelled?['jump']:['send','sent']),'release',
      ...(interrupted?['error-end']:cancelled?['iterate']:['mark','iterate','end'])],
  }
}
const interrupted = orderIteration(true)
const releaseComparison = {
  taken:interrupted.taken, outcome:interrupted.outcome, drawings:['Release throws','Release returns'],
  orders:exampleOrders, legend:'Cleanup for the first order', alternate:orderIteration(false), secondIteration:orderIteration(false,1),
}
const failedCalls = [loopHead,['check','Is order.cancelled true?',3,'decision'],['jump','Continue',3],
  ...sendOutcomes,['mark','Mark order as sent',8]]
const pendingSend = [...enterLoop,['check','jump','Yes · Skipped'],['check','send','No · Taken'],
  ['jump','release'],...enterFinally,['release','iterate','Next order · Skipped','continue'],
  ['release','mark','If sent and released'],['mark','iterate','Repeat','loop-back']]
const failedPath = ['start','iterate','check','send','reason','release']
const phases = ['Define the objective','Define boxes and arrows','Inventory the language','Combine the rules','Follow values and calls','Generate captions and views','Prove the rules generalize']
const phase = id => id<4?'Settled':id===4?'In progress':'Ahead'
const graphOfWait = (recovers=false) => ({
  source:recovers?caught:awaited,
  steps:[['call',recovers?'Load orders and wait':'Call build() and wait for its result',2],
    ['value',recovers?'Keep the loaded orders to return':'Keep the value to return',2],
    ['reason',recovers?'Use [] as the fallback':'Keep the reason to rethrow',recovers?4:2],
    ['close','Close',recovers?6:4],['output',recovers?'Return the selected value':'Return the built value',2]],
  edges:[['start','call'],['call','value','Fulfilled'],['call','reason',recovers?'Rejected → catch':'Rejected','exception'],
    ['value','close'],['reason','close'],['close','output',recovers?'Cleanup returns':'Value pending'],
    ...(!recovers?[['close','error-end','Original error pending','throw']]:[]),
    ['close','error-end','Cleanup throws','exception'],['output','end']],
})
const wait=graphOfWait(), fallback=graphOfWait(true)
const loopSteps=[['next',loopHeader,1,'decision'],['check','Is this order cancelled?',3,'decision'],['jump','Continue',3],['send','Send order and wait',4],
  ['keep','Keep the send error',4],['release','Release the order',6],['mark','Mark the order as sent',8]]
const loopEdges=[['start','next'],['next','check','Order found','loop-body'],['next','end','No more items','loop-exit'],['check','jump','Yes'],['check','send','No'],['jump','release'],['send','release','Fulfilled'],
  ['send','keep','Rejected','exception'],['keep','release'],['release','next','Next order'],
  ['release','mark','Send succeeded'],['mark','next'],['release','error-end','Rethrow send error','throw']]

export const groups = ['Objective','Boxes and arrows','Runtime syntax','How rules combine']
export const questions = [
  plain('objective',0,'What should Canary be able to visualize?',
    'An unfamiliar JavaScript or TypeScript codebase. The language and facts available from the source should determine the diagram.',
    '',[],[],{kind:'Scope', note:'This was the goal of the exercise. No particular graph was selected for this question.'}),
  plain('one-box',1,'How many boxes for a nested call, await, and assignment?',
    'One box. Build the order, send the result, wait, and store the value in receipt.',commonCall,nested,sequence('start','compose','end'),
    {quote:'Build the order, send the result, wait for the response, and store it in `receipt`',note:'The requested word “response” requires evidence about the return type. With syntax alone the caption can say “result”.'}),
  plain('deterministic',1,'How can Canary write that sentence deterministically?',
    'Use code to follow evaluation order. Describe the inner argument, the outer call, the wait, and the assignment in one caption.',
    'const receipt = await f(g(order))',[['compose','Call g with order, call f with the result, wait for it, and store it in receipt',1]],
    sequence('start','compose','end'),{kind:'Explanation',note:'You asked how to do this without an LLM. The unnamed-call example was the explanation you were given.'}),
  plain('formatting',1,'If the formatter wraps that statement, does it gain another box?',
    'It stays one box. The source range spans every line of the logical statement.',
    'const receipt = await send(\n  build(order)\n)',[['compose',nested[0][1],[1,3]]],sequence('start','compose','end'),{quote:'yes this should still be one box'}),
  plain('cached',1,'Is one caption enough for cached ?? load()?',
    'Give the choice and the fallback separate boxes. Both successful paths reach use(item).',
    'const item = cached ?? load()\nuse(item)',[['check','Check cached; if present, store it in item',1,'decision'],['load','Call load() and store its result in item',1],['use','Use item',2]],
    nullish,{quote:'should be two boxes'}),
  plain('literal',1,'Does configured ?? 3 still need two boxes?',
    'Yes. A skipped literal is still a visible choice. Zero takes the present-value path.',
    'const retries = configured ?? 3',[['check','Check configured; if present, store it in retries',1,'decision'],['literal','Store 3 in retries',1]],
    [['start','check'],['check','end','Present (including 0)'],['check','literal','Null or undefined'],['literal','end']],{quote:'two boxes'}),
  plain('types',2,'What should the reader show for value as Receipt?',
    'Show only “Store value in receipt” in the flow. Keep the type assertion in the source. The standalone type declaration adds no runtime step.',
    'type Receipt = { id: string }\nconst receipt = value as Receipt',[['assign','Store value in receipt',2]],sequence('start','assign','end'),
    {quote:'yes agree with your recommendation as is',note:'Hover the step or open Code to see the type assertion.'}),
  plain('callback',2,'What if a function is passed and its execution is unknown?',
    'Show “Pass a callback to register”. Make the callback clickable; opening it reveals its body.',
    'register(() => send(order))',[['pass','Pass a callback to register',1]],sequence('start','pass','end'),
    {quote:'yes align, pass a callback to register, and make the callback clickable',callback:'pass'}),
  plain('foreach',2,'Where does a proven built-in array forEach loop appear?',
    'The conversation took your “yes agree” to mean show the loop in the caller, with a clickable callback and an exit for an empty array.',
    'orders.forEach(order => send(order))',[['check','Check for another order',1,'decision'],['run','Run the callback for this order',1]],
    [['start','check'],['check','run','Found'],['run','check','Next order'],['check','end','Finished']],{kind:'Interpreted reply',callback:'run',note:'This assumes Canary can establish built-in array iteration. A custom method with the same name needs its own evidence.'}),
  plain('uncaught',2,'Where does a rejected await go when there is no catch?',
    'Use a solid success arrow to Save the receipt and a dotted rejection arrow to Uncaught. Show a Catch box only for an actual handler.',
    'const receipt = await send(order)\nsave(receipt)',[['send','Send the order and wait',1],['save','Save the receipt',2]],
    [['start','send'],['send','save','Fulfilled'],['send','error-end','If rejected','exception'],['save','end']],
    {note:'You agreed to the route. The following turn interpreted the error path as visible by default.'}),
  plain('join',3,'When paths meet at Publish, how do we know what value arrived?',
    'Draw Publish once. Label its incoming arrows with the value each path carries.',
    'publish(primary ?? fallback())',[['check','Check primary',1,'decision'],['fallback','Call fallback()',1],['publish','Publish the selected value',1]],
    [['start','check'],['check','publish','primary'],['check','fallback','Null or undefined'],['fallback','publish','result of fallback()'],['publish','end']],{quote:'yes i want'}),
  plain('header',3,'Where does makeHeader() go when it comes before a choice?',
    'Give Make the header its own box before checking primary. Swapping the argument order moves it after the paths rejoin.',
    'publish(makeHeader(), primary ?? fallback())',[['header','Make the header',1],['check','Check primary',1,'decision'],['fallback','Call fallback()',1],['publish','Publish the header and the selected value',1]],
    [['start','header'],['header','check'],['check','fallback','Null or undefined'],['check','publish','primary'],['fallback','publish','result of fallback()'],['publish','end']],
    {quote:'agree with this, give make the header its own box',note:'The four-box graph was an agreed design target. At that checkpoint Canary still drew one box.'}),
  plain('shared-cleanup',3,'Should there be one Close box or a copy on each path?',
    'Draw one Close box. After successful cleanup, return the saved value or rethrow the original error. If Close itself throws, the cleanup error escapes.',
    wrapped,[['build','Prepare to return build()',2],['close','Close',4]],
    [['start','build'],['build','close','Value ready'],['build','close','Error pending','exception'],['close','end','Return the built value'],['close','error-end','Rethrow the original error','throw'],['close','error-end','Cleanup throws','exception']],
    {early:true,note:'The early “One call to close()” preview used Canary’s TestPresentation. The four outcomes are available in the recovered preview.'}),
  plain('milestones',3,'Are we still continuing the seven design milestones?',
    'Yes. The objective, diagram rules, and syntax inventory were settled. Combining rules was in progress.',
    '',[],[],{kind:'Progress',items:phases.map((s,i)=>s+' — '+phase(i+1)),note:'You asked to return to the design questions after an implementation detour.'}),
  plain('same-preview',3,'Should the awaited example use the same preview?',
    'Yes. Keep both return forms in one preview so their cleanup timing can be compared.',
    awaited,wait.steps,wait.edges,{older:'await',quote:'can you add `return await build()` to the same preview so I can switch between the two and see when `close()` runs?'}),
  plain('wait',3,'Does return await build() need a separate Wait box?',
    'Keep the call and wait in one box. Close waits for the promise to settle. With return build(), Close runs once the promise is handed back.',
    awaited,wait.steps,wait.edges,{older:'await',quote:'keep the call and wait in one box',note:'The outcome boxes shown here include your subsequent correction.'}),
  plain('one-view',3,'Which view should we use to settle the design?',
    'Work through one slim graph at a time. Agree on the boxes, arrows, and timing before applying the rules to Canary.',
    '',[],[],{kind:'Scope',older:'await',quote:"can we assume we only have one view first, which is slim, that's it",note:'The linked slim exercise preserves that choice. This catalogue also offers the expanded Canary reader you requested for reviewing your answers.'}),
  plain('outcomes',3,'Should Fulfilled and Rejected go straight into Close?',
    'Give each outcome its own box, side by side. Keep the value on one path and the reason on the other, then rejoin at one Close box.',
    awaited,wait.steps,wait.edges,{older:'await',quote:'i like how you split it into two boxes for fulfilled and rejected',note:'You corrected the earlier sketch after finding the direct arrows difficult to see.'}),
  plain('one-diff',3,'Where should agent additions, modifications, and removals appear?',
    'Show all three in one comparison diagram. Keep the removed step in context and show old and new values on the modified step.',
    '// Before: save(receipt); audit()\n// After:  save(receipt, { ttl: 30 }); notify()',
    [['modified','~ Modified · Save receipt → save with TTL 30',2],['removed','− Removed · Audit',1],['added','+ Added · Notify',2]],
    [['start','modified'],['modified','removed','Before'],['modified','added','After'],['removed','end'],['added','end']],
    {diff:true,note:'The tiny receipt example illustrates your comparison rule. The Before and After arrows identify revisions.'}),
  plain('colors',3,'Which colors distinguish edits from execution?',
    'Green for + Added, yellow for ~ Modified, red for − Removed. Fulfilled and Rejected stay neutral. The preview used blue and Taken/Skipped text for execution.',
    '// Before: save(receipt); audit()\n// After:  save(receipt, { ttl: 30 }); notify()',
    [['modified','~ Modified · Save receipt → save with TTL 30',2],['removed','− Removed · Audit',1],['added','+ Added · Notify',2]],
    [['start','modified'],['modified','removed','Before'],['modified','added','After'],['removed','end'],['added','end']],
    {diff:true,older:'await',note:'The original promise preview shows the execution colors. The comparison example here illustrates your edit colors.'}),
  plain('catch',3,'Does a recovering catch need a separate Catch box?',
    'Put catch on the rejected arrow and put “Use [] as the fallback” in its own box. Both outcomes pass through Close.',
    caught,fallback.steps,fallback.edges,{older:'catch',quote:'yes, put catch on the rejected arrow and keep “Use [] as the fallback” in its own box.'}),
  plain('continue',3,'Does continue get its own box?',
    'Yes. Show where the loop chooses continue, then label the arrow after Release “Next order”.',
    loop,loopSteps,loopEdges,{older:'loop',quote:'yes, give `continue` its own box and put “Next order” on the arrow after cleanup.'}),
  plain('two-orders',3,'Can two orders show whether the next iteration really starts?',
    'Yes. Cancellation releases order 42 and reaches 43. A successful send releases and marks 42 before advancing. A rejected send releases 42 and leaves 43 untouched.',
    loop,loopSteps,loopEdges,{older:'loop',note:'Use the original viewer’s three outcome buttons and its Order 42 / Order 43 selector.'}),
  plain('interrupted',3,'When release throws, is “Next order · Skipped” enough?',
    'When Release throws, keep “Next order · Skipped” on the arrow and “Reached · cleanup prevented the jump” in Continue.',
    loop,interrupted.steps,interrupted.edges,
    {...releaseComparison,quote:"i'd put “Reached · cleanup prevented the jump” in the Continue box too. that way i can see that continue was reached and why order 43 never started."}),
  plain('two-errors',3,'Where should the diagram show that the release error replaced the send error?',
    'Order 42 is ready to send. Send rejects with “send failed”. Release then throws “release failed”. The caller receives “release failed”. Order 43 never starts.',
    loop,[...failedCalls,['replace','Replace send failed with release failed',6]],
    [...pendingSend,['release','replace','Error escapes · Taken','exception'],['replace','error-end','release failed','throw']],
    {kind:'Open', orders:readyOrders, drawings:['Separate box','On the arrow'], taken:[...failedPath,'replace','error-end'], alternate:{
      steps:failedCalls, edges:[...pendingSend,['release','error-end','Error escapes · release failed replaces send failed','throw']],
      taken:[...failedPath,'error-end'],
    },note:'Send’s fulfilled and rejected paths meet at one Release. The outgoing error branch shows what reaches the caller when cleanup throws.'}),
  plain('finally-branches',3,'Where do normal and error paths meet when the code has a finally?',
    'Give the error its own branch. Every path that enters finally meets at one Release box.',
    loop,interrupted.steps,interrupted.edges,{...releaseComparison,
      quote:'if the code throws, it should go on separate branch, and then if it goes to finally, it should converge again'}),
  plain('loop-and-errors',3,'How do we see the loop, its input, and one shared Uncaught exit?',
    'Show where each iteration starts and returns. Show the example input that supplies order. Group escaping errors at one Uncaught exit.',
    loop,interrupted.steps,interrupted.edges,{...releaseComparison}),
  plain('one-loop-block',3,'How many blocks should represent the for…of header?',
    'One. The loop header picks the next order. The input panel shows which order it picked for this iteration.',
    loop,interrupted.steps,interrupted.edges,{...releaseComparison,
      quote:"it's better to represent one line as one block, otherwise it is confusing"}),
  plain('loop-exit-left',3,'Where should “No more items” leave the loop?',
    'Put “No more items → End” at the far left, outside the loop. “Item found” enters the loop body on the right.',
    loop,interrupted.steps,interrupted.edges,{...releaseComparison,showCompletion:true,
      quote:'no more items should go out of the loop, so put at the left most graph, no more items -> end'}),
  plain('right-angle-arrows',3,'How should the arrows turn between blocks?',
    'Use horizontal and vertical segments. When an arrow changes direction, give it a right-angle turn.',
    loop,interrupted.steps,interrupted.edges,{...releaseComparison,showCompletion:true}),
]
