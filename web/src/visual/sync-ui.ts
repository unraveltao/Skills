import { canonical } from '../compose/data.ts'
import { endpoint, forSharing, itemKey, label, project, serializeLibrary, type Shared } from './library-data.ts'
import { pullNumber, pullUrl, readPublic, sha } from './library-remote.ts'
import { restoreEntries, sharedEntries } from './personal.ts'

const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const button=(id:string)=>byId<HTMLButtonElement>(id)
const trigger=button('librarySync')
const dialog=byId<HTMLDialogElement>('syncDialog')
const close=button('syncClose'),apply=button('syncApply'),reload=button('syncReload')
const share=button('shareMode'),restore=button('restoreMode'),all=button('restoreAll')
const list=byId('syncList'),hint=byId('syncHint'),status=byId('syncMessage')
const confirmed=byId<HTMLInputElement>('confirmPublic')
const link=byId<HTMLAnchorElement>('syncLink')
const preview=byId<HTMLDetailsElement>('syncPreview')
const json=byId('syncJson')
let operation:AbortController|undefined
let remote:Awaited<ReturnType<typeof readPublic>>|undefined
let local:Shared[]=[]
let sending=true
let busy=false
let choices:{box:HTMLInputElement,item:Shared}[]=[]

function message(text:string,error=false){
  status.textContent=text
  status.dataset.error=String(error)
}
function problem(e:unknown){
  message(e instanceof Error?e.message:'Check your connection and try again.',true)
}
function draft(number:number){
  link.hidden=!number
  link.href=number?pullUrl(number):''
  link.textContent='View draft #'+number+' on GitHub ↗'
}
function selection(){
  return choices.filter(c=>c.box.checked).map(c=>c.item)
}
function review(){
  confirmed.checked=false
  apply.disabled=true
  preview.open=false
  json.textContent=''
  const items=selection()
  const n=items.length
  preview.hidden=!n
  byId('syncPermission').hidden=!sending||!n
  if(!remote)return
  const count=choices.length
  message(n?n+' selected.':count?count+' available. Choose the items to '+(sending?'share.':'restore.'):
    list.childElementCount?'Nothing to add. Existing entries are kept.':
    sending?'Save a repository, Skill or template first.':'No shared items on GitHub yet.')
  if(!n)return
  try{
    json.textContent=sending?forSharing(items):serializeLibrary(items)
    apply.disabled=sending
  }catch(error){
    byId('syncPermission').hidden=true
    preview.hidden=true
    problem(error)
  }
}

function display(upload:boolean) {
  sending=upload
  share.setAttribute('aria-pressed',String(sending))
  restore.setAttribute('aria-pressed',String(!sending))
  list.replaceChildren()
  list.scrollTop=0
  choices=[]
  apply.disabled=true
  confirmed.checked=false
  json.textContent=''
  all.hidden=sending
  byId('syncOptions').hidden=true
  apply.textContent=sending?(remote?.number?'Update draft PR':'Create draft PR'):'Restore selected'
  hint.textContent=sending?'Only selected items will be shared. Check templates for private text and credentials. Local drafts stay here.':
    'Add missing items from '+(remote?.number?'public draft #'+remote.number:'main')+'. Existing items will stay unchanged.'
  if(!remote)return
  const existing=new Map((sending?remote.items:local).map(item=>[itemKey(item),item]))
  for(const item of sending?local:remote.items){
    const row=document.createElement('label')
    const box=document.createElement('input')
    box.type='checkbox'
    const detail=document.createElement('span')
    detail.textContent=label(item)
    const note=document.createElement('small')
    const other=existing.get(itemKey(item))
    note.textContent=item.kind
    if(other){
      box.disabled=true
      note.textContent+=canonical(item)===canonical(other)?
        (sending?' · Already shared':' · Already saved'):' · Conflict, keep both versions separate'
    }else choices.push({box,item})
    detail.append(note)
    row.append(box,detail)
    list.append(row)
  }
  byId('syncOptions').hidden=!choices.length
  review()
}

async function refresh(upload:boolean) {
  operation?.abort()
  operation=new AbortController()
  const {signal}=operation
  remote=undefined
  draft(0)
  display(upload)
  message('Checking the shared Library on GitHub…')
  try{
    const [here,there]=await Promise.all([sharedEntries(),readPublic(AbortSignal.any([signal,AbortSignal.timeout(30000)]))])
    if(signal.aborted)return
    local=here
    remote=there
    draft(there.number)
    display(sending)
  }catch(error){
    if(!signal.aborted)problem(error)
  }
}

function lock(value:boolean) {
  busy=value
  for(const control of [share,restore,reload,all,close,confirmed,...choices.map(c=>c.box)])control.disabled=value
  apply.disabled=true
}

async function save(items:Shared[],head:string) {
  if(location.hostname!=='127.0.0.1'||location.protocol!=='http:')throw Error('Open the local preview with --library-sync to share.')
  const response=await fetch(endpoint,{
    method:'POST',credentials:'omit',redirect:'error',mode:'same-origin',
    headers:{'Content-Type':'application/json','X-Skills-Sync':'1'},
    body:JSON.stringify({head,confirm:'Share publicly on '+project,items})
  })
  if(!response.headers.get('content-type')?.startsWith('application/json'))
    throw Error('Start the local preview with --library-sync and sign in to GitHub CLI.')
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Check GitHub before retrying.')
  return {number:pullNumber(result.number),head:sha(result.head)}
}

apply.onclick=async()=>{
  const items=selection()
  if(busy||!remote||!items.length||apply.disabled||sending&&!confirmed.checked)return
  lock(true)
  message(sending?'Saving a public draft on GitHub…':'Restoring into this browser…')
  try{
    if(sending){
      forSharing(items)
      const saved=await save(items,remote.head)
      remote={...remote,...saved,items:[...remote.items,...items]}
      draft(saved.number)
    }else{
      await restoreEntries(items)
      local.push(...items)
      window.dispatchEvent(new Event('libraryrestored'))
    }
    display(sending)
    message(sending?'Saved '+items.length+' to draft #'+remote.number+'. Nothing merged.':
      'Restored '+items.length+' to this browser.')
  }catch(error){
    confirmed.checked=false
    problem(error)
  }finally{lock(false)}
}
share.onclick=()=>display(true)
restore.onclick=()=>display(false)
all.onclick=()=>{for(const c of choices)c.box.checked=true;review()}
list.onchange=review
confirmed.onchange=()=>{apply.disabled=!confirmed.checked||!json.textContent||busy}
reload.onclick=()=>refresh(sending)
dialog.oncancel=event=>{if(busy)event.preventDefault()}
dialog.onclose=()=>{operation?.abort();list.replaceChildren();json.textContent='';local=[];remote=undefined;choices=[]}
close.onclick=()=>dialog.close()
trigger.onclick=()=>{dialog.showModal();void refresh(true)}
trigger.disabled=false
