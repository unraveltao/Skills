import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorkflow, setScope, revise, importWorkflow, serialize, checkEdges, checkBudget, createPackage, readPackage, verifyPackage, filesFor, addStep, edit, removeStep, decide, startRun} from '../src/compose/index.ts'

function example() {
  const w = createWorkflow()
  const draft = structuredClone(w)
  addStep(draft,{name:'Review keyboard order',id:'step-review',board:0,stage:1,x:742,y:101})
  edit(draft,{op:'connect',from:'ideas',to:'step-review'})
  edit(draft,{op:'connect',from:'step-review',to:'design'})
  edit(draft,{op:'note',id:'note-proof',target:'step-review',text:'Keep focus visible. 保留焦点。',locked:true})
  edit(draft,{op:'resource',id:'ref-source',target:'step-review',locator:'refs/keyboard.png',version:'1',license:'CC0-1.0',locked:true})
  setScope(draft,'search',{pending:'required'})
  return revise(w,draft,0)
}

test('the added step round trips with two edges, a locked note, scope and resource',()=>{
  const a=example()
  const b=importWorkflow(serialize(a)).workflow
  assert.deepEqual(b,a)
  assert.equal(b.graph.nodes.length,45)
  assert.equal(b.graph.edges.length,52)
  assert.equal(b.layout['step-review'].y,101)
  assert.throws(()=>edit(b,{op:'note',id:'note-proof',text:'changed',target:'step-review',locked:true}),/locked/i)
  assert.throws(()=>removeStep(b,'step-review'),/locked/i)
  assert.throws(()=>edit(b,{op:'resource',id:'ref-source',locator:'x',version:'1',target:'step-review',license:'CC0-1.0',locked:true}),/locked/i)
  assert.deepEqual(b,a)
})

test('blank workflow can connect, disconnect, group, encapsulate, expand and remove steps',()=>{
  const blank=createWorkflow('blank')
  assert.throws(()=>createPackage(blank,'light'),/task|empty/i)
  const x=structuredClone(blank)
  for(const [id,xPos] of [['step-a',600],['step-b',800]]) addStep(x,{id,name:id,board:0,stage:1,x:xPos,y:245})
  for(const [from,to] of [['requirements','step-a'],['step-a','step-b'],['step-b','design']]) edit(x,{op:'connect',from,to})
  edit(x,{op:'disconnect',from:'requirements',to:'design'})
  edit(x,{op:'group',id:'grp-checks',name:'Compare',members:['step-a','step-b'],kind:'group'})
  edit(x,{op:'group',id:'grp-checks',name:'Compare',members:['step-a','step-b'],kind:'subflow'})
  const saved=revise(blank,x,0)
  assert.equal(saved.groups[0].kind,'subflow')
  assert.deepEqual(readPackage(createPackage(saved,'full')).workflow,saved)
  edit(x,{op:'ungroup',id:'grp-checks'})
  edit(x,{op:'connect',from:'step-a',to:'design'})
  removeStep(x,'step-b')
  assert.equal(revise(blank,x,0).graph.nodes.length,4)
  assert.throws(()=>edit(x,{op:'connect',from:'step-a',to:'delivery'}),/bypass/i)
  assert.throws(()=>edit(x,{op:'approve',id:'design'}),/unsupported/i)
  assert.throws(()=>edit(x,{op:'title',value:'new',approval:true}),/unexpected/i)
})

test('deterministic full and standalone light ZIPs, no implicit evidence or executable helpers',()=>{
  const w=example()
  for(const mode of ['full','light']){
    const zip=createPackage(w,mode)
    const files=filesFor(w,mode)
    const again=createPackage(importWorkflow(serialize(w)).workflow,mode)
    assert.deepEqual(zip,again)
    assert.equal(verifyPackage(zip,w,mode).length,Object.keys(files).length)
    const entry=files['ui-design-composite/SKILL.md']
    assert.match(entry,/^---\nname: ui-design-composite\n/)
    for (const keyword of ['requirements','design','delivery','trusted','pending']) assert.match(entry,new RegExp(keyword,'i'))
    assert.match(Object.values(files).join('\n'),/保留焦点/)
    assert.ok(Object.keys(files).every(p=>!p.endsWith('.py')&&!p.endsWith('.js')))
    assert.equal('ui-design-composite/workflow.json' in files,mode==='full')
    if(mode==='full') assert.deepEqual(readPackage(zip).workflow,w)
    else {
      assert.throws(()=>readPackage(zip),/light|editable/i)
      assert.match(entry,/Review keyboard order/)
      assert.match(entry,/Narrow layout/)
    }
    const altered=zip.slice()
    altered[64]^=1
    assert.throws(()=>verifyPackage(altered,w,mode),/mismatch/i)
    assert.throws(()=>readPackage(altered))
    assert.throws(()=>verifyPackage(zip,{...w,revision:w.revision+1},mode),/mismatch/i)
    assert.throws(()=>verifyPackage(new Uint8Array([...zip,0]),w,mode),/mismatch/i)
  }
})

test('standalone instructions keep the source identity and expected step output',()=>{
  const draft=example()
  const step=draft.graph.nodes.find(n=>n.id==='step-review')
  step.out='List the actual tab stops and the final focus position.'
  const light=createPackage(draft,'light')
  assert.throws(()=>verifyPackage(light,{...draft,id:'unrelated-copy'},'light'),/mismatch/i)
  const entry=filesFor(draft,'light')['ui-design-composite/SKILL.md']
  assert.ok(entry.includes(draft.id))
  assert.ok(entry.includes(step.out))
  const changed=structuredClone(draft)
  changed.graph.nodes.find(n=>n.id==='step-review').out='Describe the dialog instead.'
  assert.throws(()=>verifyPackage(light,changed,'light'),/mismatch/i)
  assert.equal(verifyPackage(light,draft,'light').length,2)
})

test('untrusted inputs cannot create filesystem paths, approvals or queue tool use',()=>{
  const w=example()
  for(const locator of ['../x','../../outside','C:\\file','/root','data:text/html,hello','a/%2e%2e/x','https://user@example.org/abc']){
    assert.throws(()=>edit(w,{op:'resource',target:'ask',id:'ref-unsafe',locator,version:'1',license:'unknown',locked:false}),/path|URL/i)
  }
  assert.throws(()=>checkBudget({...w.budget,pivots:3}),/budget/)
  const forged=structuredClone(w)
  forged.graph.edges.push(['deps','design'])
  assert.throws(()=>checkEdges(forged.graph),/bypass/i)
  assert.throws(()=>createPackage(forged,'full'),/bypass/i)
  assert.throws(()=>edit(w,{op:'dependency',id:'install',target:'ask',source:'example',version:'1',license:'unknown',permissions:'write',alternative:'offline',state:'approved'}),/permission|proposal/i)
  assert.equal(w.dependencies.length,0)
})

test('one simulation budget, rollback precedes progress, unknown is never approval',()=>{
  const w=example()
  const before=serialize(w)
  const run=startRun(w.budget)
  const actions=['better','regress','same','same','missing','blocked'].map(x=>decide(run,x).action)
  assert.deepEqual(actions,['Iterate','Roll back','Iterate','Switch strategy','Get evidence','Pause'])
  assert.equal(run.pivots,1)
  assert.equal(run.round,6)
  assert.equal(serialize(w),before)
  assert.equal(decide(startRun(w.budget),'ok').action,'Request review')
  const budget=startRun({...w.budget,rounds:2})
  decide(budget,'better')
  assert.equal(decide(budget,'better').action,'Pause')
  assert.throws(()=>decide(budget,'ok'),/ended|paused/i)
})

test('reconnecting a blank approval path preserves the original edge sequence',()=>{
  const w=createWorkflow('blank')
  const before=serialize(w)
  const route=[['requirements','design'],['design','delivery']]
  for(const [from,to] of route){
    edit(w,{op:'disconnect',from,to})
    edit(w,{op:'connect',from,to})
    assert.equal(serialize(w),before)
  }
})
