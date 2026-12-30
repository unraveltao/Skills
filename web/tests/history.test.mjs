import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createWorkflow,canonical,serialize,historyOf} from '../src/compose/index.ts'

const hash=s=>createHash('sha256').update(s).digest('hex')
function journal(w,events) {
  const baseSHA256=hash(serialize(w))
  let previous=hash(canonical({schema:'unravel-history/1',issue:'render',baseSHA256}))
  return {schema:'unravel-history/1',issue:'render',baseSHA256,events:events.map((type,i)=>{
    const event={round:i+1,previous,node:['ask','a','test','control'][i%4],type,
      error:type==='same'?'stale-art':null,elapsedMs:(i+1)*1000,tokens:0,
      snapshotSHA256:hash('snapshot-'+i),proofSHA256:type==='missing'?null:hash('record-'+i)}
    previous=hash(canonical(event))
    return event
  })}
}

test('replaying one root journal carries the last compatible checkpoint across child scopes and restarts',async()=>{
  const w=createWorkflow()
  const record=journal(w,['better','regress','same','same','missing','ok'])
  const result=await historyOf(w,record)
  assert.deepEqual(result.steps.map(s=>s.route),['continue','rollback','continue','pivot','unknown','pass'])
  assert.equal(result.steps[1].restoreSHA256,record.events[0].snapshotSHA256)
  assert.equal(result.steps[3].pivots,1)
  assert.equal(result.headSHA256,hash(canonical(record.events.at(-1))))
  assert.equal(result.authorized,false)
  assert.equal(result.ended,true)
  assert.equal(result.round,6)
  for(let n=1;n<6;n++){
    const prefix=await historyOf(w,{...record,events:record.events.slice(0,n)})
    assert.deepEqual(result.steps.slice(0,n),prefix.steps)
    assert.equal(prefix.headSHA256,record.events[n].previous)
  }
  const repeated=await historyOf(w,journal(w,['same','better','same']))
  assert.equal(repeated.steps[2].route,'pivot')
  await assert.rejects(historyOf(w,{...record,issue:'new-issue'}))
  await assert.rejects(historyOf(w,{...record,events:record.events.slice(0,2)},result.headSHA256))
})

test('bounded history rejects a reset, unsupported authority, broken chain and reused proof',async()=>{
  const w=createWorkflow()
  for (const action of [
    r=>r.baseSHA256='0'.repeat(64),r=>r.events[1].round=1,r=>r.events[1].previous=r.baseSHA256,
    r=>r.events[1].elapsedMs=2,r=>r.events[1].node='no-such-node',
    r=>r.events[1].proofSHA256=r.events[0].proofSHA256,r=>r.events[1].proofSHA256=null,
    r=>r.events[1].authorized=true,r=>r.events[1].type='approved',r=>r.events[1].tokens=1]){
    const data=journal(w,['better','ok'])
    action(data)
    await assert.rejects(historyOf(w,data))
  }
  await assert.rejects(historyOf(w,journal(w,['ok','better'])))
  await assert.rejects(historyOf(w,journal(w,['better','better','better','better','better','better','better','better','ok'])))
  const cap=await historyOf(w,journal(w,Array(8).fill('better')))
  assert.equal(cap.steps.at(-1).route,'stop')
  assert.equal(cap.remaining,0)
  const changes=await historyOf(w,journal(w,Array(6).fill('stale')))
  assert.deepEqual(changes.steps.map(s=>s.route),['continue','pivot','continue','pivot','continue','stop'])
  assert.equal(changes.pivots,2)
  w.budget.time=1
  w.budget.tokens=10
  for(const patch of [{tokens:10},{elapsedMs:60000}]){
    const doc=journal(w,['better'])
    Object.assign(doc.events[0],patch)
    const limited=await historyOf(w,doc)
    assert.equal(limited.steps[0].route,'stop')
    assert.equal(limited.steps[0].restoreSHA256,doc.baseSHA256)
  }
})
