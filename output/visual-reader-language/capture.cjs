const fs=require('node:fs'),path=require('node:path'),root=process.env.READER_ROOT || process.cwd()
const load=p=>require(path.join(root,p))
const { extractTestsFromSource }=load('apps/web-server/src/shared/ast-extractor.ts')
const { reviewStories }=load('apps/web-server/src/shared/readable-tests/translator.ts')
const { localSourceHelper }=load('apps/web-server/src/shared/readable-tests/suite-helpers.ts')
const { flowSections }=load('shared/test-view/flow-layout.ts')
const { diagramLayout }=load('shared/test-view/slim-flow.ts')
const { readerModel,readerSections }=load('apps/web/src/shared/ui/test-reader-model.ts')
const cases=require('./cases.json'), raw={}
function capture(c) {
 const file=c.file?'scope.js':'language.spec.ts'
 const source=c.file?c.code:"test('example', async () => {\n"+c.code+"\n})"
 const t=c.file?{name:'scope',bodySource:source,line:1,bodyLine:1,readable:reviewStories(file,source,undefined,{side:'after',resolveHelper:localSourceHelper}).fileFlow}:extractTestsFromSource(file,source,undefined,localSourceHelper,{kind:'working-tree'}).tests[0]
 raw[c.id]={file,test:t}
 const sections=readerSections(flowSections(t.readable.nodes,t.readable.graph),t.readable)
 return sections.map(section=>{
  const m=readerModel(t,file,section,sections)
  const chart=small=>{const g=diagramLayout(m.section.nodes,m.section.topology,small);return {width:g.width,height:g.height,boxes:g.nodes.map(({id,label,shape,x,y,width,height})=>({id,label,shape,x,y,width,height})),edges:g.edges.map(({from,to,label,points,x,y})=>({from,to,label,points,x,y})),rail:g.rail}}
  return {id:section.id,title:section.label,slim:chart(true),expanded:chart(false)}
 })
}
fs.writeFileSync(path.join(__dirname,process.argv[2]+'.json'),JSON.stringify(Object.fromEntries(cases.map(c=>[c.id,capture(c)]))))

fs.writeFileSync(path.join(__dirname,process.argv[2]+'-source.json'), JSON.stringify(raw))
