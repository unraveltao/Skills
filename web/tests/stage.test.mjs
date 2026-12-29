import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createWorkflow,applyChanges,activeChecks,setScope,serialize} from '../src/compose/index.ts'
import {stageContext,moduleDocuments,verifyResource} from '../src/compose/stage.ts'
import {planStage} from '../src/compose/run.ts'

const hash=data=>createHash('sha256').update(data).digest('hex')

test('load only matching content once, retaining global controls across stages and scopes',async()=>{
  const w=createWorkflow()
  w.annotations[0].locked=true
  const files=moduleDocuments(w)
  assert.equal(files.size,17)
  for(const [scope,changes,total] of [['full',{},15],['project',{},13],['search',{pending:'required'},15]]){
    const input=structuredClone(w)
    setScope(input,scope,changes)
    const expected=activeChecks(input).map(c=>c.id).sort()
    assert.equal(expected.length,total)
    const seen=[]
    for(let stage=0;stage<4;stage++){
      const access=[]
      const result=await stageContext(input,stage,id=>{
        assert(stage===1||stage===2,'stages 0 and 3 have no check text')
        assert(!seen.includes(id),'duplicate check')
        access.push(id)
        return files.get(id)
      })
      assert.equal(planStage(input,stage).mode,'configuration')
      assert.equal(result.mode,'stage-context')
      assert.deepEqual(access,result.reads.map(r=>r.id))
      assert.deepEqual(access,result.checks.map(r=>r.id))
      assert.deepEqual(result.required,activeChecks(input).filter(c=>c.level==='required').map(r=>r.id))
      assert.deepEqual(result.locks,[input.annotations[0]])
      assert.deepEqual(result.approvalPolicy,input.approvalPolicy)
      assert.deepEqual(result.budget,input.budget)
      assert.equal(result.workflowSHA256,hash(serialize(input)))
      assert.equal(result.authorized,false)
      assert.deepEqual(result.modelCalls,[])
      assert.deepEqual(result.toolCalls,[])
      assert.equal(result.decisions.length,17)
      assert.deepEqual(result.decisions.filter(r=>r.read).map(r=>r.id),access)
      for(const r of result.reads)assert.equal(r.sha256,hash(files.get(r.id)))
      if(stage===1){
        assert.equal(result.decisions.find(r=>r.id==='pending').applicability,scope==='search'?'required':'omit')
        assert.equal(result.decisions.find(r=>r.id==='motion').applicability,scope==='full'?'advisory':'na')
      }
      seen.push(...access)
    }
    assert.deepEqual(seen.sort(),expected)
  }
})

test('a missing or altered selected module fails closed while unrelated stages continue',async()=>{
  const w=createWorkflow()
  const files=moduleDocuments(w)
  const source=id=>id==='m5'?'changed':files.get(id)
  assert.equal((await stageContext(w,1,source)).reads.length,11)
  await assert.rejects(stageContext(w,2,source),/m5/)
  await assert.rejects(stageContext(w,1,()=>undefined),/m1/)
  await assert.rejects(stageContext(w,4),/stage/)
  const clean=await stageContext(w,2,id=>files.get(id))
  assert.deepEqual(clean.checks.map(c=>c.id),['m5','m6','m7','m9'])
  assert.deepEqual(clean.checks,(await stageContext(w,2)).checks)
})

test('proposals stay inert and selected files are matched by digest without path resolution',async()=>{
  const w=createWorkflow()
  const change={op:'dependency',id:'design-review',target:'spec',source:'tools/guide',version:'v1',license:'MIT',
    permissions:'Read design notes',alternative:'Use the local checklist',state:'proposed'}
  const image=new Uint8Array([1,2,3,4])
  const ref={op:'resource',id:'example',target:'spec',locator:'reference.png',license:'Mock data',version:'sha256:'+hash(image),locked:true}
  const next=applyChanges(w,[change,ref],0)
  const stage=await stageContext(next,1)
  assert.deepEqual(stage.pending,['design-review'])
  assert.deepEqual((await stageContext(next,2)).pending,[])
  assert(stage.locks.some(l=>l.id==='example'))
  assert.equal(stage.dependencies[0].alternative,change.alternative)
  assert.throws(()=>applyChanges(next,[{...change,state:'approved'}],1))
  assert.throws(()=>applyChanges(next,[{op:'remove-dependency',id:change.id}],1))
  const declined=applyChanges(next,[{...change,state:'declined'}],1)
  assert.deepEqual((await stageContext(declined,1)).pending,[])
  const cleared=applyChanges(declined,[{op:'remove-dependency',id:change.id}],2)
  assert.deepEqual(cleared.dependencies,[])
  assert.equal((await verifyResource(next,ref.id,image)).sha256,hash(image))
  await assert.rejects(verifyResource(next,'other',image),/resource/i)
  await assert.rejects(verifyResource(next,ref.id,image.slice(0,-1)),/match/i)
  assert.throws(()=>applyChanges(next,[{op:'remove-resource',id:ref.id}],1),/Locked/i)
})
