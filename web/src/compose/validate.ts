import {canonical, identifier, integer, list, maxBytes, record, requireThat, same, shape, str, utf8} from './data.ts'
import {createWorkflow, isGate} from './profiles.ts'
import {checkRules} from './rules.ts'
import type {Edge, Step, Workflow, Profile} from './types.ts'

const profiles:Record<Profile,Workflow>={
  'ui-design':createWorkflow('ui-design','baseline'),
  'legacy-ui':createWorkflow('legacy-ui','baseline'),
  blank:createWorkflow('blank','baseline')
}

export function checkBudget(b:unknown):asserts b is Workflow['budget'] {
  shape(b,'rounds stale repeat pivots time tokens','budget')
  for(const [name,max] of Object.entries({rounds:8,stale:2,repeat:2,pivots:2,time:999999999,tokens:999999999}))
    integer(b[name],['pivots','time','tokens'].includes(name)?0:1,max,'budget '+name)
}

export function point(p:unknown):asserts p is {x:number,y:number} {
  shape(p,'x y','layout point')
  integer(p.x,0,10000,'layout x')
  integer(p.y,0,10000,'layout y')
}

function checkStep(n:unknown):asserts n is Step {
  shape(n,'id name sub icon detail out stage board','node')
  identifier(n.id,'node ID')
  str(n.name,'step name',100)
  str(n.sub,'step subtitle',128,true)
  str(n.icon,'step icon',64)
  requireThat(/^[a-z0-9-]+$/i.test(n.icon),'Invalid icon')
  str(n.detail,'step details',8000,true)
  str(n.out,'output',2048,true)
  integer(n.board,0,3,'board')
  integer(n.stage,0,3,'step stage')
}

function acyclic(ids:string[],edges:Edge[]) {
  const counts = new Map(ids.map(i=>[i,0]))
  const targets = new Map(ids.map(i=>[i,[] as string[]]))
  for (const [a,b] of edges) {
    targets.get(a)!.push(b)
    counts.set(b,counts.get(b)!+1)
  }
  const ready=ids.filter(k=>counts.get(k)===0)
  for(let cursor=0;cursor<ready.length;cursor++){
    for(const b of targets.get(ready[cursor])!){
      const count=counts.get(b)!-1
      counts.set(b,count)
      if(count===0) ready.push(b)
    }
  }
  requireThat(ready.length===ids.length,'Cycle in workflow or contracted subflow')
}

export function edgeKey([a,b]:Edge){return a+'>'+b}

export function protectedEdge(profile:Profile,edge:Edge) {
  return profile!=='blank' && profiles[profile].graph.edges.some(e=>edgeKey(e)===edgeKey(edge))
}

/** Validate an edge even while an editor is constructing a not-yet-connected draft. */
export function checkEdges(graph:Workflow['graph']) {
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]))
  const found=new Set<string>()
  for(const e of graph.edges) {
    requireThat(Array.isArray(e)&&e.length===2 && e.every(id=>typeof id==='string' && nodes.has(id)),'Unknown edge reference')
    requireThat(!found.has(edgeKey(e)),'Duplicate edge')
    found.add(edgeKey(e))
  }
  acyclic([...nodes.keys()],graph.edges)
  for(const [a,b] of graph.edges) {
    const x=nodes.get(a)!,y=nodes.get(b)!
    requireThat(x.board===y.board,'Cross-board edge is not a subflow port')
    const stage=x.stage+Number(isGate(a))
    requireThat(stage===y.stage,'Approval bypass or wrong stage at '+a+' → '+b,'GATE_BYPASS')
  }
  return found
}

function graphPolicy(w:Workflow,baseline:Workflow) {
  const {nodes,edges}=w.graph
  const byId=new Map(nodes.map(n=>[n.id,n]))
  requireThat(byId.size===nodes.length,'Duplicate node ID')
  const fixed=new Set(baseline.graph.nodes.map(n=>n.id))
  for(const n of baseline.graph.nodes) requireThat(same(n,byId.get(n.id)),'Required node changed or missing: '+n.id)
  const unique=checkEdges(w.graph)
  if (w.profile!=='blank') for(const e of baseline.graph.edges)
    requireThat(unique.has(edgeKey(e)),'Required dependency missing: '+edgeKey(e))
  requireThat(same(w.subflows,baseline.subflows),'Invalid subflow relationship or private budget')
  const parents=new Set(edges.map(e=>e[1])),children=new Set(edges.map(e=>e[0]))
  for (const n of nodes) {
    if (!fixed.has(n.id)) {
      requireThat(n.id.startsWith('step-'),'Custom node IDs must start with step-')
      if(n.board!==0) {
        const parent=w.subflows.find(f=>f.board===n.board)
        requireThat(parent && n.stage===byId.get(parent.owner)?.stage,'Unknown subflow or incompatible stage')
      }
    }
    if(n.board===0) {
      // Source nodes may only precede the first gate. Sinks may only follow the last.
      requireThat((parents.has(n.id)||n.stage===0) && (children.has(n.id)||n.stage+Number(isGate(n.id))===3),
        'Orphan or disconnected stage: '+n.id)
    } else if(!fixed.has(n.id)) {
      requireThat(parents.has(n.id) && children.has(n.id),'Orphan subflow step: '+n.id)
    }
    requireThat(Object.hasOwn(w.layout,n.id),'Missing layout: '+n.id)
    point(w.layout[n.id])
  }
  requireThat(Object.keys(w.layout).length===nodes.length,'Unknown layout reference')
  return byId
}

function checkGroups(w:Workflow,byId:Map<string,Step>) {
  const grouped = new Map<string,string>()
  const groupIds = new Set<string>()
  for(const group of w.groups) {
    shape(group,'id name kind members','group')
    identifier(group.id)
    requireThat(!groupIds.has(group.id) && !byId.has(group.id),'Duplicate group ID')
    groupIds.add(group.id)
    requireThat(group.kind==='group'||group.kind==='subflow','Invalid group type')
    str(group.name,'group name',80)
    list(group.members,'group members')
    requireThat(group.members.length>0,'Empty group')
    const first = byId.get(group.members[0])
    for (const id of group.members) {
      const n=byId.get(id)
      requireThat(n && first && !isGate(id) && n.board===first.board && n.stage===first.stage && !grouped.has(id),
        'Unknown, repeated or cross-gate group member')
      grouped.set(id,group.id)
    }
  }
  if(!grouped.size) return
  const project=(id:string)=>grouped.get(id)??id
  const edges:Edge[]=w.graph.edges.map(([a,b]):Edge=>[project(a),project(b)]).filter(([a,b])=>a!==b)
  acyclic([...new Set([...byId.keys()].map(project))],edges)
}

export function checkLocator(locator:unknown) {
  str(locator,'resource locator',1024)
  requireThat(!/[\u0000-\u001f\\?#%]/.test(locator) && !/(^|\/)\.{1,2}(\/|$)/.test(locator),'Unsafe reference path')
  if(locator.startsWith('https://')) {
    let url
    try {url=new URL(locator)} catch { /* rejected below */ }
    requireThat(url && url.hostname && !url.username && !url.password,'Invalid resource URL')
  } else {
    requireThat(/^[\p{L}\p{N}_. -]+(?:\/[\p{L}\p{N}_. -]+)*$/u.test(locator) &&
      locator.split('/').every(p=>!/[ .]$/.test(p)),'Unsafe reference path')
  }
}

function checkReferences(w:Workflow,byId:Map<string,Step>) {
  for(const records of [w.annotations,w.resources,w.dependencies]){
    const ids=new Set<string>()
    for(const v of records){
      record(v,'reference')
      identifier(v.id)
      requireThat(!ids.has(v.id) && byId.has(v.target),'Duplicate ID or unknown reference')
      ids.add(v.id)
    }
  }
  for(const note of w.annotations) {
    shape(note,'id target text locked','annotation')
    str(note.text,'annotation',2000)
    requireThat(typeof note.locked==='boolean','Invalid lock flag')
  }
  for (const asset of w.resources) {
    shape(asset,'id target locator license version locked','resource')
    checkLocator(asset.locator)
    str(asset.license,'resource license',160)
    str(asset.version,'resource version',120)
    requireThat(typeof asset.locked==='boolean','Invalid resource lock')
  }
  for(const d of w.dependencies) {
    shape(d,'id target source license version permissions alternative state','dependency')
    for(const k of ['source','license','version','permissions','alternative'] as const) str(d[k],k,512)
    requireThat(d.state==='proposed'||d.state==='declined','Import cannot grant permissions')
  }
}

export function validate(value:unknown):asserts value is Workflow {
  shape(value,'schema policyVersion profile id title revision graph layout subflows groups annotations resources dependencies conditions modules rules budget approvalPolicy','workflow')
  requireThat(value.schema==='unravel-workflow/1' && value.policyVersion==='owner-review/1','Unsupported schema or policy')
  requireThat(typeof value.profile==='string' && Object.hasOwn(profiles,value.profile),'Unknown profile')
  identifier(value.id,'workflow ID')
  integer(value.revision,0,2147483646,'revision')
  str(value.title,'workflow title',120)
  requireThat(!/[\r\n]/.test(value.title),'Invalid multiline title')
  shape(value.graph,'nodes edges','graph')
  list(value.graph.nodes,'nodes')
  list(value.graph.edges,'edges',4096)
  for(const n of value.graph.nodes) checkStep(n)
  record(value.layout,'layout')
  for(const name of ['groups','annotations','resources','dependencies','modules','rules','subflows','approvalPolicy']) list(value[name],name)
  checkBudget(value.budget)
  // From this point the containers are known. Validate every nested record before use.
  const w = value as unknown as Workflow
  const baseline=profiles[w.profile]
  requireThat(same(w.approvalPolicy,baseline.approvalPolicy),'Approval policy must contain three pending owner gates')
  checkRules(w)
  const nodes=graphPolicy(w,baseline)
  checkGroups(w,nodes)
  checkReferences(w,nodes)
  requireThat(utf8.encode(canonical(w)).length<=maxBytes,'Workflow too large to reopen')
}

export function serialize(value:Workflow) {
  validate(value)
  return canonical(value)
}

export function revise(current:Workflow, draft:Workflow, base:number):Workflow {
  validate(current)
  requireThat(Number.isSafeInteger(base) && base===current.revision && draft?.revision===base,
    'Stale revision. Current revision is '+current.revision,'CONFLICT')
  validate(draft)
  requireThat(current.id===draft.id && current.profile===draft.profile,'Cannot change document identity')
  for(const k of ['annotations','resources'] as const) {
    for(const previous of current[k]) {
      if(previous.locked) requireThat(same(previous,draft[k].find(n=>n.id===previous.id)),'Locked '+k+': '+previous.id,'LOCKED')
    }
  }
  if(current.profile==='legacy-ui') requireThat(same(current.rules,draft.rules),'Cannot weaken migrated checks')
  const next=structuredClone(draft)
  next.revision++
  validate(next)
  return next
}
