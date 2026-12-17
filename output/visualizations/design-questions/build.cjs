const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')
const root=path.resolve(__dirname,'../../..')
const output=path.dirname(__dirname)
const assets=path.join(root,'dist/apps/web/dist/assets')
const base=fs.readFileSync(path.join(assets,fs.readdirSync(assets).find(name=>/^index.*\.css$/.test(name))),'utf8')
  +fs.readFileSync(path.join(root,'apps/web/src/shared/ui/test-reader.css'),'utf8')
function page(entry, filename, title, stylesheet, aliases={}) {
  const build=esbuild.buildSync({entryPoints:[path.join(__dirname,entry)],bundle:true,write:false,loader:{'.css':'empty'},minify:true,jsx:'automatic',format:'iife',target:'es2022',
    alias:{'@':path.join(root,'apps/web/src'),'@shared':path.join(root,'shared'),...aliases},
    define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'}})
  const js=build.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  fs.writeFileSync(path.join(output,filename),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+base+fs.readFileSync(path.join(__dirname,stylesheet),'utf8')+'</style><div id="root"></div><script>'+js+'</script></html>')
}
if (!process.argv.includes('--catalog-only')) {
  const {extractTestsFromSource}=require('../../../apps/web-server/src/shared/ast-extractor.ts')
  const example=require('./example.cjs')
  const source=example.toString().split('\n').slice(1,-1).map(line=>line.slice(2)).join('\n')
  const test=extractTestsFromSource('cleanup.spec.ts',"test('Build with cleanup', () => {\n"+source+'\n})',undefined,undefined,{kind:'working-tree'}).tests[0]
  fs.writeFileSync(path.join(__dirname,'fixture.json'),JSON.stringify({test,source}))
  page('one-close.tsx','one-close-recovered.html','One call to close() · Canary Lab','one-close.css')
}
page('catalog.jsx','design-questions.html','Design questions and visual choices · Canary Lab','catalog.css',{
  '@shared/test-view/slim-flow':path.join(__dirname,'loop-layout.mjs'),
})
