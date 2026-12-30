import {lstatSync,realpathSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {activeChecks,createPackage,decode,parseJSON,record,requireThat,shape} from '../src/compose/index.ts'
import type {Workflow} from '../src/compose/index.ts'
import {bytes,matchesCode,sha256} from './io.ts'

/** Local consistency only. A record cannot identify a person or prove a test was performed. */
export function evidence(w:Workflow,file:string) {
  const manifest=parseJSON(decode(bytes(file)))
  shape(manifest,'schema revision workflowId policyVersion packageSHA256 gate checks','evidence')
  requireThat(manifest.schema==='unravel-evidence/1' && manifest.workflowId===w.id &&
    manifest.revision===w.revision && manifest.policyVersion===w.policyVersion,'Evidence belongs to a different revision')
  requireThat(manifest.packageSHA256===sha256(createPackage(w,'full')),'Evidence belongs to a different full package')
  const stage=w.approvalPolicy.findIndex(g=>g.id===manifest.gate)
  requireThat(stage!==-1,'Unknown review gate')
  const checks=manifest.checks
  record(checks,'checks')
  const relevant=activeChecks(w).filter(c=>w.graph.nodes.find(n=>n.id===c.target)?.stage===stage)
  const expected=relevant.filter(c=>c.level==='required').map(c=>({id:c.id,after:c.after}))
  if(stage===0) expected.push({id:'requirements-record',after:[]})
  if(stage!==0 && !expected.length) expected.push({id:stage===1?'design-record':'delivery-record',after:[]})
  const missing:string[]=[], failed:string[]=[], blocked:string[]=[], passed:string[]=[]
  const dir=realpathSync(dirname(file))
  const seen=new Set<string>()
  const contents=new Set<string>()
  for(const id of Object.keys(checks))
    requireThat(expected.some(c=>c.id===id),'Unexpected check: '+id)
  for (const {id,after} of expected) {
    if(after.some(parent=>!passed.includes(parent))) {blocked.push(id); continue}
    const c=checks[id]
    if(c===undefined) {missing.push(id);continue}
    shape(c,'status revision file sha256','check')
    requireThat(c.status==='pass'||c.status==='fail'||c.status==='blocked','Unknown evidence status')
    requireThat(c.revision===w.revision && typeof c.sha256==='string' && /^[a-f0-9]{64}$/.test(c.sha256),'Wrong record revision or digest')
    requireThat(typeof c.file==='string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,126}$/.test(c.file) && !c.file.endsWith('.') &&
      !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(c.file),'Unsafe evidence path')
    requireThat(!seen.has(c.file.toLowerCase()),'Evidence cannot be counted twice')
    seen.add(c.file.toLowerCase())
    const p=join(dir,c.file)
    try {
      const st=lstatSync(p)
      requireThat(st.isFile() && !st.isSymbolicLink() && st.nlink===1 && dirname(realpathSync(p))===dir,'Invalid evidence file')
      const data=bytes(p,16*1024*1024)
      if(!data.length || sha256(data)!==c.sha256){failed.push(id);continue}
      requireThat(!contents.has(c.sha256),'Duplicate evidence bytes under another name')
      contents.add(c.sha256)
      if(c.status==='pass') passed.push(id)
      else if(c.status==='blocked') blocked.push(id)
      else failed.push(id)
    } catch(e) {
      if(matchesCode(e,'ENOENT')) missing.push(id)
      else throw e
    }
  }
  return {status:failed.length?'FAIL':missing.length?'UNKNOWN':blocked.length?'BLOCKED':'PASS',
    gate:manifest.gate,revision:w.revision,passed,failed,blocked,missing,
    advisory:relevant.filter(c=>c.level==='advisory').map(c=>c.id),
    scope:'record consistency only',authorized:false}
}
