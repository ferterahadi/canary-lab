const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')

// The archived viewer is a self-contained production bundle. Keep its other
// examples, layout, controls and styles intact when adding a loop scenario.
const directory = path.dirname(__dirname)
const original = fs.readFileSync(path.join(directory, 'finally-reader.html'), 'utf8')
const originalHash = 'e6bb2a808a12e0dd405e34c2e988a6de684937959f54123ea2be86fa2daedefd'
if (createHash('sha256').update(original).digest('hex') !== originalHash) {
  throw Error('The original viewer changed. Check its loop implementation before rebuilding.')
}
let viewer = original
function change(before, after) {
  if (viewer.split(before).length !== 2) throw Error('Expected one loop integration point: ' + before)
  viewer = viewer.replace(before, () => after)
}

// Run the original two-order function and iterator with one new release behavior.
change('rejection:"Rejected send"},ML=', 'rejection:"Rejected send",cleanup:"Cancelled · release throws"},ML=')
change('async function NL(e){let A=', 'async function NL(e){const cleanupError=new Error("Release failed");let A=')
change('r.id===Vs[0]&&e==="cancelled"', 'r.id===Vs[0]&&(e==="cancelled"||e==="cleanup")')
change('B&&r.path.push("skip"),B', 'B&&r.path.push("skip"),B&&e==="cleanup"&&r.events.push("Reached continue"),B')
change('B.path.push("release"),B.events.push("release("+r.id+") ran")',
  'B.path.push("release");if(r.id===Vs[0]&&e==="cleanup"){B.cleanupFailed=true;B.events.push("release("+r.id+") threw");throw cleanupError}B.events.push("release("+r.id+") ran")')
change('if(r!==n||!i)throw r;i.path.push("error"),i.events.push("The send error left the loop")',
  'if(!i||(r!==n&&r!==cleanupError))throw r;i.path.push("error");i.events.push(r===cleanupError?"The release error left the loop":"The send error left the loop")')
change('function GL(e){return e?', 'function GL(e){if(e?.cleanupFailed)return "Release threw";return e?')

// Keep a single error destination. In the new scenario, identify the release
// call as the source of the error and keep the original Next order arrow visible.
change('let t=FL.map(n=>{let i=e[n.from]', 'let t=FL.map(n=>{if(A?.cleanupFailed&&n.from==="release"&&n.to==="error")n={...n,label:"Release threw"};let i=e[n.from]')
change('children:n.label})]},n.from+n.to)',
  'children:A?.cleanupFailed&&n.from==="release"&&n.to==="next"?[n.label,(0,oA.jsx)("tspan",{x:n.lx,dy:"1.15em",children:"Skipped"},"state")]:n.label})]},n.from+n.to)')
change('function Ey({source:e}){let[A,t]=(0,Et.useState)("cancelled")',
  'function Ey({source:e}){const [explain,setExplain]=Et.useState(true);let[A,t]=(0,Et.useState)("cleanup")')
change('Object.entries(ML).map(([E,[I,d]])=>{let f=',
  'Object.entries(ML).map(([E,[I,d]])=>{if(A==="cleanup"&&E==="error"){I="Exit with release error";d="release(order)"}if(o?.cleanupFailed&&E==="skip"&&explain)I="Continue · Reached · cleanup prevented the jump";let f=')
change('className:"trace-panel","aria-live":"polite",children:[(0,oA.jsx)("h2",{children:"Execution order"})',
  'className:"trace-panel","aria-live":"polite",children:[o?.cleanupFailed&&(0,oA.jsxs)("label",{className:"cleanup-choice",children:[(0,oA.jsx)("input",{type:"checkbox",checked:explain,onChange:event=>setExplain(event.target.checked)}),"Explain the interrupted jump in Continue"]}),(0,oA.jsx)("h2",{children:"Execution order"})')
change('?.mode??"awaited",[A,t]', '?.mode??"loop",[A,t]')
change('</style>', '.cleanup-choice{display:flex;align-items:baseline;gap:7px;margin-bottom:12px;color:var(--sub);font:12px/1.4 var(--font-sans);cursor:pointer}.cleanup-choice input{accent-color:var(--live)}</style>')

fs.writeFileSync(path.join(directory, 'cleanup-reader.html'), viewer)
