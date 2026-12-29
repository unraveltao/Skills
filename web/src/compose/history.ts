import {canonical,digestText,identifier,integer,list,requireThat,shape} from './data.ts'
import {cases,decide,startRun,type Outcome} from './run.ts'
import {serialize} from './validate.ts'
import type {Workflow} from './types.ts'

function digest(value:unknown):asserts value is string {
  requireThat(typeof value==='string'&&/^[a-f0-9]{64}$/.test(value),'Expected a SHA-256 digest')
}

function outcome(value:unknown):asserts value is Outcome {
  requireThat(typeof value==='string'&&Object.hasOwn(cases,value),'Unknown recorded outcome')
}

/** Replay the entire issue from the original workflow. Child nodes never start new counters.
 * A retained head detects truncation. Digest consistency alone cannot authenticate an observation. */
export async function historyOf(w:Workflow,input:unknown,expectedHead?:string) {
  shape(input,'schema issue baseSHA256 events','history')
  const {issue,schema,events,baseSHA256}=input
  identifier(issue,'issue ID')
  requireThat(schema==='unravel-history/1','Unsupported history')
  digest(baseSHA256)
  requireThat(baseSHA256===await digestText(serialize(w)),'History has a different workflow or root budget')
  list(events,'events',w.budget.rounds)
  requireThat(events.length>0,'No recorded trials')
  const run=startRun(w.budget)
  const seen=new Set<string>()
  const steps=[]
  let head=await digestText(canonical({schema,issue,baseSHA256}))
  let best=baseSHA256,elapsed=0,tokens=0
  for(const event of events){
    requireThat(!run.ended,'Trial recorded after the stop condition')
    shape(event,'round previous node type error elapsedMs tokens snapshotSHA256 proofSHA256','trial')
    requireThat(event.round===run.round+1&&event.previous===head,'Broken round order or previous digest')
    identifier(event.node,'node ID')
    requireThat(w.graph.nodes.some(n=>n.id===event.node),'Unknown trial node')
    integer(event.elapsedMs,elapsed,Number.MAX_SAFE_INTEGER,'cumulative time')
    integer(event.tokens,tokens,Number.MAX_SAFE_INTEGER,'cumulative tokens')
    requireThat(w.budget.tokens>0||event.tokens===0,'No token budget was allocated')
    outcome(event.type)
    digest(event.snapshotSHA256)
    if(event.type==='same')identifier(event.error,'error ID')
    else requireThat(event.error===null,'Unexpected error ID')
    if(event.type==='missing')requireThat(event.proofSHA256===null,'Missing evidence must remain explicit')
    else {
      digest(event.proofSHA256)
      requireThat(!seen.has(event.proofSHA256),'Proof digest reused across trials')
      seen.add(event.proofSHA256)
    }
    head=await digestText(canonical(event))
    elapsed=event.elapsedMs
    tokens=event.tokens
    const exhausted=(w.budget.time>0&&elapsed>=w.budget.time*60000)||(w.budget.tokens>0&&tokens>=w.budget.tokens)
    const effective=exhausted?'cost':event.type
    const result=decide(run,effective,typeof event.error==='string'?event.error:undefined)
    if(effective==='better')best=event.snapshotSHA256
    const restore=result.route==='rollback'||result.route==='stop'
    steps.push({round:run.round,node:event.node,type:event.type,effective,route:result.route,
      pivots:run.pivots,restoreSHA256:restore?best:null,headSHA256:head})
  }
  if(expectedHead!==undefined)requireThat(head===expectedHead,'History does not match the retained head','CONFLICT')
  const last=steps[steps.length-1]
  const status=last.route==='pass'?'PASS':last.route==='stop'?'BLOCKED':
    last.route==='rollback'||last.type==='same'?'FAIL':'UNKNOWN'
  return {status,scope:'reported history only',issue,baseSHA256,headSHA256:head,round:run.round,
    remaining:run.ended?0:w.budget.rounds-run.round,pivots:run.pivots,elapsedMs:elapsed,tokens,ended:run.ended,
    steps,approvals:[],authorized:false}
}
