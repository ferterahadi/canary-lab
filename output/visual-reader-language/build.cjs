const fs=require('node:fs'), path=require('node:path'), esbuild=require('esbuild')
const dir=__dirname
const out=esbuild.buildSync({entryPoints:[path.join(dir,'report.tsx')],bundle:true,write:false,loader:{'.css':'empty'},minify:true,jsx:'automatic',format:'iife',target:'es2022',
  alias:{'@':path.resolve('apps/web/src'),'@shared':path.resolve('shared')},define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'}})
const cssDir=process.env.CANARY_WEB_DIST_ASSETS || path.resolve('dist/apps/web/dist/assets')
const css=fs.readFileSync(path.join(cssDir,fs.readdirSync(cssDir).find(f=>/^index.*\.css$/.test(f))),'utf8')
const readerCss=fs.readFileSync('apps/web/src/shared/ui/test-reader.css','utf8')
const local=`
:root{color-scheme:light dark}body{margin:0;background:var(--bg-base,#f7f8fa);color:var(--text-primary,#20242a);overflow:auto!important}
#root{height:auto;overflow:visible}main{max-width:1340px;margin:auto;padding:30px clamp(12px,3vw,48px);font:15px/1.45 var(--font-sans,system-ui)}
main header p,main footer{color:var(--text-secondary);font-size:13px}main h1{font-size:clamp(26px,3.5vw,40px);font-weight:650;letter-spacing:-.035em}
main nav{display:flex;gap:18px;flex-wrap:wrap;margin:20px 0}main nav label{display:grid;gap:4px;font-size:12px;color:var(--text-secondary)}
main select,.scope-link{background:var(--bg-surface);color:var(--text-primary);padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:14px}
.example{white-space:pre-wrap;padding:13px 16px;border:1px solid var(--border);border-radius:7px;background:var(--bg-surface);font:14px/1.5 var(--font-mono,monospace)}
.expected{margin:10px 0 18px;max-width:90ch}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.revision{min-width:0}
.revision h2{font-size:18px;font-weight:600;margin:7px 0}.revision h3{margin:12px 0 5px;font-weight:600;font-size:13px}
.revision .test-reader{height:clamp(390px,59vh,700px);padding:0}
.revision .cl-test-flow{height:100%;display:flex;flex-direction:column}.revision .cl-flow-sheet{position:relative;flex:1;min-height:0;overflow:auto}
.revision .cl-flow-sheet>svg{flex:none;margin:0 auto}.edge-list{list-style:none;padding:0;font:12px/1.45 var(--font-sans);color:var(--text-secondary)}
.edge-list li{display:grid;grid-template-columns:1fr minmax(40px,auto) 1fr;gap:8px;padding:4px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
.edge-list b{font-family:var(--font-mono);font-weight:500}.revision aside{padding:8px}.revision pre{white-space:pre-wrap}
footer{margin:22px 0}.scope-link{margin-bottom:8px}@media(max-width:650px){.pair{grid-template-columns:1fr}}
`
const js=out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
fs.writeFileSync(path.join(dir,'comparison.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Canary Visual reader · language paths</title><style>'+css+readerCss+local+'</style><div id="root"></div><script>'+js+'</script></html>')
