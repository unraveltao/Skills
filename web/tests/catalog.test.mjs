import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readSkills} from '../src/lib/catalog.ts'
import {readRepositories,readTemplates,templates} from '../src/lib/library.ts'
import {createWorkflow,createPackage,readPackage,validate,applyChanges,planStage,filesFor} from '../src/compose/index.ts'

const temp=()=>mkdtempSync(join(tmpdir(),'skills-catalog-'))
const json=(root,file,data)=>writeFileSync(join(root,file),JSON.stringify(data))
const sample={name:'Test',type:'Example',description:'Local fixture only.',sourceUrl:'https://github.com/example/skills'}

test('Skill directory discovery, optional metadata and category validation',()=>{
  const root=temp(),dir=join(root,'sample')
  mkdirSync(dir)
  writeFileSync(join(dir,'SKILL.md'),'---\nname: sample\ndescription: Example\n---\n')
  assert.equal(readSkills(root)[0].name,'sample')
  json(dir,'catalog.json',{name:'New skill',category:'learning',tags:['sample']})
  assert.equal(readSkills(root)[0].category,'learning')
  json(dir,'catalog.json',{category:'unknown'})
  assert.throws(()=>readSkills(root),/Invalid catalog/)
})

test('Repository names can coincide across owners, duplicate source URLs cannot',()=>{
  const root=temp()
  json(root,'first.json',sample)
  json(root,'second.json',{...sample,sourceUrl:'https://github.com/another/skills'})
  assert.equal(readRepositories(root).length,2)
  assert.equal(readRepositories(root)[0].status,'Collected')
  json(root,'second.json',{...sample,sourceUrl:'https://github.com/Example/Skills'})
  assert.throws(()=>readRepositories(root),/Duplicate/)
})

test('External URLs, guide links, verification labels and metadata are checked',()=>{
  for(const [fields,expected] of [
    [{sourceUrl:'https://other.test/github.com/test/x'},/GitHub/],
    [{skillUrl:'https://github.com/other/skills/tree/main'},/Skill URL/],
    [{status:'Tested'},/evidence/],
    [{guidePath:'/docs/does-not-exist/'},/Missing guide/],
    [{incorrectField:1},/Unknown field/]
  ]){
    const root=temp()
    json(root,'sample.json',{...sample,...fields})
    assert.throws(()=>readRepositories(root),expected)
  }
})

test('A new template is discovered and upgraded independently of previous drafts',()=>{
  const root=temp(),dir=join(root,'sample')
  mkdirSync(dir)
  const source=createWorkflow('blank')
  source.title='Original'
  source.revision=7
  json(dir,'template.json',{version:1,description:'Local test'})
  json(dir,'workflow.json',source)
  const v1=readTemplates(root)[0].seed
  assert.equal(v1.revision,0)
  assert.equal(v1.id,'sample-v1')
  json(dir,'template.json',{version:2,description:'Local test'})
  json(dir,'workflow.json',{...source,title:'Replacement'})
  const v2=readTemplates(root)[0].seed
  assert.equal(v2.id,'sample-v2')
  assert.equal(v2.title,'Replacement')
  assert.equal(v1.title,'Original')
  validate(v1)
  json(dir,'template.json',{version:3,description:'Local test',skills:['does-not-exist']})
  assert.throws(()=>readTemplates(root),/Missing skills entry/)
  json(dir,'workflow.json',{...source,approvalPolicy:[]})
  assert.throws(()=>readTemplates(root),/Approval policy/)
})

test('README Review keeps all required owner gates and round-trips as a portable package',()=>{
  const item=templates.find(t=>t.slug==='readme-review')
  assert.ok(item)
  const w=item.seed
  assert.ok(item.skills.some(s=>s.slug==='readme'))
  assert.equal(w.approvalPolicy.filter(g=>g.status==='pending'&&g.owner).length,3)
  assert.equal(w.graph.nodes.filter(n=>n.id.startsWith('step-')).length,6)
  const imported=readPackage(createPackage(w,'full'))
  assert.deepEqual(imported.workflow,w)
  assert.deepEqual(JSON.parse(imported.original),w)
  assert.equal(imported.report,null)
})

test('a change request records the reviewed revision and repeats both review paths without a back edge',()=>{
  const w=templates.find(t=>t.slug==='readme-review').seed
  const request={op:'request-changes',id:'review-1',target:'delivery',text:'Fix the example and check the link.'}
  const next=applyChanges(w,[request],0)
  assert.deepEqual(w.annotations.map(n=>n.id),['note-scope','note-outline'])
  assert.deepEqual(next.annotations.slice(0,-1),w.annotations)
  assert.equal(next.revision,1)
  assert.deepEqual(next.graph,w.graph)
  assert.deepEqual(next.budget,w.budget)
  assert.ok(next.approvalPolicy.every(g=>g.status==='pending'))
  const note=next.annotations.at(-1)
  assert.equal(note.locked,true)
  assert.equal(note.target,'delivery')
  assert.match(note.text,/delivery.*revision 0/)
  assert.ok(note.text.includes(request.text))
  const review=planStage(next,1)
  assert.deepEqual(review.locks,[note,...w.resources.filter(r=>r.locked)])
  assert.ok(review.nodes.some(n=>n.id==='step-sources'))
  assert.ok(review.nodes.some(n=>n.id==='step-journey'))
  assert.equal(review.authorized,false)
  const again=applyChanges(next,[{...request,id:'review-2',target:'design'}],1)
  assert.equal(again.annotations.length,w.annotations.length+2)
  assert.match(again.annotations.at(-1).text,/design.*revision 1/)
  assert.deepEqual(readPackage(createPackage(again,'full')).workflow,again)
  for(const mode of ['full','light']){
    const rendered=filesFor(again,mode)['composed-workflow/'+(mode==='full'?'references/flow.md':'SKILL.md')]
    assert.ok(rendered.includes(note.text.replaceAll('\n','\n> ')))
    assert.match(rendered,/links and examples/)
  }
  assert.throws(()=>applyChanges(next,[{...request,id:'review-3'}],0),{code:'CONFLICT'})
  assert.throws(()=>applyChanges(next,[request],1),{code:'LOCKED'})
  assert.throws(()=>applyChanges(next,[{op:'remove-note',id:note.id}],1),{code:'LOCKED'})
  assert.throws(()=>applyChanges(next,[{op:'connect',from:'delivery',to:'step-plan'}],1),/Cycle/)
})

test('only explicit change requests at a review gate can create a rework record',()=>{
  const w=createWorkflow('blank')
  const request={op:'request-changes',id:'review-1',target:'design',text:'Revise the hierarchy.'}
  for(const invalid of [{target:'step-plan'},{text:' '},{approved:true},{text:'x'.repeat(2000)}]){
    assert.throws(()=>applyChanges(w,[{...request,...invalid}],0))
  }
  const ordinary={op:'note',id:'note-1',target:'design',text:'Keep this layout.',locked:true}
  const next=applyChanges(w,[ordinary],0)
  assert.equal(next.annotations[0].text,ordinary.text)
  assert.throws(()=>applyChanges(next,[{...request,id:ordinary.id}],1),{code:'LOCKED'})
})
