import {identifier,integer,list,record,Rejected,requireThat,shape,str} from './data.ts'
import {checkBudget,checkEdges,checkLocator,point,revise,protectedEdge} from './validate.ts'
import {setScope} from './rules.ts'
import {gateIds,isGate} from './profiles.ts'
import type {Edge, Level, Scope, Workflow} from './types.ts'

function node(w:Workflow,id:unknown) {
  identifier(id)
  const n=w.graph.nodes.find(n=>n.id===id)
  requireThat(n,'Unknown step: '+id)
  return n
}

export function addStep(w:Workflow, input:unknown) {
  shape(input,'id name board stage x y','new step','sub detail out')
  const {id,name,board,stage,x,y,sub='Custom step',detail='',out=''}=input
  identifier(id)
  requireThat(id.startsWith('step-') && !w.graph.nodes.some(n=>n.id===id),'Invalid or duplicate custom step ID')
  str(name,'name',100)
  str(sub,'subtitle',128,true)
  str(detail,'description',8000,true)
  str(out,'output',2048,true)
  integer(board,0,3,'board')
  integer(stage,0,3,'stage')
  requireThat(board===0||w.subflows.some(s=>s.board===board && node(w,s.owner).stage===stage),'Unknown board or wrong stage')
  const pos={x,y}
  point(pos)
  requireThat(w.graph.nodes.length<512,'Too many steps')
  w.graph.nodes.push({id,name,board,stage:stage as 0|1|2|3,icon:'box',sub,detail,out})
  w.layout[id]=pos
}

export function removeStep(w:Workflow,id:string) {
  node(w,id)
  requireThat(id.startsWith('step-'),'Cannot delete a required node')
  requireThat(![...w.annotations,...w.resources].some(n=>n.target===id && n.locked),'Locked note or resource on step')
  requireThat(!w.dependencies.some(d=>d.target===id),'Resolve linked dependency proposals first')
  w.graph.nodes=w.graph.nodes.filter(n=>n.id!==id)
  w.graph.edges=w.graph.edges.filter(e=>!e.includes(id))
  w.annotations=w.annotations.filter(n=>n.target!==id)
  w.resources=w.resources.filter(n=>n.target!==id)
  w.groups=w.groups.map(g=>({...g,members:g.members.filter(k=>k!==id)})).filter(g=>g.members.length)
  delete w.layout[id]
}

function put<T extends {id:string}>(list:T[],value:T) {
  const i=list.findIndex(v=>v.id===value.id)
  if(i===-1) list.push(value)
  else list[i]=value
}

function unlocked(records:{id:string,locked:boolean}[],id:string) {
  requireThat(!records.find(r=>r.id===id)?.locked,'Locked entry: '+id,'LOCKED')
}

/** Edits target a draft. The caller commits the complete graph with revise(). */
export function edit(w:Workflow, change:unknown) {
  record(change,'edit')
  switch(change.op) {
    case 'title':
      shape(change,'op value','title')
      str(change.value,'workflow title',120)
      w.title=change.value
      return
    case 'add': {
      const {op,...step}=change
      return addStep(w,step)
    }
    case 'rename': {
      shape(change,'op id name','rename','detail out sub')
      const n=node(w,change.id)
      requireThat(n.id.startsWith('step-'),'Cannot redefine a template step')
      str(change.name,'name',100)
      const {detail=n.detail,out=n.out,sub=n.sub}=change
      str(detail,'step text',8000,true)
      str(out,'output',2048,true)
      str(sub,'subtitle',128,true)
      Object.assign(n,{name:change.name,detail,out,sub})
      return
    }
    case 'remove':
      shape(change,'op id','remove')
      return removeStep(w,node(w,change.id).id)
    case 'move': {
      shape(change,'op id x y','move')
      const n=node(w,change.id)
      const pos={x:change.x,y:change.y}
      point(pos)
      w.layout[n.id]=pos
      return
    }
    case 'connect':
    case 'disconnect': {
      shape(change,'op from to','edge')
      const e:Edge=[node(w,change.from).id,node(w,change.to).id]
      const edges=w.graph.edges.slice()
      if(change.op==='connect') {
        // Keep the blank template's direct gate links first and in owner review order.
        // Breaking and reinstating a shortcut then restores the original graph bytes.
        const [from,to]=e
        if(w.profile==='blank' && isGate(from) && isGate(to)){
          const index=edges.findIndex(([a,b])=>!isGate(a)||!isGate(b)||gateIds.indexOf(a)>gateIds.indexOf(from))
          edges.splice(index<0?edges.length:index,0,e)
        } else edges.push(e)
      }
      else {
        const i=edges.findIndex(([a,b])=>e[0]===a && e[1]===b)
        requireThat(i!==-1,'Unknown edge')
        requireThat(!protectedEdge(w.profile,e),
          'Required dependency cannot be disconnected')
        edges.splice(i,1)
      }
      checkEdges({nodes:w.graph.nodes,edges})
      w.graph.edges=edges
      return
    }
    case 'request-changes': {
      shape(change,'op id target text','review request')
      const {id,target,text}=change
      identifier(id)
      identifier(target)
      requireThat(isGate(target),'Choose an approval gate for the review request')
      unlocked(w.annotations,id)
      requireThat(!w.annotations.some(n=>n.id===id),'Use a new note for each review request')
      str(text,'review reason',2000)
      // The old revision stays intact. Locked notes travel with every stage and both exports.
      const recordText='Changes requested at '+target+' for revision '+w.revision+'. '+text.trim()+
        '\nHold handoff until this request is resolved. Revise the draft and repeat all affected checks, including links and examples where applicable.'+
        ' Request fresh owner review with evidence for the new revision. Keep the same budget.'
      requireThat(recordText.length<=2000,'Shorten the reason to fit the review note')
      w.annotations.push({id,target,text:recordText,locked:true})
      return
    }
    case 'note': {
      shape(change,'op id target text locked','annotation')
      const {id,target,text,locked}=change
      identifier(id)
      identifier(target)
      node(w,target)
      unlocked(w.annotations,id)
      str(text,'note',2000)
      requireThat(typeof locked==='boolean','Invalid annotation lock')
      put(w.annotations,{id,target,text,locked})
      return
    }
    case 'resource': {
      shape(change,'op id target locator version license locked','resource')
      const {id,target,locator,version,license,locked}=change
      identifier(id)
      identifier(target)
      node(w,target)
      unlocked(w.resources,id)
      checkLocator(locator)
      str(locator,'resource',1024)
      str(version,'resource version',120)
      str(license,'resource license',160)
      requireThat(typeof locked==='boolean','Invalid resource lock')
      put(w.resources,{id,target,locator,version,license,locked})
      return
    }
    case 'remove-note':
    case 'remove-resource': {
      shape(change,'op id','remove entry')
      const {id}=change
      identifier(id)
      const records=change.op==='remove-note'?w.annotations:w.resources
      const i=records.findIndex(n=>n.id===id)
      requireThat(i>=0,'Unknown entry')
      unlocked(records,id)
      records.splice(i,1)
      return
    }
    case 'remove-dependency': {
      shape(change,'op id','remove dependency')
      identifier(change.id)
      const index=w.dependencies.findIndex(d=>d.id===change.id)
      requireThat(index>=0 && w.dependencies[index].state==='declined','Only declined proposals can be removed')
      w.dependencies.splice(index,1)
      return
    }
    case 'dependency': {
      shape(change,'op id target source version license permissions alternative state','dependency')
      const {id,target,source,version,license,permissions,alternative,state}=change
      identifier(id)
      identifier(target)
      node(w,target)
      str(source,'dependency source',512)
      str(version,'dependency version',512)
      str(license,'dependency license',512)
      str(permissions,'permissions',512)
      str(alternative,'alternative',512)
      requireThat(state==='proposed'||state==='declined','A proposal cannot grant permissions')
      put(w.dependencies,{id,target,source,version,license,permissions,alternative,state})
      return
    }
    case 'group': {
      shape(change,'op id name kind members','group')
      const {id,name,kind,members}=change
      identifier(id)
      str(name,'group name',80)
      list(members,'group members')
      requireThat(kind==='group'||kind==='subflow','Invalid group type')
      put(w.groups,{id,name,kind,members:members.map(k=>node(w,k).id)})
      return
    }
    case 'ungroup':
      shape(change,'op id','ungroup')
      requireThat(w.groups.some(g=>g.id===change.id),'Unknown group')
      w.groups=w.groups.filter(g=>g.id!==change.id)
      return
    case 'rules':
      shape(change,'op scope choices','rules')
      record(change.choices,'choices')
      requireThat(typeof change.scope==='string' && ['full','project','search'].includes(change.scope),'Invalid scope')
      requireThat(Object.values(change.choices).every(v=>v==='required'||v==='advisory'||v==='omit'),'Invalid level')
      return setScope(w,change.scope as Scope,change.choices as Record<string,Level>)
    case 'budget':
      shape(change,'op value','budget')
      checkBudget(change.value)
      w.budget={...change.value}
      return
    default: throw new Rejected('Unsupported edit operation')
  }
}

export function applyChanges(current:Workflow,changes:unknown,base:number):Workflow {
  list(changes,'edits',256)
  requireThat(changes.length,'No edits supplied')
  const w=structuredClone(current)
  for(const change of changes) edit(w,change)
  return revise(current,w,base)
}
