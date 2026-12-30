import type { Check, Condition, Level, Scope, Workflow } from './types.ts'
import {requireThat, same, shape} from './data.ts'
import legacy from './templates/two-gates.json' with {type:'json'}
import donors from './templates/donors.json' with {type:'json'}

export const scopes = {full:'Full prototype',project:'Blog project page',search:'Blog search'} as const
export const levels = {required:'Required',advisory:'Advisory',omit:'Omit'} as const
export const sources = ['Frontend Design','UI/UX Pro Max','Web Design Guidelines']
export const ruleVersion = 'ui-checks/1'
export const legacyRevision = 'ff1610dbd3b7714b9eada63513d80634ee8efbdd'
const triggers:Record<Scope,Condition[]> = {
  full:['always','async','search','motion'],project:['always'],search:['always','async','search']
}
const baseTargets: Record<string,[string,string]> = {
  m1:['spec','node-spec'],m2:['proto','node-prototype'],m3:['keyboard','node-keyboard'],
  m4:['tokens','node-wireframe'],m5:['test','node-tests'],m6:['diff','node-compare'],
  m7:['review','node-review'],m9:['recovery','node-recovery']
}

export function baseModules(old=false):Check[] {
  return legacy.modules.map(m=>({
    id:m.id,title:old?m.name:({m7:'Independent review'}[m.id]??m.name),
    target:baseTargets[m.id][old?1:0],source:m.source,version:legacyRevision,body:m.body,
    level:m.kind==='soft'?'advisory':'required',condition:'always',after:m.after?[m.after]:[]
  }))
}

export function donorChecks():Check[] {
  return donors.map(m=>({id:m.id,title:m.name,target:m.node,source:m.source,version:m.blob,
    body:m.body,level:m.kind==='must'?'required':'advisory',condition:'always',after:m.after?[m.after]:[]}))
}

export function defaultRules():Check[] {
  function rule(id:string,title:string,target:string,source:number,body:string,
    level:Level='advisory',condition:Condition='always'): Check {
    return {id,title,target,source:sources[source],version:ruleVersion,body,level,condition,after:[]}
  }
  return [
    rule('cues','Subject cues','a',0,'Identify a visual detail grounded in the task. Try removing it and judge whether the page still identifies the product.'),
    rule('type','Type & rhythm','spec',0,'Check the type scale and alignment on both short headings and long text.'),
    rule('second','Second pass','proto',0,'Compare against the brief, simplify one generic choice and record the trade-off.','omit'),
    rule('targets','Target size','proto',1,'Measure the primary phone controls against a 44 × 44 CSS pixel target.'),
    rule('narrow','Narrow layout','keyboard',1,'Complete the main interaction at 390 CSS pixels and record the viewport and any page overflow.','required'),
    rule('pending','Pending state','proto',1,'Communicate slow progress, prevent a duplicate submission and keep synchronous actions immediate.','omit','async'),
    rule('names','Accessible names','keyboard',2,'Inspect role and accessible name on every control including icon buttons. Identify any gaps by location.','required'),
    rule('empty','Empty & long data','keyboard',2,'Try a long query, an empty result and a return to the entire list.','advisory','search'),
    rule('motion','Motion preference','proto',2,'Enable reduced motion and exercise all controls without nonessential transitions.','advisory','motion')
  ]
}

export function mode(scope:Scope,check:Check): Level|'na' {
  if (check.level==='omit') return 'omit'
  return triggers[scope].includes(check.condition)?check.level:'na'
}

export function tally(w:Workflow):[number,number,number,number] {
  const counts:[number,number,number,number]=[0,0,0,0]
  for (const check of w.rules)
    counts[({required:0,advisory:1,omit:2,na:3})[mode(w.conditions.scope,check)]]++
  return counts
}

export function activeChecks(w:Workflow) {
  return [...w.modules,...w.rules].filter(r=>['required','advisory'].includes(mode(w.conditions.scope,r)))
}

export function checkRules(w:Workflow) {
  shape(w.conditions,'scope','conditions')
  requireThat(typeof w.conditions.scope==='string' && Object.hasOwn(scopes,w.conditions.scope),'Unknown scope')
  requireThat(Array.isArray(w.rules) && Array.isArray(w.modules),'Expected module and rule lists')
  if(w.profile!=='ui-design') {
    requireThat(w.conditions.scope==='full','Incompatible scope')
    if(w.profile==='blank') {
      requireThat(!w.rules.length && !w.modules.length,'Blank template has no imported checks')
    } else {
      requireThat(same(w.modules,baseModules(true)),'Legacy module policy changed')
      const allowed=donorChecks()
      const ids=new Set(w.rules.map(r=>r?.id))
      requireThat(ids.size===w.rules.length && w.rules.every(r=>r && allowed.some(a=>same(a,r))) &&
        (ids.size===0 || (ids.has('mix5') && ids.has('mix7'))),'Legacy donor policy changed')
    }
    return
  }
  requireThat(same(w.modules,baseModules()),'Required module lost or modified')
  const expected=defaultRules()
  requireThat(w.rules.length===expected.length,'Missing or duplicate rule')
  w.rules.forEach((r,i)=>{
    const rule=expected[i]
    requireThat(r && typeof r.level==='string' && Object.hasOwn(levels,r.level) &&
      same({...r,level:rule.level},rule),'Invalid rule source, target, condition, version or level')
    requireThat(rule.level!=='required' || r.level==='required','Locked required rule: '+rule.title)
  })
}

export function setScope(w:Workflow, scope:Scope, changes:Record<string,Level>={}) {
  const proposal={...w,conditions:{scope},rules:w.rules.map(r=>({...r,level:changes[r.id]??r.level}))}
  requireThat(Object.keys(changes).every(id=>w.rules.some(r=>r.id===id)),'Unknown rule ID')
  checkRules(proposal)
  w.conditions=proposal.conditions
  w.rules=proposal.rules
}
