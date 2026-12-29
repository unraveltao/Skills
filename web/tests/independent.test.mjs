import {spawnSync} from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createWorkflow,createPackage,serialize} from '../src/compose/index.ts'

test('independent Python gate traversal, scope and ZIP checks reject each distinct shortcut',()=>{
  const root=fs.mkdtempSync(join(tmpdir(),'uskill-independent-'))
  const verifier=fileURLToPath(new URL('../../tools/verify_workflow.py',import.meta.url))
  function run(doc,expected,...args){
    fs.writeFileSync(join(root,'w.json'),JSON.stringify(doc))
    const p=spawnSync(process.platform==='win32'?'python':'python3',['-B',verifier,'w.json',...args],{cwd:root,encoding:'utf8'})
    assert.equal(p.status,expected,p.stdout+p.stderr)
    const result=JSON.parse(p.stdout)
    assert.equal(result.authorized,false)
    return result
  }
  const w=createWorkflow()
  for(const mode of ['full','light']) fs.writeFileSync(join(root,mode+'.zip'),createPackage(w,mode))
  const result=run(w,0,'--full','full.zip','--light','light.zip')
  assert.deepEqual(result.counts,{required:2,advisory:5,omit:2,na:0})
  for(const [a,b] of [['deps','ideas'],['spec','build'],['build','handoff']]){
    const mutation=JSON.parse(serialize(w))
    mutation.graph.edges.push([a,b])
    assert.match(run(mutation,1).reason,/bypass/)
    run(w,0)
  }
})
