import { personalEntries } from './personal'
import { acceptImport, listDrafts, parseFile, recentId } from '../compose/browser'
import { ico, esc } from './brand'
import { pages, views, skills } from './catalog'
import { base, explain, get, openEditor, visit } from './navigation'
import { picture } from './illustrations'

const shell=get('#shell')
const search=get<HTMLDialogElement>('#search')
const sample=get<HTMLDialogElement>('#sample')
const find=get<HTMLInputElement>('#find')
const pick=get<HTMLInputElement>('#pick')
const opener=get<HTMLButtonElement>('.mobile')
const sidebar=get('#navigation')
const narrow=matchMedia('(max-width:940px)')
if(shell.dataset.view==='home' && location.hash==='#explore')location.replace(base+'library/')

function report(error:unknown) {
  const p=get('#workspaceError')
  p.textContent=explain(error)
  p.hidden=false
  p.focus()
}

function menu(open:boolean) {
  const wasOpen=shell.classList.contains('open')
  shell.classList.toggle('open',open)
  get('main').inert=open
  opener.setAttribute('aria-expanded',String(open))
  if(open)get('.brand').focus()
  else if(wasOpen && narrow.matches)opener.focus()
}

const catalog:string[][]=JSON.parse(get('#results').dataset.directory??'[]')
let bodyIndex:Record<string,string>|undefined
let loading=false
let personal:string[][]=[]
const entries=[
  ['Compose rules','settings','UI Design','launch','rules'],
  ['Blog example','file','UI Design','launch','blog'],
  ['UI Design','layers','Template','page','design'],
  ...catalog.map(([name,icon,type,path,terms])=>[name,icon,type,'path',path,terms]),
  ...views.map(([title,icon],k)=>[title,icon,'View','launch',String(k)]),
  ...skills.map(([id,title,icon])=>[title,icon,'Skill','launch',id]),
  ...Object.entries(pages).filter(([k])=>k!=='design').map(([k,[title,icon]])=>[title,icon,'Page','page',k])
]
function matches() {
  const q=find.value.trim().toLowerCase()
  const rank=([name,,type,,path,terms]:string[])=>{
    const title=name.toLowerCase()
    if(!q||title===q)return 0
    if(title.includes(q))return 1
    if((type+' '+(terms??'')).toLowerCase().includes(q))return 2
    if(bodyIndex?.[path]?.toLowerCase().includes(q))return 3
    return 4
  }
  get('#results').innerHTML=[...entries,...personal].map(row=>({row,score:rank(row)}))
    .filter(match=>match.score<4).sort((a,b)=>a.score-b.score)
    .map(({row:[name,icon,type,kind,k]})=>`<button data-${kind}="${esc(k)}">${ico(icon)}${esc(name)}<span class="grow"></span><span class="sub">${esc(type)}</span></button>`)
    .join('')||'<p>No matches. Try “review” or “design”.</p>'
}

function lookup() {
  menu(false)
  find.value=''
  matches()
  search.showModal()
  personalEntries().then(items=>{
    personal=items.filter(item=>item.kind!=='repository'||!catalog.some(r=>r[2]==='Repository'&&r[4].split(' ')[0].toLowerCase()===item.url.toLowerCase())).map(item=>item.kind==='repository'?
      [item.title,'books','My repository','path','curated/#'+item.id,item.url+' '+(item.details?.description??'')]:
      item.kind==='skill'?[item.title,'box','Saved skill','path','library/#'+item.id,item.repo+' '+item.path]:
      [item.title,'layers','My template','path','templates/#'+item.id,''])
    if(search.open&&document.activeElement===find)matches()
  }).catch(report)
  if(bodyIndex||loading)return
  loading=true
  fetch(base+'search.json').then(r=>{
    if(!r.ok)throw Error('Search content unavailable')
    return r.json()
  }).then(data=>{
    bodyIndex=data
    get('#searchStatus').hidden=true
    if(search.open&&document.activeElement===find)matches()
  }).catch(()=>{
    get('#searchStatus').hidden=false
  }).finally(()=>{loading=false})
  find.focus()
}

const examples=[
  ['Start with a brief','Grill Me asks what the user needs. Style profile collects visual references. Both feed into a check for missing tools.','Inspect the first step','ask'],
  ['Pause for review','Before the agent builds anything, the owner reviews the prototype and the design rules. Try the simulator to see what happens if a later check fails.','Try the simulator','sim'],
  ['Package the workflow','Review the draft package before you download it. The exported instructions describe the approval steps. Your agent environment must enforce them.','Preview the export','export']
]

function demo(index:number) {
  const [title,body,label,view]=examples[index]
  get('#sampleBody').innerHTML=`<div class="row"><span class="eyebrow row">${ico('layers',16)}UI Design example</span>
    <span class="grow"></span><button aria-label="Close example" data-action="dismiss">${ico('close')}</button></div>
    <div class="mini">${picture(index)}</div><h2>${title}</h2><p>${body}</p>
    <div class="row actions"><button class="btn black" data-launch="${view}">${label}</button>
    <button class="btn" data-demo="${(index+1)%3}">${index===2?'Start over':'Next step'}</button></div>`
  if(!sample.open)sample.showModal()
  else get('#sampleBody [data-demo]').focus()
}

async function updateDrafts() {
  const id=recentId()
  for(const el of document.querySelectorAll<HTMLElement>('[data-action="resume"]'))el.hidden=!id
  get('header .btn span').textContent=id?'Resume Compose':'Open Compose'
  if(shell.dataset.view!=='compose')return
  const drafts=await listDrafts()
  get('#saved').hidden=!drafts.length
  get('#saved .list').innerHTML=drafts.map(w=>
    `<button class="item" data-id="${esc(w.id)}">${ico('flow')}<strong>${esc(w.title)}</strong>
      <span class="muted">Revision ${w.revision} · ${esc(w.id.slice(-8))}</span>${ico('right',16)}</button>`).join('')
}

document.addEventListener('click',event=>{
  const el=event.target instanceof Element?event.target.closest('button'):null
  if(!el)return
  const {page,launch,action,demo:item,path,id}=el.dataset
  if(page)visit(page)
  else if(launch)openEditor(launch)
  else if(item)demo(Number(item))
  else if(path){
    // A fragment navigation keeps the current document, including open dialogs.
    search.close()
    location.assign(base+path)
  }
  else if(id)openEditor('resume',id)
  else if(action==='dismiss')sample.close()
  else if(action==='review')get<HTMLDialogElement>('#reviewSkill').showModal()
  else if(action==='import'){menu(false);pick.click()}
  else if(action==='resume'||action==='open') {
    const recent=recentId()
    if(recent){event.preventDefault();openEditor('resume',recent)}
    else if(action==='resume')visit('compose')
  }
})

pick.onchange=async()=>{
  const file=pick.files?.[0]
  pick.value=''
  if(!file)return
  try {
    const parsed=await parseFile(file)
    const w=await acceptImport(parsed)
    openEditor(parsed.report?'migration':'resume',w.id)
  } catch(error){report(error)}
}
get('.search').onclick=lookup
get('#dismiss').onclick=()=>search.close()
get('#scrim').onclick=()=>menu(false)
opener.onclick=()=>menu(true)
narrow.addEventListener('change',()=>menu(false))
search.onclick=e=>{if(e.target===search)search.close()}
find.oninput=matches
find.onkeydown=e=>{
  if(e.key==='Escape'){
    // Escape in a nonempty search input otherwise only clears the query in Chrome.
    e.preventDefault()
    search.close()
  }else if(e.key==='Enter'){
    e.preventDefault()
    document.querySelector<HTMLButtonElement>('#results button')?.click()
  }
}
document.onkeydown=e=>{
  if(document.querySelector('dialog[open]'))return
  if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return
  if(e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();lookup()}
  if(e.key==='Escape')menu(false)
  if(e.key==='Tab'&&shell.classList.contains('open')){
    const items=sidebar.querySelectorAll<HTMLElement>('button:not([hidden]),a')
    const first=items[0],last=items[items.length-1]
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
}
window.addEventListener('pageshow',()=>{menu(false);updateDrafts().catch(report)})
window.addEventListener('storage',()=>updateDrafts().catch(report))
for(const control of shell.querySelectorAll<HTMLButtonElement>('button[data-interactive]'))control.disabled=false
