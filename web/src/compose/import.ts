import {Rejected,identifier,integer,list,parseJSON,record,requireThat,same,shape,str} from './data.ts'
import {createWorkflow,gateMap,oldGateMap,mapLegacyEdges,nameOf} from './profiles.ts'
import {checkBudget,point,validate} from './validate.ts'
import {donorChecks,levels,mode,scopes,setScope} from './rules.ts'
import type {Imported,Level,Migration,Scope,Workflow} from './types.ts'
import composite from './templates/composite.json' with {type:'json'}
import legacy from './templates/two-gates.json' with {type:'json'}
import donors from './templates/donors.json' with {type:'json'}

function loadRuleChoices(q:Record<string,unknown>, w:Workflow, report:Migration) {
  if(!Object.hasOwn(q,'ruleConfig')){
    requireThat(!Object.hasOwn(q,'activeRules'),'Active rules without explicit rule configuration')
    report.changes.push('No additional rule choices in this edition. Applied the documented UI Design defaults.')
    return
  }
  const config=q.ruleConfig
  shape(config,'scope values','ruleConfig')
  integer(config.scope,0,2,'scope')
  list(config.values,'rules')
  requireThat(config.values.length===w.rules.length,'Wrong rule count')
  const changes:Record<string,Level>={}
  for(const [i,n] of config.values.entries()){
    integer(n,0,2,'rule choice')
    changes[w.rules[i].id]=(['required','advisory','omit'] as const)[n]
  }
  const scope:Scope=(['full','project','search'] as const)[config.scope]
  setScope(w,scope,changes)
  if(!Object.hasOwn(q,'activeRules')) return
  const visible=w.rules.filter(r=>['required','advisory'].includes(mode(scope,r)))
  list(q.activeRules,'activeRules')
  requireThat(q.activeRules.length===visible.length,'Inconsistent active rule count')
  for (const [i,r] of q.activeRules.entries()){
    shape(r,'id title target source level body','active rule')
    const check=visible[i]
    requireThat(r.id===check.id && r.title===check.title && r.source===check.source &&
      r.target===check.target && r.level===levels[check.level],'Active rule conflicts with its scope or source')
    str(r.body,'source rule description',2000)
  }
  // The source cache is advisory display text. Never run imported rule prose.
  report.changes.push('Preserved the original rule descriptions in the source. Recomputed applicability from the explicit choices using '+scopes[scope]+'.')
}

function fromComposite(q: Record<string,unknown>, original:string):Imported {
  shape(q,'schema review approvals boards nodes links notes budget fields visualHierarchy automaticPublish','composite','ruleConfig activeRules')
  requireThat(q.review==='draft' && same(q.approvals,[]) && q.automaticPublish===false,'Approval or publication claim in composite')
  requireThat(q.visualHierarchy==='advisory','Visual hierarchy policy changed')
  requireThat(same(q.boards,composite.boards) && same(q.fields,composite.fields),'Unknown boards or budget fields')
  requireThat(same(q.links,composite.links),'Unrecognized source dependencies. Preserve and review the graph.')
  const w=createWorkflow('ui-design')
  const report:Migration={from:'ui-design-composite/1',mapping:{...gateMap},added:[],approvalsTransferred:false,
    evidenceTransferred:false,changes:['Replaced gate numbers with semantic IDs. All three gates remain pending.']}
  record(q.nodes,'nodes')
  requireThat(Object.keys(q.nodes).length===w.graph.nodes.length,'Unexpected nodes or missing gate')
  for(const [id,expected] of Object.entries(composite.nodes)){
    const incoming=q.nodes[id]
    record(incoming,'source nodes or gate')
    const {x,y,...body}=incoming
    const {x:initialX,y:initialY,...known}=expected
    requireThat(same(body,known),'Unknown node or gate definition: '+id)
    const location={x,y}
    point(location)
    w.layout[nameOf(id)]=location
  }
  record(q.notes,'notes')
  w.annotations=Object.entries(q.notes).map(([id,text])=>{
    str(text,'source note',2000)
    requireThat(Object.hasOwn(composite.nodes,id),'Unknown note reference')
    return {id:'note-'+id,target:nameOf(id),text,locked:false}
  })
  checkBudget(q.budget)
  w.budget=q.budget
  loadRuleChoices(q,w,report)
  validate(w)
  return {workflow:w,report,original}
}

function fromLegacy(q:Record<string,unknown>,original:string):Imported {
  shape(q,'name profile format approvalTransferred nodes edges annotations gates modules externalTools','two-gate document')
  requireThat(q.approvalTransferred===false,'Transferred approval is forbidden')
  requireThat(q.externalTools===legacy.externalTools,'Unrecognized external tool requirements')
  const w=createWorkflow('legacy-ui')
  list(q.nodes,'legacy nodes')
  requireThat(q.nodes.length===legacy.nodes.length,'Unexpected legacy node count')
  for(const [i,n] of q.nodes.entries()) {
    record(n,'legacy node')
    const {x,y,...body}=n
    const {x:x0,y:y0,...expected}=legacy.nodes[i]
    requireThat(same(body,expected),'Unknown legacy node definition')
    const p={x,y}
    point(p)
    w.layout[expected.id]=p
  }
  list(q.modules,'legacy modules')
  const extra=q.modules.slice(legacy.modules.length)
  requireThat(same(q.modules.slice(0,legacy.modules.length),legacy.modules),'Missing or altered legacy modules')
  const gates=structuredClone(legacy.gates)
  for(const m of extra) {
    const donor=donors.find(candidate=>same(candidate,m))
    requireThat(donor,'Unrecognized donor module')
    gates[donor.gate][donor.kind==='must'?'required':'advisory'].push(donor.id)
    gates[donor.gate].order.push(donor.id)
    const check=donorChecks().find(c=>c.id===donor.id)
    requireThat(check,'Missing donor definition')
    w.rules.push(check)
  }
  requireThat(same(q.gates,gates),'Ambiguous or weakened two-gate policy')
  // Semantic gate IDs exist only after conversion. Reject references that did
  // not exist in the source even if they happen to match a new ID.
  const sourceSteps=new Set(legacy.nodes.map(node=>node.id))
  const sourceIds=new Set([...sourceSteps,...legacy.gates.map(gate=>gate.id)])
  list(q.edges,'legacy edges',4096)
  const ids=new Set<string>()
  const edges=q.edges.map(e=>{
    shape(e,'id from to','legacy edge')
    identifier(e.id)
    requireThat(!ids.has(e.id),'Duplicate legacy edge')
    ids.add(e.id)
    identifier(e.from)
    identifier(e.to)
    requireThat(sourceIds.has(e.from) && sourceIds.has(e.to),'Unknown legacy edge target')
    return {from:e.from,to:e.to}
  })
  w.graph.edges=mapLegacyEdges(edges)
  list(q.annotations,'legacy annotations')
  w.annotations=q.annotations.map(n=>{
    shape(n,'id targetId type text','legacy note','locked')
    identifier(n.targetId)
    requireThat(sourceSteps.has(n.targetId),'Unknown legacy note target')
    identifier(n.id)
    str(n.text,'note text',2000)
    requireThat(n.type==='comment' && (n.locked===undefined||typeof n.locked==='boolean'),'Invalid legacy lock or note')
    return {id:n.id,target:n.targetId,text:n.text,locked:n.locked===true}
  })
  validate(w)
  return {workflow:w,original,report:{from:'ui-design/two-gates-A/1',mapping:{...oldGateMap},
    added:['requirements'],evidenceTransferred:false,approvalsTransferred:false,changes:[
      'Confirm the new requirements gate with the owner before any design work.',
      'Brief and questions now enter requirements before wireframe.',
      'Retained original instructions, notes, locks, checks and coordinates. All three gates require new owner decisions.',
      'Existing tools remain optional. No integration is installed or enabled.'
    ]}}
}

export function importWorkflow(original:string):Imported {
  const q=parseJSON(original)
  record(q,'workflow')
  if(Object.hasOwn(q,'schema') && ['profile','format'].some(k=>Object.hasOwn(q,k)) &&
    q.schema!=='unravel-workflow/1') requireThat(false,'Ambiguous schema and profile')
  if(q.schema==='unravel-workflow/1') {
    validate(q)
    return {workflow:q,original,report:null}
  }
  if(q.schema==='ui-design-composite/1') return fromComposite(q,original)
  if(!Object.hasOwn(q,'schema') && q.name==='ui-design' && q.format===1 && q.profile==='two-gates-A')
    return fromLegacy(q,original)
  throw new Rejected('Unknown workflow schema or format. Keep the original for review.')
}
