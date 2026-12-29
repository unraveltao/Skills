import {requireThat} from './data.ts'
import type {Workflow} from './types.ts'
import {activeChecks} from './rules.ts'
import {checkBudget,validate} from './validate.ts'
import {isGate} from './profiles.ts'

export const cases={ok:'All checks pass',better:'Partial progress',regress:'Regression',lost:'Protected detail lost',
  same:'Repeated error',stale:'No progress',missing:'Missing evidence',blocked:'Blocked dependency',cost:'Budget exhausted'}
export type Outcome=keyof typeof cases
type Route='pass'|'continue'|'pivot'|'rollback'|'unknown'|'stop'
const actions={pass:'Request review',continue:'Iterate',pivot:'Switch strategy',rollback:'Roll back',unknown:'Get evidence',stop:'Pause'}
type Decision={round:number,type:Outcome,route:Route,action:string,why:string}

export function startRun(budget:Workflow['budget']) {
  checkBudget(budget)
  return {budget:{...budget},round:0,stale:0,repeat:0,pivots:0,errors:new Map<string,number>(),best:'the approved baseline',
    current:'the approved baseline',ended:false,steps:[] as Decision[]}
}

/** Shared routing for the simulator and read-only history replay. It cannot write a workflow. */
export function decide(run:ReturnType<typeof startRun>, outcome:Outcome, errorKey='same') {
  requireThat(!run.ended,'Simulation has ended')
  requireThat(Object.hasOwn(cases,outcome),'Unknown simulation case')
  const {budget}=run
  const version='V'+(++run.round)
  run.stale=outcome==='same'||outcome==='stale'?run.stale+1:0
  run.repeat=outcome==='same'?(run.errors.get(errorKey)??0)+1:0
  if(run.repeat)run.errors.set(errorKey,run.repeat)
  if(outcome==='better') run.best=run.current=version+' (trial checkpoint)'
  function take(route:Route, why:string):Decision {
    run.ended=route==='pass'||route==='stop'
    if(route==='rollback'||route==='stop') run.current=run.best
    const d={round:run.round,type:outcome,route,action:actions[route],why}
    run.steps.push(d)
    return d
  }
  if(outcome==='ok') return take('pass',version+' passed the simulation. Owner approval is still required for handoff.')
  if(outcome==='cost'||run.round>=budget.rounds) return take('stop','Limit reached. Restore '+run.best+' and report unfinished work.')
  if(outcome==='missing') return take('unknown','UNKNOWN · Collect independent evidence for this version.')
  if(outcome==='blocked') return take('stop','BLOCKED · Save this record and wait for the dependency or an owner decision.')
  if(outcome==='regress'||outcome==='lost') return take('rollback','Isolate '+version+'. Restore '+run.best+'. Keep the diff and failure cause.')
  if(run.repeat>=budget.repeat || run.stale>=budget.stale) {
    if(run.pivots>=budget.pivots) return take('stop','Strategy limit reached. Restore '+run.best+' and consult the owner.')
    run.repeat=run.stale=0
    run.errors.clear()
    return take('pivot','Switch '+(++run.pivots)+'. Keep the criteria fixed. Ask before requesting additional access.')
  }
  return take('continue',outcome==='better'?'Save this progress. Delivery is still pending.':'Keep '+run.best+' and try a targeted fix.')
}

export function planStage(w:Workflow,stage:number) {
  validate(w)
  requireThat(Number.isInteger(stage) && stage>=0 && stage<=3,'Invalid stage')
  const nodes=w.graph.nodes.filter(n=>n.stage===stage&&!isGate(n.id))
  const ids=new Set(nodes.map(n=>n.id))
  return {stage,revision:w.revision,approvalPolicy:w.approvalPolicy,budget:w.budget,
    nodes,checks:activeChecks(w).filter(c=>ids.has(c.target)),
    locks:[...w.annotations,...w.resources].filter(n=>n.locked),
    dependencies:w.dependencies.filter(d=>ids.has(d.target)),
    mode:'configuration',toolCalls:[],modelCalls:[],authorized:false}
}
