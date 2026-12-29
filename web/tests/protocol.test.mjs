import test from 'node:test'
import assert from 'node:assert/strict'
import legacy from '../src/compose/templates/two-gates.json' with {type:'json'}
import composite from '../src/compose/templates/composite.json' with {type:'json'}
import {createWorkflow, importWorkflow, serialize, validate, revise, tally, setScope} from '../src/compose/index.ts'

const copy = structuredClone
const gateIds = ['requirements','design','delivery']
const source = x => importWorkflow(JSON.stringify(x))
const fresh = () => createWorkflow('ui-design')
const reject = (change, reason) => {
  const draft = fresh()
  change(draft)
  assert.throws(()=>validate(draft), reason)
}

test('two-gates-A adds a pending requirement gate without renumbering design into requirements',()=>{
  const before = JSON.stringify(legacy)
  const {workflow:w, report, original} = importWorkflow(before)
  assert.equal(original,before)
  assert.equal(w.schema,'unravel-workflow/1')
  assert.deepEqual(report.mapping,{g1:'design',g2:'delivery'})
  assert.deepEqual(report.added,['requirements'])
  assert.deepEqual(w.approvalPolicy.map(g=>g.id),gateIds)
  assert(w.approvalPolicy.every(g=>g.owner && g.status==='pending'))
  for (const [a,b] of [['node-questions','requirements'],['node-brief','requirements'],['requirements','node-wireframe'],['node-prototype','design'],['design','node-build'],['delivery','node-release']])
    assert(w.graph.edges.some(e=>e[0]===a && e[1]===b))
  assert.equal(w.modules.length,8)
  assert.equal(w.annotations[0].text,legacy.annotations[0].text)
  assert.deepEqual(importWorkflow(serialize(w)).workflow,w)
  assert.equal(JSON.stringify(legacy),before)
})

test('English composite maps all three gates, preserves boards and shares one budget',()=>{
  const {workflow:w,report} = source(composite)
  assert.deepEqual(report.mapping,{g1:'requirements',g2:'design',g3:'delivery'})
  assert.deepEqual(report.added,[])
  assert.equal(w.graph.nodes.length,44)
  assert.equal(w.graph.edges.length,50)
  assert.equal(w.subflows.length,3)
  assert.equal(w.modules.length,8)
  assert.equal(w.rules.length,9)
  assert.equal(w.layout.requirements.x,composite.nodes.g1.x)
  assert.deepEqual(w.budget,{rounds:8,stale:2,repeat:2,pivots:2,time:0,tokens:0})
  assert.deepEqual(importWorkflow(serialize(w)).workflow,w)
  assert.equal(serialize(w),serialize({...w,title:w.title}))
})

test('version and identity are mandatory, no incoming authority or lossy fallback',()=>{
  const unknown = {...composite,schema:'ui-design-composite/2'}
  assert.throws(()=>source(unknown),/schema|format/i)
  assert.throws(()=>source({g1:'design',g2:'delivery'}),/schema|format/i)
  assert.throws(()=>source({...legacy,schema:composite.schema}),/ambiguous|unexpected/i)
  const swapped = copy(legacy)
  swapped.gates.reverse()
  assert.throws(()=>source(swapped),/gate/i)
  const missing = copy(composite)
  delete missing.nodes.g2
  assert.throws(()=>source(missing),/gate|nodes/i)
  assert.throws(()=>source({...legacy,format:2}),/schema|format/i)
  assert.throws(()=>source({...legacy,approvalTransferred:true}),/approval/i)
  assert.throws(()=>source({...composite,approvals:['g1']}),/approval/i)
  assert.throws(()=>source({...composite,extraScript:'do not run'}),/unexpected/i)
  assert.throws(()=>importWorkflow('{"schema":"a","sch\\u0065ma":"b"}'),/duplicate/i)
  assert.throws(()=>importWorkflow('{"__proto__":{}}'),/unsafe|key/i)
})

test('three distinct shortcuts, a lost dependency, orphan, cycle and bad references fail closed',()=>{
  for (const [a,b] of [['deps','ideas'],['ideas','build'],['build','handoff']])
    reject(w=>w.graph.edges.push([a,b]),/bypass|stage|gate/i)
  reject(w=>w.graph.edges.splice(0,1),/dependency|orphan|connected/i)
  reject(w=>w.graph.edges.push(['a','guard']),/cycle/i)
  reject(w=>w.graph.edges.push(['ghost','spec']),/unknown|reference/i)
  reject(w=>w.graph.nodes.push({...w.graph.nodes[0],id:'alone'}),/node ID/i)
  reject(w=>{
    w.graph.nodes.push({...w.graph.nodes[0],id:'step-alone'})
    w.layout['step-alone']={x:120,y:210}
  },/orphan|disconnected/i)
  reject(w=>w.approvalPolicy[0].status='approved',/approval|policy/i)
  reject(w=>w.approved=true,/unexpected|approval/i)
  reject(w=>w.budget.rounds=9,/budget|rounds/i)
  reject(w=>w.subflows[0].budget=w.budget,/subflow|unexpected/i)
  reject(w=>w.modules.pop(),/module/i)
  reject(w=>w.rules.find(r=>r.id==='narrow').level='omit',/required|locked/i)
  reject(w=>w.rules.find(r=>r.id==='names').level='advisory',/required|locked/i)
})

test('scope is calculated independently from user omission, counts exclude the base modules',()=>{
  for (const [scope,choice,counts] of [
    ['full',false,[2,5,2,0]],['project',false,[2,3,2,2]],['search',true,[3,4,1,1]]
  ]) {
    const w=fresh()
    setScope(w,scope,choice?{pending:'required'}:{})
    assert.deepEqual(tally(w),counts)
    assert.deepEqual(tally(importWorkflow(serialize(w)).workflow),counts)
    assert.equal(w.modules.length,8)
  }
})

test('import rejects composite values that coerce to valid scope and rule names',()=>{
  for (const scope of [['full'], ['search'], {toString:'project'}]) {
    const w = fresh()
    w.conditions.scope = scope
    assert.throws(()=>source(w),/Unknown scope/)
  }
  for (const level of [['advisory'], ['required'], ['omit'], {toString:'required'}]) {
    const w = fresh()
    w.rules[0].level = level
    assert.throws(()=>source(w),/Invalid rule/)
  }
  assert.deepEqual(tally(source(fresh()).workflow),[2,5,2,0])
})

test('legacy references must exist in the source before semantic gate mapping',()=>{
  for (const alias of gateIds) {
    const bad = copy(legacy)
    bad.annotations[0].targetId = alias
    assert.throws(()=>source(bad),/legacy note target/i)
  }
  const changed = copy(legacy)
  changed.edges.find(e=>e.from==='node-brief' && e.to==='node-wireframe').to='requirements'
  assert.throws(()=>source(changed),/legacy edge target/i)
  const valid = copy(legacy)
  valid.annotations[0].locked = true
  assert.equal(source(valid).workflow.annotations[0].locked,true)
})

test('a locked annotation is immutable and a stale write cannot advance a revision',()=>{
  const original=fresh()
  const a=copy(original)
  a.annotations.push({id:'lock-one',target:'spec',text:'Preserve the comparison.',locked:true})
  const locked=revise(original,a,original.revision)
  for(const change of [n=>n.locked=false,n=>n.text='replace',n=>n.target='proto',(_,w)=>w.annotations.pop()]){
    const b=copy(locked)
    change(b.annotations.at(-1),b)
    assert.throws(()=>revise(locked,b,locked.revision),/locked/i)
  }
  assert.throws(()=>revise(locked,copy(locked),original.revision),/stale|conflict/i)
  const b=revise(locked,{...locked,title:'Browser to CLI'},locked.revision)
  assert.equal(b.revision,locked.revision+1)
  assert.deepEqual(b.annotations,locked.annotations)
  assert.notEqual(original.title,b.title)
})
