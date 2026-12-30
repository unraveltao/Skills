import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readSkills} from '../src/lib/catalog.ts'
import {readRepositories,readTemplates,templates} from '../src/lib/library.ts'
import {createWorkflow,createPackage,readPackage,validate} from '../src/compose/index.ts'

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
