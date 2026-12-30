import { esc, ico, logo, mark } from '../brand'
import { get } from '../navigation'
import { gateIds, isGate, views, type Workflow } from '../../compose'
import { btn, tip, included, section, viewIcons } from './controls'

export interface Selection {
  board:number
  selected:string
  highlight:string
  shelf:boolean
  tab:number
  tool:'cursor'|'note'|'hand'
  expanded:Set<string>
}

export function boards(w:Workflow) {
  return w.profile==='ui-design'?views:[['Overview',w.title,'Workflow']]
}

const menuItem=(a:string,icon:string,label:string)=>btn(a,ico(icon)+esc(label),'')

export function header(w:Workflow,state:Selection) {
  const {board}=state
  const active=boards(w)
  const files=[
    menuItem('home','home','Unravel Skills home'),'<hr>',
    ...active.map(([name],i)=>menuItem('board:'+i,viewIcons[i],name)),
    '<hr>',menuItem('add','box','Add step'),menuItem('edges','flow','Edit connections'),
    menuItem('groups','layers','Groups & subflows'),menuItem('title','pen','Workflow settings'),
    '<hr>',menuItem('json','download','Save workflow JSON'),menuItem('import','upload','Import workflow'),
    menuItem('light','download','Download light ZIP'),menuItem('new','flow','Start blank'),
    menuItem('template','layers','New from UI Design'),menuItem('drafts','book','Saved workflows'),
    menuItem('info','book','Review guide')
  ]
  get('header').innerHTML=`<div class="barbox hamb"><span class="wordmark">${btn('home',logo,'','Unravel Skills home')}</span><i></i>
    <strong>${esc(board?active[board][1]:w.title)}</strong>${tip('menu','down','Files and views')}
    <div class="pop" id="files" hidden>${files.join('')}</div></div>
    <div class="tools">${tip('cursor','cursor','Select · V')}${tip('hand','hand','Pan · H')}${tip('note','pen','Annotate · N')}<i></i>${tip('undo','undo','Undo')}${tip('redo','redo','Redo')}</div>
    <div class="rightbar">${btn('export',ico('download',16)+'<span>Export Skill</span>','button','Export Skill draft')}${btn('sim',ico('play',16)+'<span>Simulate</span>','button','Simulate')}${btn('rules',ico('settings',16)+'<span>Compose rules</span>','button hot','Compose rules')}</div>`
  get('[data-a=menu]').setAttribute('aria-controls','files')
  get('[data-a=menu]').setAttribute('aria-expanded','false')
  get('footer').innerHTML=`<div class="floating" id="tools">${tip('shelf','side','Library','lift')}<i></i>${tip('minus','minus','Zoom out')}${btn('fit','100%','tool pct','Fit to view')}${tip('plus','plus','Zoom in')}<i></i>${tip('fit','fit','Fit to view')}</div>${btn('info',ico('flow',15)+'Preview<i></i><span class="long">'+w.graph.nodes.filter(n=>!isGate(n.id)).length+' nodes</span><span>0 of 3 gates approved</span>','footertext')}`
  const crumb=get('#crumb')
  crumb.innerHTML=board?btn('board:0',esc(w.title),'')+ico('right',13)+(board===3?btn('board:2','Build & test','')+ico('right',13):'')+esc(active[board][0]):''
  crumb.hidden=!board
  document.title=w.title+' · Unravel Skills'
  const app=get('#app')
  app.dataset.revision=String(w.revision)
  app.dataset.workflow=w.id
}

export function shelf(w:Workflow,state:Selection) {
  const {shelf:open,tab}=state
  document.body.classList.toggle('libopen',open)
  get('.shelf').hidden=!open
  get('[data-a=shelf]').setAttribute('aria-expanded',String(open))
  get('.shelf').innerHTML=`<div class="tabs row">${btn('tab:0','Library',tab?'':'on')}${btn('tab:1','Layers',tab?'on':'')}</div><div class="searchrow">${ico('search',16)}<input aria-label="Search components" type="search" placeholder="Search components"></div><div id="bucket"></div><div class="sbottom">${btn('modules',ico('settings',16)+'Manage modules')}${btn('import',ico('upload',16)+'Import workflow')}${btn('json',ico('download',15)+'Save workflow','link')}</div>`
  bucket(w,state)
}

export function bucket(w:Workflow,{board,tab,selected}:Selection) {
  const nodes=new Map(w.graph.nodes.map(n=>[n.id,n]))
  const query=get<HTMLInputElement>('.shelf input').value.trim().toLowerCase()
  function row(action:string,name:string,icon:string,match:string,active=false) {
    if(!match.toLowerCase().includes(query))return ''
    return btn(action,`<span class="pm">${mark(icon,18)}</span><span class="cut">${esc(name)}</span><span class="handle">${ico(action.startsWith('board')?'right':'handle',15)}</span>`,'piece '+(active?'active':''),name)
  }
  let html=''
  function group(title:string,items:string[]) {
    const shown=items.filter(Boolean)
    if(shown.length)html+=section(title,shown)
  }
  function list(title:string,items:Array<[string,string?]>) {
    group(title,items.map(([id,label])=>{
      const n=nodes.get(id)
      return n?row('open:'+id,label||n.name,n.icon,(label??'')+n.name+n.sub,selected===id):''
    }))
  }
  const active=boards(w)
  if(tab){
    list(active[board][0],w.graph.nodes.filter(n=>n.board===board).map(n=>[n.id]))
  }else{
    group('Workflows',active.map((v,i)=>row('board:'+i,v[0],viewIcons[i],v.join(' '),board===i)))
    list('Skills',[['ask','Grill Me'],['prefs'],['deps','Skill Resolver'],['guard','UI/UX Pro Max'],['a','Frontend Design'],['blind'],['spec']])
    list('Tools & dependencies',[['proto','HTML / Figma'],['impl','Codex'],['test','GitHub Actions'],['handoff','GitHub']])
    group('Active rules',included(w).map(r=>row('open:'+r.target,r.title,r.level==='required'?'lockitem':'eye',r.title+r.source)))
    list('Validators',[['structure'],['test'],['diff'],['reg'],['recovery'],['review'],['proof']])
    list('Approval gates',gateIds.map(id=>[id]))
    list('Your steps',w.graph.nodes.filter(n=>!isGate(n.id) && (w.profile!=='ui-design'||n.id.startsWith('step-'))).map(n=>[n.id]))
  }
  group('Groups',w.groups.map(g=>row('group:'+g.id,g.name,'layers',g.name)))
  if(w.profile==='blank')group('Edit',[row('add','Add step','box','Add step'),row('edges','Edit connections','flow','Edit connections')])
  get('#bucket').innerHTML=html||'<p>No matches</p>'
}
