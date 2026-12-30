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

// Only the protected Vercel preview has an owner session. Static pages
// keep anonymous restore and loopback keeps the opt-in CLI bridge.
const hosted=location.protocol==='https:'&&location.hostname.endsWith('.vercel.app')
const signIn=button('ownerLogin'),signOut=button('ownerLogout')
const install=byId<HTMLAnchorElement>('ownerInstall')
let signedIn=false,configured=false

async function ownerApi(action:string,body?:object,signal?:AbortSignal){
  const url=new URL('/api/owner',location.origin)
  url.searchParams.set('action',action)
  url.searchParams.set('page',location.pathname)
  const response=await fetch(url,{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
    headers:body?{'Content-Type':'application/json','X-Skills-Sync':'1'}:{},
    body:body?JSON.stringify(body):undefined
  })
  if(!response.headers.get('content-type')?.startsWith('application/json'))throw Error('Open the designated owner preview.')
  const result=await response.json()
  if(!response.ok){
    if(response.status===401||response.status===403)ownerPanel(false,configured)
    throw Error(result.error||'Unable to contact GitHub.')
  }
  return result
}
function ownerPanel(active:boolean,ready:boolean,installUrl?:string){
  configured=ready
  signedIn=active
  byId('ownerPanel').hidden=false
  trigger.textContent=active?'GitHub sync':'Sign in with GitHub'
  byId('ownerInfo').textContent=active?'Signed in as unraveltao. Only the owner can share to a draft.':
    ready?'Sign in as unraveltao. Install the private app on “Only select repositories” → Skills before signing in.':
    'First visit on this browser? Register a private app as unraveltao on GitHub. Choose “Only select repositories” → Skills. Allow Contents and Pull requests to write the review branch and draft PR. Return here to sign in. This browser remembers the app for 30 days.'
  signIn.textContent=ready?'Sign in with GitHub':'Set up on GitHub ↗'
  signIn.hidden=active
  signOut.hidden=!active
  if(installUrl&&installUrl.startsWith('https://github.com/apps/'))install.href=installUrl
  install.hidden=active||!ready||!install.pathname.startsWith('/apps/')
  for(const id of ['syncModes','syncActions','syncHint','syncList'])byId(id).hidden=!active
  if(!active){
    byId('syncOptions').hidden=true
    list.replaceChildren()
    json.textContent=''
    choices=[]
    remote=undefined
    draft(0)
  }
}
async function checkSession(signal?:AbortSignal){
  const result=await ownerApi('status',undefined,signal)
  if(!signal?.aborted)ownerPanel(result.signedIn===true,result.configured===true,result.installUrl)
}
signIn.onclick=async()=>{
  if(busy)return
  signIn.disabled=true
  try{
    const result=await ownerApi(configured?'login':'register',{})
    const target=new URL(result.url)
    if(target.origin!=='https://github.com')throw Error('Invalid GitHub destination.')
    if(configured){
      location.assign(target)
    }else{
      const form=document.createElement('form')
      form.method='POST'
      form.action=target.href
      const field=document.createElement('input')
      field.type='hidden'
      field.name='manifest'
      field.value=JSON.stringify(result.manifest)
      form.append(field)
      document.body.append(form)
      form.submit()
    }
  }catch(error){problem(error);signIn.disabled=false}
}
signOut.onclick=async()=>{
  if(busy)return
  operation?.abort()
  signOut.disabled=true
  try{await ownerApi('logout',{});message('Signed out of GitHub sync.')}
  catch(error){problem(error)}
  finally{ownerPanel(false,configured);signOut.disabled=false}
}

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
  message(hosted?'Checking GitHub sign-in…':'Checking the shared Library on GitHub…')
  try{
    const deadline=AbortSignal.any([signal,AbortSignal.timeout(40000)])
    if(hosted){
      await checkSession(deadline)
      if(signal.aborted)return
      if(!signedIn){message('');return}
    }
    const [here,there]=await Promise.all([sharedEntries(),hosted?ownerApi('read',{},deadline):readPublic(deadline)])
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
  signOut.disabled=value
  for(const control of [share,restore,reload,all,close,confirmed,...choices.map(c=>c.box)])control.disabled=value
  apply.disabled=true
}

async function save(items:Shared[],head:string) {
  if(hosted){
    const result=await ownerApi('publish',{head,confirm:'Share publicly on '+project,items})
    return {number:pullNumber(result.number),head:sha(result.head)}
  }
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
if(hosted){
  ownerPanel(false,false)
  // Intercept content changes until login. Browsing and reading stay available.
  document.addEventListener('click',event=>{
    if(signedIn||!(event.target instanceof Element))return
    if(event.target.closest('#addEntry,[data-inspect],[data-local-action="remove"]')){
      event.preventDefault()
      event.stopImmediatePropagation()
      trigger.click()
    }
  },true)
  window.addEventListener('pageshow',async()=>{
    signIn.disabled=false
    try{
      await checkSession()
      const hash=location.hash
      if(!['#github-sync','#github-installed','#github-denied'].includes(hash))return
      history.replaceState(null,'',location.pathname)
      if(!dialog.open)dialog.showModal()
      if(hash==='#github-denied')message('Access denied. Check the owner account, installation and repository selection.',true)
      else if(signedIn)await refresh(true)
      else message('Installation returned. Sign in to verify access.')
    }catch(error){signIn.disabled=true;problem(error)}
  })
}
