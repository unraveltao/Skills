import { isGate, gateIds, type Group, type Point, type Step, type Workflow } from '../../compose'
import { esc, ico, mark } from '../brand'
import { get } from '../navigation'
import { type Selection } from './chrome'

export function nestedView(w:Workflow,id:string) {
  if(w.profile!=='ui-design')return
  const returns:Record<string,number>={draft:0,ready:0,deliver:0,retry:2,rerun:2}
  return w.subflows.find(s=>s.owner===id)?.board ?? (Object.hasOwn(returns,id)?returns[id]:undefined)
}

function curve(x:number,y:number,u:number,v:number) {
  const d=Math.max(28,(u-x)*.5)
  if(u<x+10&&Math.abs(v-y)<111){
    const top=Math.min(y,v)-85
    return `M${x} ${y} C${x+70} ${y} ${x+55} ${top} ${x} ${top} L${u} ${top} C${u-55} ${top} ${u-60} ${v} ${u} ${v}`
  }
  return `M${x} ${y} C${x+d} ${y} ${u-d} ${v} ${u-2} ${v}`
}

const linkLayer=`<svg class="wires" width="1692" height="670" style="overflow:visible" fill="none" aria-hidden="true">
  <defs><marker id="arr" orient="auto" refX="6" refY="4" markerHeight="9" markerWidth="8"><path d="M1 1 6 4 1 7" stroke="#808996" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><g id="links"></g></svg>`
const arrow=`<svg aria-hidden="true" viewBox="0 0 58 60" width="55" height="54" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M25 2C15 24 14 42 45 54M31 53l15 2-8-13"/></svg>`

function node(w:Workflow,n:Step,selection:Selection,position:Point) {
  const {id,icon}=n
  const {x,y}=position
  const name=esc(n.name),sub=esc(n.sub)
  const active=selection.selected===id?' sel':''
  if(isGate(id)){
    const first=id==='requirements'
    return `<button class="gate ${first?'':'wait'}${active}" data-a="open:${id}" style="left:${x}px;top:${y-290}px"><span class="rail"></span><span class="tag"><em>0${gateIds.indexOf(id)+1}</em>${name}</span><span class="padlock">${ico('lock',23)}</span><span class="state"><i></i>${first?'Pending':'Waiting'}</span></button>`
  }
  const target=nestedView(w,id)
  const nest=target===undefined?'':`<i class="nest" data-a="board:${target}">${ico('layers',14)}</i>`
  const note=w.annotations.find(a=>a.target===id)
  const pinned=!!note&&y>186
  const custom=id.startsWith('step-')?' custom':''
  const highlight=selection.highlight===id?' actioned':''
  const title=name+' · '+sub+(nest?' · Double-click to open':'')
  let html=`<button class="node${active}${highlight}${custom}" data-id="${id}" data-a="open:${id}" style="left:${x}px;top:${y}px" title="${title}"><span class="port"></span><span class="mark">${mark(icon,28)}</span><span class="nlabel">${name}<small>${sub}</small></span><span class="port out"></span>${nest}${note&&!pinned?'<i class="noteTag">'+ico('pen',13)+'</i>':''}</button>`
  if(note&&pinned){
    const typed=/[^\x00-\x7f]/.test(note.text)?'typed':''
    html+=`<button class="pencil ${typed}" data-note="${id}" data-a="annotate:${id}" ${note.locked?'data-locked':''} style="left:${x-12}px;top:${y-56}px"><span class="written">${esc(note.text)}</span>${arrow}</button>`
  }
  return html
}

function cluster(group:Group,positions:Point[],closed:boolean) {
  const minX=Math.min(...positions.map(p=>p.x)),minY=Math.min(...positions.map(p=>p.y))
  const maxX=Math.max(...positions.map(p=>p.x)),maxY=Math.max(...positions.map(p=>p.y))
  const action=group.kind==='subflow'?'toggle':'group'
  if(!closed)return `<div class="groupbox" style="left:${minX-104}px;top:${minY-58}px;width:${maxX-minX+208}px;height:${maxY-minY+116}px"><button data-a="${action}:${group.id}">${esc(group.name)}${group.kind==='subflow'?' · Collapse':''}</button></div>`
  return `<button class="node custom bundle" data-a="toggle:${group.id}" aria-label="Expand ${esc(group.name)}" style="left:${(minX+maxX)/2}px;top:${(minY+maxY)/2}px"><span class="port"></span><span class="mark">${mark('layers',28)}</span><span class="nlabel">${esc(group.name)}<small>${group.members.length} steps</small></span><span class="port out"></span></button>`
}

/** Subflow collapse only changes the view. Incoming and outgoing links retain their real ports. */
export function paint(w:Workflow,selection:Selection,position=w.layout) {
  const {board,selected}=selection
  const nodes=w.graph.nodes.filter(n=>n.board===board)
  const visible=new Set(nodes.map(n=>n.id))
  const proxy=new Map<string,Point>()
  let html=board===2?'<div class="cluster" style="left:240px;top:12px;width:1195px;height:636px"><span>Iteration loop · Shared budget</span></div>':''
  for(const group of w.groups) {
    if(!visible.has(group.members[0]))continue
    const points=group.members.map(id=>position[id])
    const closed=group.kind==='subflow'&&!selection.expanded.has(group.id)
    if(closed){
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
      const center={x:(Math.max(...xs)+Math.min(...xs))/2,y:(Math.max(...ys)+Math.min(...ys))/2}
      for(const id of group.members)proxy.set(id,center)
    }
    html+=cluster(group,points,closed)
  }
  get('#world').innerHTML=html+linkLayer+nodes.filter(n=>!proxy.has(n.id)).map(n=>node(w,n,selection,position[n.id])).join('')
  const lines:string[]=[]
  for(const [a,b] of w.graph.edges) {
    if(!visible.has(a))continue
    const from=proxy.get(a)??position[a],to=proxy.get(b)??position[b]
    if(from===to)continue
    const path=curve(from.x+(isGate(a)?34:92),from.y,to.x-(isGate(b)?32:96),to.y)
    const stroke=[a,b].includes(selected)?'#376fcd':'#7e8792'
    lines.push(`<path d="${path}" stroke="${stroke}" stroke-width="1.5" marker-end="url(#arr)"/>`)
  }
  get('#links').innerHTML=lines.join('')
}
