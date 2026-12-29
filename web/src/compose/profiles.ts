import composite from './templates/composite.json' with {type:'json'}
import legacy from './templates/two-gates.json' with {type:'json'}
import {baseModules,defaultRules} from './rules.ts'
import {requireThat} from './data.ts'
import type {Gate, Workflow, Profile, Stage, Edge, Step} from './types.ts'

export const gateIds: Gate[] = ['requirements','design','delivery']
export const gateMap:Record<string,Gate> = {g1:'requirements',g2:'design',g3:'delivery'}
export const oldGateMap:Record<string,Gate> = {g1:'design',g2:'delivery'}
export const isGate = (id:string):id is Gate => gateIds.some(g=>g===id)
export const views = composite.boards
export const nameOf = (id:string, mapping:Record<string,Gate>=gateMap) => Object.hasOwn(mapping,id)?mapping[id]:id

function stageOf(id:string,board:number):Stage {
  if (board===1) return 1
  if (board>=2) return 2
  if (['ask','prefs','deps','requirements','node-brief','node-questions'].includes(id)) return 0
  if (['ideas','spec','proto','keyboard','design','node-wireframe','node-spec','node-keyboard','node-prototype'].includes(id)) return 1
  if (['handoff','node-release'].includes(id)) return 3
  return 2
}

function gateNodes():Step[] {
  return [composite.nodes.g1,composite.nodes.g2,composite.nodes.g3].map(({x,y,id,...n})=>{
    const gate=gateMap[id]
    return {...n,id:gate,stage:stageOf(gate,0)}
  })
}

export function mapLegacyEdges(edges:Array<{from:string,to:string}>):Edge[] {
  const next:Edge[] = [['requirements','node-wireframe']]
  for(const {from,to} of edges) {
    const incoming = ['node-brief','node-questions'].includes(from) && to==='node-wireframe'
    next.push([nameOf(from,oldGateMap),incoming?'requirements':nameOf(to,oldGateMap)])
  }
  return next
}

export function createWorkflow(profile:Profile='ui-design',id:string='wf-'+crypto.randomUUID()):Workflow {
  requireThat(['ui-design','legacy-ui','blank'].includes(profile),'Unknown workflow profile')
  const ui=profile==='ui-design',old=profile==='legacy-ui'
  const w:Workflow = {
    schema:'unravel-workflow/1',policyVersion:'owner-review/1',profile,id,revision:0,
    title:ui?'UI Design':old?'UI Design (migrated)':'Untitled workflow',
    graph:{nodes:[],edges:[]},layout:{},groups:[],subflows:[],annotations:[],
    resources:[],dependencies:[],conditions:{scope:'full'},budget:{...composite.budget},
    approvalPolicy:gateIds.map(id=>({id,owner:true,status:'pending'})),
    modules:profile==='blank'?[]:baseModules(old),rules:ui?defaultRules():[]
  }
  if (ui) {
    for(const n of Object.values(composite.nodes)) {
      const id=nameOf(n.id)
      w.graph.nodes.push({id,stage:stageOf(id,n.board),board:n.board,name:n.name,sub:n.sub,
        icon:n.icon,detail:n.detail,out:n.out})
      w.layout[id]={x:n.x,y:n.y}
    }
    w.graph.edges=composite.links.map(([a,b])=>[nameOf(a),nameOf(b)])
    w.subflows=['ideas','build','control'].map((owner,i)=>({board:i+1,owner,name:views[i+1][0]}))
    w.annotations=Object.entries(composite.notes).map(([target,text])=>({id:'note-'+target,target,text,locked:false}))
  } else {
    w.graph.nodes=gateNodes()
    const positions=old?[229,754,1376]:[470,846,1222]
    gateIds.forEach((gate,i)=>{w.layout[gate]={x:positions[i],y:330}})
    w.graph.edges=[['requirements','design'],['design','delivery']]
    if (old) {
      for(const n of legacy.nodes) {
        w.graph.nodes.push({id:n.id,stage:stageOf(n.id,0),board:0,name:n.title,sub:n.source,icon:n.icon,
          detail:n.body,out:'Record the result and any open questions.'})
        w.layout[n.id]={x:n.x,y:n.y}
      }
      w.graph.edges=mapLegacyEdges(legacy.edges)
      w.annotations=legacy.annotations.map(n=>({id:n.id,target:n.targetId,text:n.text,locked:false}))
    }
  }
  return w
}
