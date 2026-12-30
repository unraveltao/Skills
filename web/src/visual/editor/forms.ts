import { type Workflow, type Step, type Group, isGate, requireThat } from '../../compose'
import { esc } from '../brand'
import { get } from '../navigation'
import { btn, drawer, linkButton } from './controls'

const uid=(prefix:string)=>prefix+'-'+crypto.randomUUID()
const field=(label:string,name:string,value='',max=100,required=true)=>
  `<label>${label}<input name="${name}" maxlength="${max}" value="${esc(value)}" ${required?'required':''}></label>`
const textArea=(label:string,name:string,value='',max=2048)=>
  `<label>${label}<textarea name="${name}" maxlength="${max}">${esc(value)}</textarea></label>`
const submit=(label:string)=>`<button type="submit" class="button hot block">${label}</button>`
const options=(nodes:Step[],chosen:string)=>nodes.map(n=>`<option value="${n.id}" ${n.id===chosen?'selected':''}>${esc(n.name)}</option>`).join('')
const select=(label:string,name:string,nodes:Step[],chosen:string,empty='')=>
  `<label>${label}<select name="${name}" required>${empty?`<option value="none">${empty}</option>`:''}${options(nodes,chosen)}</select></label>`
const form=(op:string,body:string,action:string,id='')=>`<form class="edit" data-edit="${op}" data-key="${id}">${body}${submit(action)}</form>`

export function addForm(w:Workflow,board:number,after?:string) {
  const nodes=w.graph.nodes.filter(n=>n.board===board)
  const first=w.graph.edges.find(([a])=>nodes.some(n=>n.id===a))
  const from=after||(board?first?.[0]:w.profile==='ui-design'?'ideas':'requirements')||nodes[0].id
  const to=!after&&!board&&w.profile==='ui-design'?'design':w.graph.edges.find(([a])=>a===from)?.[1]??'none'
  drawer('Add step','box',form('add',
    field('Step name','name')+textArea('Instructions','detail','',8000)+textArea('Expected output','out')+
    select('From','from',nodes,from,board?'':'Start before requirements')+
    select('To','to',nodes,to,board?'':'End after delivery')+
    '<p class="hint">The new step and its links are saved together. Existing links stay in place. Both endpoints must belong to the same stage.</p>','Add step'),w.title)
}

export function rename(w:Workflow,n:Step) {
  drawer('Edit step','pen',form('rename',field('Step name','name',n.name)+field('Subtitle','sub',n.sub,128,false)+
    textArea('Instructions','detail',n.detail,8000)+textArea('Expected output','out',n.out),'Save step',n.id),w.title)
}

export function titleForm(w:Workflow,hasMigration:boolean) {
  drawer('Workflow settings','settings',form('title',field('Workflow title','title',w.title,120),'Save title')+
    `<p>Revision ${w.revision} · ${esc(w.id)}</p><p>Changes are saved in this browser. Export a full ZIP before changing ports, profiles or devices.</p>`+
    btn('sim','Iteration budget','button block')+btn('light','Download light ZIP','button block')+
    btn('stage:0','Inspect stage context','button block')+
    (hasMigration?btn('migration','Review migration','button block'):'')+
    btn('info','Review guide','button block'),w.title)
}

export function edges(w:Workflow,board:number,after?:string) {
  const nodes=w.graph.nodes.filter(n=>n.board===board)
  const from=after??nodes[0].id
  const to=w.graph.edges.find(([a])=>a===from)?.[1]??nodes.at(-1)!.id
  const map=new Map(nodes.map(n=>[n.id,n.name]))
  const links=w.graph.edges.filter(([a])=>map.has(a)).map(([a,b])=>
    `<li>${esc(map.get(a))} → ${esc(map.get(b))}</li>`)
  const content=select('From','from',nodes,from)+select('To','to',nodes,to)+
    '<p class="hint">Connections stay on one board. Required links, review gates and acyclic order are protected.</p>'
  drawer('Edit connections','flow',form('connect',content,'Connect')+
    btn('disconnect','Disconnect','button block')+`<h4>Current connections</h4><ul>${links.join('')}</ul>`,w.title)
}

export function groups(w:Workflow,board:number,group?:Group) {
  const others=w.groups.filter(g=>g.id!==group?.id)
  const nodes=w.graph.nodes.filter(n=>n.board===board&&!isGate(n.id)&&!others.some(g=>g.members.includes(n.id)))
  const list=others.map(g=>linkButton('group:'+g.id,'layers',g.name)).join('')
  const picks=nodes.map(n=>`<label class="optionLine"><input type="checkbox" value="${n.id}" name="members" ${group?.members.includes(n.id)?'checked':''}>${esc(n.name)}</label>`)
  const body=field('Group name','name',group?.name,80)+
    `<label>Type<select name="kind"><option value="group">Group</option><option value="subflow" ${group?.kind==='subflow'?'selected':''}>Sub-workflow</option></select></label>
    <p class="hint">Select steps on this board in one stage. All sub-workflows share the parent budget. Expand a sub-workflow on the canvas to see its steps.</p>
    <fieldset><legend>Steps</legend>${picks.join('')}</fieldset>`
  drawer(group?'Edit group':'Groups & subflows','layers',list+
    (nodes.length?form('group',body,group?'Save group':'Create group',group?.id):'<p>Add an ungrouped step on this board first.</p>')+
    (group?btn('ungroup:'+group.id,'Ungroup','button block'):''),w.title)
}

export function resource(w:Workflow,n:Step) {
  drawer('Reference','image',form('resource',
    field('Reference path or HTTPS URL','locator','',1024)+field('Version','version','',120)+field('License','license','',160)+
    `<label class="optionLine"><input type="checkbox" name="locked">Lock reference</label>
     <p class="hint">Store the reference only. No file is read or fetched. A locked reference cannot be replaced or removed.</p>`,
    'Save reference',n.id),n.name+' · '+w.title)
}

export function dependency(w:Workflow,n:Step) {
  drawer('Propose a component','box',form('dependency',
    field('Source or package name','source','',512)+field('Version','version','',512)+
    field('License','license','',512)+field('Requested permissions','permissions','',512)+
    field('Alternative without this component','alternative','',512)+
    '<p class="hint">The component stays pending. Nothing is installed. Continue work that does not depend on it.</p>',
    'Save proposal',n.id),n.name+' · '+w.title)
}

export function confirmRemoval(n:Step) {
  drawer('Remove step','box',form('remove',`<p>Remove ${esc(n.name)}, its links and its unlocked notes and references? A step with a locked entry or a required downstream connection cannot be removed.</p>`,'Remove step',n.id)+
    btn('open:'+n.id,'Cancel','button block'),n.name)
}

function position(w:Workflow,board:number,from?:string,to?:string) {
  const left=from?w.layout[from].x:0,right=to?w.layout[to].x:1692
  const mid=Math.round((left+right)/2)
  const xs=[mid,mid-165,mid+165,120,340,635,860,1200,1550].filter(x=>x>=92&&x<=1599)
  const onBoard=w.graph.nodes.filter(n=>n.board===board)
  for(const x of xs)for(const y of [145,515,267,391,90,575]){
    const overlap=onBoard.some(n=>{
      const p=w.layout[n.id]
      return isGate(n.id)?Math.abs(p.x-x)<124:Math.abs(p.x-x)<188&&Math.abs(p.y-y)<93
    })
    if(!overlap)return {x,y}
  }
  return {x:Math.max(92,Math.min(mid,1599)),y:90}
}

export function parseForm(w:Workflow,board:number,disconnect=false):unknown[] {
  const form=get<HTMLFormElement>('#drawer form')
  const {edit:op,key:id}=form.dataset
  const data=new FormData(form)
  const read=(key:string)=>String(data.get(key)??'').trim()
  const name=read('name'),detail=read('detail'),out=read('out')
  const from=read('from'),to=read('to')
  switch(op) {
    case 'add': {
      const a=from==='none'?undefined:w.graph.nodes.find(n=>n.id===from)
      const b=to==='none'?undefined:w.graph.nodes.find(n=>n.id===to)
      requireThat((from==='none'||a)&&(to==='none'||b),'Invalid step reference.')
      const key=uid('step')
      const stage=a?a.stage+Number(isGate(a.id)):0
      return [{op,id:key,name,detail,out,board,stage,...position(w,board,a?.id,b?.id)},
        ...(a?[{op:'connect',from:a.id,to:key}]:[]),...(b?[{op:'connect',from:key,to:b.id}]:[])]
    }
    case 'title':return [{op,value:read('title')}]
    case 'rename':return [{op,id,name,detail,out,sub:read('sub')}]
    case 'connect':return [{op:disconnect?'disconnect':op,from,to}]
    case 'group':return [{op,id:id||uid('group'),name,kind:read('kind'),members:data.getAll('members')}]
    case 'remove':return [{op,id}]
    case 'dependency':return [{op,id:uid('dep'),target:id,source:read('source'),version:read('version'),
      license:read('license'),permissions:read('permissions'),alternative:read('alternative'),state:'proposed'}]
    case 'resource':return [{op,id:uid('ref'),target:id,locator:read('locator'),version:read('version'),license:read('license'),locked:data.has('locked')}]
    default:throw new Error('Unsupported form.')
  }
}
