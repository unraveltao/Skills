import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { tmpdir } from 'node:os'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {spawn,spawnSync} from 'node:child_process'
import {canonical,createWorkflow,serialize,activeChecks} from '../src/compose/index.ts'

const entry=fileURLToPath(new URL('../cli/uskill.ts',import.meta.url))
const cwd=fs.mkdtempSync(path.join(tmpdir(),'uskill 验收 '))
const read=file=>fs.readFileSync(path.join(cwd,file))
const write=(file,data)=>fs.writeFileSync(path.join(cwd,file),typeof data==='string'?data:JSON.stringify(data))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function run(expected,...args){
  const p=spawnSync(process.execPath,[entry,...args],{cwd,encoding:'utf8',timeout:15000})
  assert.equal(p.status,expected,[args,p.stdout,p.stderr].join('\n'))
  const json=JSON.parse(p.stdout)
  assert.equal(json.status,['PASS','FAIL','ERROR','UNKNOWN','BLOCKED'][expected])
  return json
}
function applyAsync(...args){
  return new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,[entry,'apply',...args],{cwd,timeout:12000})
    let text=''
    p.stdout.on('data',x=>text+=x)
    p.on('error',reject)
    p.on('close',code=>{try {resolve({code,...JSON.parse(text)})} catch(e) {reject(e)}})
  })
}

test('read, machine diagnostics, refusal to edit a lock, in-place compare-and-swap, restore',async()=>{
  const a=createWorkflow()
  a.annotations[0].locked=true
  write('A 中文.json',serialize(a))
  run(0,'read','A 中文.json','--out','B copy.json')
  assert.equal(run(0,'validate','B copy.json').revision,0)
  write('bad.json',[{op:'note',...a.annotations[0],text:'Unwanted change'}])
  assert.equal(run(1,'apply','B copy.json','--base','0','--patch','bad.json').code,'LOCKED')
  assert.deepEqual(read('B copy.json'),read('A 中文.json'))
  write('c.json',[{op:'title',value:'First writer'}])
  write('d.json',[{op:'title',value:'Second writer'}])
  const saves=await Promise.all(['c.json','d.json'].map(f=>applyAsync('B copy.json','--base','0','--patch',f)))
  assert.deepEqual(saves.map(s=>s.code).sort(),[0,'CONFLICT'])
  const b=run(0,'read','B copy.json').workflow
  assert.equal(b.revision,1)
  assert.ok(['First writer','Second writer'].includes(b.title))
  assert.deepEqual(b.annotations,a.annotations)
  assert.deepEqual(b.graph,a.graph)
  assert.equal(run(1,'apply','B copy.json','--base','0','--patch','d.json').code,'CONFLICT')
  assert.equal(run(0,'restore','B copy.json','--base','1','--from','A 中文.json').revision,2)
  assert.equal(run(0,'read','B copy.json').workflow.title,a.title)
  run(2,'read','absent.json')
  write('broken.json','{')
  run(1,'validate','broken.json')
  run(2,'unknown')
})

test('full and light packages verify against their specific revision, discovery alone is no approval',()=>{
  run(0,'new','--template','ui-design','--out','sample.json')
  for (const mode of ['full','light']) {
    const archive=mode+'.zip'
    const r=run(0,'export','sample.json','--mode',mode,'--out',archive)
    assert.equal(r.sha256,hash(read(archive)))
    assert.equal(run(0,'verify',archive,'--workflow','sample.json','--mode',mode).authorized,false)
    const changed=read(archive)
    changed[82]^=1
    fs.writeFileSync(path.join(cwd,'damaged.zip'),changed)
    run(1,'verify','damaged.zip','--workflow','sample.json','--mode',mode)
    if(mode==='full'){
      run(0,'verify',archive)
      assert.deepEqual(run(0,'read',archive).workflow,JSON.parse(read('sample.json')))
    }
  }
})

test('missing, fabricated, outdated and mismatched evidence cannot authorize work',()=>{
  const w=createWorkflow()
  write('e.json',w)
  const exported=run(0,'export','e.json','--out','e.zip')
  const manifest={schema:'unravel-evidence/1',revision:0,workflowId:w.id,policyVersion:w.policyVersion,
    packageSHA256:exported.sha256,gate:'design',checks:{}}
  const check=(want,value)=>{
    write('evidence.json',value)
    const r=run(want,'evidence','e.json','--manifest','evidence.json')
    assert.equal(r.authorized,false)
    return r
  }
  assert(check(3,manifest).missing.includes('names'))
  check(1,{...manifest,revision:5})
  check(1,{...manifest,approvals:['design']})
  check(1,{...manifest,packageSHA256:'0'.repeat(64)})
  const stage=run(0,'plan','e.json','--stage','1')
  assert.deepEqual(stage.toolCalls,[])
  assert.equal(stage.mode,'configuration')
  assert(stage.checks.some(r=>r.id==='narrow'))
  assert(!stage.checks.some(r=>r.id==='m9'))
  const f='synthetic.txt'
  write(f,'SYNTHETIC TEST RECORD')
  for(const check of activeChecks(w).filter(r=>r.level==='required' && w.graph.nodes.find(n=>n.id===r.target).stage===1)){
    const file=check.id+'.txt'
    write(file,'SYNTHETIC TEST RECORD '+check.id)
    manifest.checks[check.id]={file,sha256:hash(read(file)),revision:0,status:'pass'}
  }
  check(0,manifest)
  const reused=structuredClone(manifest)
  write('copy.txt',read(manifest.checks.m1.file).toString())
  reused.checks.m2={...manifest.checks.m1,file:'copy.txt'}
  check(1,reused)
  check(0,manifest)
  const unavailable=structuredClone(manifest)
  unavailable.checks.m1.status='blocked'
  const pending=check(4,unavailable)
  assert(pending.blocked.includes('m1') && pending.blocked.includes('m2'))
  assert(!pending.passed.includes('m1'))
  check(0,manifest)
  manifest.checks.m1.status='fail'
  const failed=check(1,manifest)
  assert(failed.failed.includes('m1'))
  assert(failed.blocked.includes('m2'))
  manifest.checks.m1.status='pass'
  manifest.checks.m1.revision=4
  check(1,manifest)
  manifest.checks.m1.revision=0
  manifest.checks.m1.file='../outside.txt'
  check(1,manifest)
})

test('legacy migration writes the original bytes and a report without updating the input',()=>{
  const old=fs.readFileSync(new URL('../src/compose/templates/two-gates.json',import.meta.url))
  fs.writeFileSync(path.join(cwd,'old.json'),old)
  run(0,'migrate','old.json','--out','migration')
  assert.deepEqual(read('migration/original.json'),old)
  assert.equal(JSON.parse(read('migration/report.json')).mapping.g1,'design')
  assert.equal(run(0,'validate','migration/workflow.json').revision,0)
  assert.deepEqual(read('old.json'),old)
})

test('read-only Skill comparison reopens exactly and rejects invented approval or actions',()=>{
  const text='\ufeff# Audit\r\n\r\nCheck an accessible name.\r\n'
  write('SKILL.md',text)
  const flags=['--source','example/SKILL.md','--license','unknown','--source-version','v1']
  const r=run(0,'review','SKILL.md',...flags,'--out','raw.json')
  assert.equal(r.sourceSHA256,hash(text))
  assert.equal(r.installed,false)
  assert.deepEqual(r.uncovered,['p1','p3'])
  assert(r.warnings.some(w=>w.includes('license')))
  const rule={id:'name',title:'Check the name',body:'Inspect the control.',parts:['p3']}
  const data={schema:'unravel-rule-proposal/1',sourceSHA256:r.sourceSHA256,author:'Fixture',rules:[rule]}
  write('proposal.json',data)
  write('fixes.json',{schema:'unravel-corrections/1',sourceSHA256:r.sourceSHA256,rules:[{...rule,body:'Test from the keyboard.'}]})
  const accepted=run(0,'review','raw.json','--proposal','proposal.json','--corrections','fixes.json','--out','review.json')
  assert.deepEqual(accepted.uncovered,['p1'])
  const result=JSON.parse(read('review.json'))
  assert.deepEqual(result.proposal,data)
  assert.equal(result.corrections[0].body,'Test from the keyboard.')
  assert.equal(result.source.text,text)
  run(0,'review','review.json','--out','again.json')
  assert.deepEqual(read('review.json'),read('again.json'))
  run(2,'review','review.json','--out','review.json')
  write('forged.json',{...result,authorized:true})
  run(1,'review','forged.json','--out','unexpected.json')
  write('action.json',{...data,execute:true})
  run(1,'review','raw.json','--proposal','action.json','--out','unexpected.json')
  assert(!fs.existsSync(path.join(cwd,'unexpected.json')))
  assert.equal(read('SKILL.md').toString(),text)
})

test('real files for just one stage work, absent or mismatched selected inputs stop without output',()=>{
  const w=createWorkflow()
  write('stages.json',w)
  assert.equal(run(0,'modules','stages.json','--out','catalog').files.length,17)
  fs.mkdirSync(path.join(cwd,'partial'))
  const options=['stage','stages.json','--modules','partial','--stage']
  for(const id of ['m5','m6','m7','m9'])fs.copyFileSync(path.join(cwd,'catalog',id+'.json'),path.join(cwd,'partial',id+'.json'))
  const success=run(0,...options,'2','--out','selected.json')
  assert.equal(success.sha256,hash(read('selected.json')))
  assert.equal(success.reads.length,4)
  for(const r of success.reads){
    assert.equal(r.origin,'file')
    assert.equal(r.sha256,hash(read('partial/'+r.id+'.json')))
  }
  assert.equal(run(4,...options,'1','--out','no-context.json').code,'MISSING_MODULE')
  write('partial/m1.json','wrong')
  assert.equal(run(1,...options,'1','--out','no-context.json').code,'MODULE_MISMATCH')
  assert(!fs.existsSync(path.join(cwd,'no-context.json')))
  const result=run(0,'stage','stages.json','--modules','catalog','--stage','1','--out','recovered.json')
  assert.equal(result.reads.length,11)
  assert.deepEqual(result.modelCalls,[])
  assert.deepEqual(result.toolCalls,[])
  assert.deepEqual(run(0,...options,'2','--out','reused.json'),success)
  w.resources.push({id:'art',target:'spec',locator:'never-read.png',version:'sha256:'+hash('fixture'),license:'test',locked:true})
  write('resource.json',w)
  write('file.txt','fixture')
  const verify=['verify-resource','resource.json','--resource','art','--file']
  assert.equal(run(1,...verify,'stages.json').code,'RESOURCE_MISMATCH')
  assert.equal(run(0,...verify,'file.txt').sha256,hash('fixture'))
})

test('journal replay in fresh CLI processes checks root, retained head and owner boundary',()=>{
  const base=serialize(createWorkflow())
  write('root.json',base)
  const seed={schema:'unravel-history/1',issue:'test-recovery',baseSHA256:hash(base)}
  const event={round:1,previous:hash(canonical(seed)),node:'ask',type:'missing',error:null,elapsedMs:1000,
    tokens:0,snapshotSHA256:hash(base),proofSHA256:null}
  const head=hash(canonical(event))
  write('history.json',{...seed,events:[event]})
  const args=['history','root.json','--journal','history.json','--head']
  assert.equal(run(3,...args,head).steps[0].route,'unknown')
  const second={...event,round:2,previous:head,node:'test',type:'blocked',elapsedMs:2000,proofSHA256:hash('observation')}
  write('next.json',{...seed,events:[event,second]})
  const retained=hash(canonical(second))
  assert.equal(run(1,...args,retained).code,'CONFLICT')
  const outcome=run(4,'history','root.json','--journal','next.json','--head',retained)
  assert.equal(outcome.round,2)
  assert.equal(outcome.authorized,false)
  assert.deepEqual(outcome.approvals,[])
  assert.equal(outcome.steps[1].restoreSHA256,hash(base))
})

test('requesting changes invalidates old evidence and keeps an exportable review record',()=>{
  const original='review-source.json', file='rework.json'
  const template=fs.readFileSync(new URL('../../templates/readme-review/workflow.json',import.meta.url),'utf8')
  write(original,template)
  run(0,'read',original,'--out',file)
  const pack=run(0,'export',file,'--out','before.zip')
  const w=JSON.parse(template)
  const manifest={schema:'unravel-evidence/1',revision:0,workflowId:w.id,policyVersion:w.policyVersion,
    packageSHA256:pack.sha256,gate:'delivery',checks:{}}
  write('old.json',manifest)
  run(3,'evidence',file,'--manifest','old.json')
  const record='Synthetic review record for the original revision.'
  write('record.txt',record)
  manifest.checks['delivery-record']={status:'pass',revision:0,file:'record.txt',sha256:hash(record)}
  write('old.json',manifest)
  assert.equal(run(0,'evidence',file,'--manifest','old.json').authorized,false)
  write('request.json',[{op:'request-changes',target:'delivery',id:'fix-links',text:'Replace the broken example.'}])
  assert.equal(run(0,'apply',file,'--base','0','--patch','request.json').revision,1)
  assert.match(run(1,'evidence',file,'--manifest','old.json').message,/different revision/)
  assert.equal(run(1,'restore',file,'--base','1','--from',original).code,'LOCKED')
  const plan=run(0,'plan',file,'--stage','1')
  assert.equal(plan.locks[0].id,'fix-links')
  run(0,'export',file,'--out','after.zip')
  const restored=run(0,'read','after.zip').workflow
  assert.equal(restored.revision,1)
  assert.deepEqual(restored.annotations.slice(0,-1),w.annotations)
  assert.deepEqual(restored.annotations.at(-1),plan.locks[0])
  assert.equal(restored.annotations.at(-1).locked,true)
  assert.deepEqual(restored.approvalPolicy,w.approvalPolicy)
})
