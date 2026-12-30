import {canonical,digestBytes,digestText,identifier,requireThat} from './data.ts'
import {planStage} from './run.ts'
import {activeChecks,mode} from './rules.ts'
import type {Check,Workflow} from './types.ts'
import {validate} from './validate.ts'

export const maxResourceBytes=8*1024*1024

function documentFor({id,title,source,version,body}:Check) {
  // Scope, level and routing stay in the workflow. One document can serve multiple scopes.
  return canonical({schema:'unravel-check/1',id,title,source,version,body})
}

export function moduleDocuments(w:Workflow) {
  validate(w)
  return new Map([...w.modules,...w.rules].map(check=>[check.id,documentFor(check)]))
}

type ReadModule = (id:string)=>string|undefined

/** Only the selected check bodies cross the stage boundary. Global controls remain visible. */
export async function stageContext(input:Workflow,stage:number,readModule?:ReadModule) {
  const w=structuredClone(input)
  const plan=planStage(w,stage)
  const targets=new Set(plan.nodes.map(n=>n.id))
  const decisions=[...w.modules,...w.rules].map(r=>{
    const applicability=mode(w.conditions.scope,r)
    return {id:r.id,target:r.target,condition:r.condition,applicability,
      read:targets.has(r.target)&&applicability!=='omit'&&applicability!=='na'}
  })
  const reads:{id:string,sha256:string,origin:'file'|'embedded'}[]=[]
  const checks:Check[]=[]
  for(const check of plan.checks){
    identifier(check.id)
    const expected=documentFor(check)
    const actual=readModule?readModule(check.id):expected
    requireThat(actual!==undefined,'Missing module '+check.id,'MISSING_MODULE')
    requireThat(actual===expected,'Module does not match the pinned content for '+check.id,'MODULE_MISMATCH')
    // Equality to canonical pinned bytes makes this parse safe. Record only completed reads.
    const {body}=JSON.parse(actual) as Pick<Check,'body'>
    checks.push({...check,body})
    reads.push({id:check.id,sha256:await digestText(actual),origin:readModule?'file':'embedded'})
  }
  return {...plan,schema:'unravel-stage/1',mode:'stage-context',workflowId:w.id,workflowSHA256:await digestText(canonical(w)),
    policyVersion:w.policyVersion,conditions:w.conditions,checks,reads,decisions,
    required:activeChecks(w).filter(r=>r.level==='required').map(r=>r.id),
    pending:plan.dependencies.filter(d=>d.state==='proposed').map(d=>d.id),
    annotations:w.annotations.filter(n=>targets.has(n.target)&&!n.locked),
    resources:w.resources.filter(r=>targets.has(r.target)&&!r.locked),
    approvals:[],authorized:false}
}

/** The caller selects bytes. A stored locator is a label, never an instruction to fetch a file. */
export async function verifyResource(w:Workflow,id:string,data:Uint8Array) {
  validate(w)
  const resource=w.resources.find(r=>r.id===id)
  requireThat(resource,'Unknown resource')
  requireThat(/^sha256:[a-f0-9]{64}$/.test(resource.version),'This resource has no pinned file digest')
  requireThat(data.length>0&&data.length<=maxResourceBytes,'Choose a nonempty file up to 8 MiB')
  const sha256=await digestBytes(data)
  requireThat(resource.version==='sha256:'+sha256,'File does not match the pinned reference','RESOURCE_MISMATCH')
  return {resource:id,sha256,workflowId:w.id,revision:w.revision,locked:resource.locked,authorized:false}
}
