import { download, listDrafts, loadWorkflow, parseFile } from '../compose/browser'
import { serialize, type Workflow } from '../compose'
import { base, explain, get } from './navigation'
import { esc, ico } from './brand'
import { facts, repositoryPicker } from './repository-picker'
import { repositoryLink,sourceLink,type Repository } from './github'
import { addTemplate, personalEntries, readTemplate, removeEntry, type Entry } from './personal'

const repo=get('.local-tools').dataset.kind==='repository'
const trigger=get<HTMLButtonElement>('#addEntry')
const dialog=get<HTMLDialogElement>('#entryDialog')
const form=get<HTMLFormElement>('#entryForm')
const submit=get<HTMLButtonElement>('#entryForm [type=submit]')
const error=get('#entryError')
const list=document.querySelector<HTMLElement>('#savedEntries')
const status=get('#entryStatus')
const draft=document.querySelector<HTMLSelectElement>('#draftSource')
const picks=document.querySelector<HTMLElement>('#pickedEntries')
const known:Record<string,string>=JSON.parse(get('.local-tools').dataset.known??'{}')
const slugFor=(item:Repository)=>known[item.url.toLowerCase()]
const file=document.querySelector<HTMLInputElement>('#templateFile')
const title=document.querySelector<HTMLInputElement>('#templateName')
const index:string[][]=JSON.parse(get('#results').dataset.directory!)
let busy=false

function message(text:string) {
  const target=dialog.open?error:status
  target.textContent=text
  target.hidden=!text
}

function row(entry:Entry) {
  if(entry.kind==='skill'){
    const project=repositoryLink(entry.repo)
    const url=sourceLink(project,entry.branch,entry.path)
    return `<article class="source-row personal-entry" id="${entry.id}" tabindex="-1" data-category="saved">
      <div class="item">
        <i style="color:#4265a2">${ico('box')}</i>
        <div><strong>${esc(entry.title)}</strong><p class="sub">GitHub · Saved locally</p></div>
        <div class="source-description">
          <p class="muted">${esc(project.title)} · ${esc(entry.path)}</p>
          <div class="inline-links">
            <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">View SKILL.md ↗</a>
            <button data-local-action="remove" aria-label="Remove ${esc(entry.title)} from this browser">Remove</button>
          </div>
        </div>
      </div>
    </article>`
  }
  const local=entry.kind==='repository'
  const heading=local?entry.title.split('/')[1]:entry.title
  const info=local?entry.title:entry.steps+' steps · 3 approvals'
  const link=local?
    `<a href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a><button data-inspect="${esc(entry.url)}">Choose skills</button>`:
    `<a href="${base}compose/editor/?saved=${entry.id}">Open in Compose</a>
    <button data-local-action="download">Download JSON</button>`
  return `<article class="source-row personal-entry" id="${entry.id}" tabindex="-1"
      ${local?'data-category="repository" data-terms="'+esc(entry.url)+'"':''}>
    <div class="item">
      <i style="color:#4265a2">${ico(local?'books':'flow')}</i>
      <div><strong>${esc(heading)}</strong><p class="sub">This browser</p></div>
      <div class="source-description">
        <p class="muted">${esc(info)}</p>
        ${local&&entry.details?facts(entry.details):''}
        <div class="inline-links">${link}
          <button data-local-action="remove" aria-label="Remove ${esc(entry.title)} from this browser">Remove</button>
        </div>
      </div>
    </div>
  </article>`
}

function focusEntry(id:string) {
  const el=document.getElementById(id)
  if(!el)return
  el.scrollIntoView({block:'nearest'})
  el.focus({preventScroll:true})
}

async function render() {
  if(!list&&!picks)return
  const all=await personalEntries()
  if(picks){
    const skills=all.filter(e=>e.kind==='skill')
    picks.innerHTML=skills.map(row).join('')
    get('#pickedSection').hidden=!skills.length
  }
  if(list){
    const entries=all.filter(e=>{
      if(e.kind==='skill')return false
      if(e.kind==='template')return !repo
      if(!repo)return false
      const slug=slugFor(repositoryLink(e.url))
      if(!slug)return true
      const extra=document.getElementById(slug)?.querySelector('[data-live]')
      if(extra&&e.details)extra.innerHTML=facts(e.details)
      return false
    })
    list.innerHTML=entries.map(row).join('')
    const section=document.querySelector<HTMLElement>('#personalTemplates')
    if(section)section.hidden=!entries.length
  }
  const collection=picks??list
  collection?.dispatchEvent(new Event('collectionchange',{bubbles:true}))
  if(!dialog.open&&location.hash.startsWith('#local-'))focusEntry(location.hash.slice(1))
}

async function showSaved(id:string,exists=false,path=repo?'curated/':'templates/') {
  const label=exists?'Already in Library.':'Saved in this browser.'
  dialog.close()
  if(location.pathname!==base+path) {
    location.assign(base+path+'#'+id)
    return
  }
  const filter=document.querySelector<HTMLInputElement>('#skill-search')
  if(filter){
    filter.value=''
    document.querySelector<HTMLButtonElement>('[data-filter="all"]')?.click()
  }
  history.replaceState(history.state,'',location.pathname+'#'+id)
  await render()
  message(label)
  focusEntry(id)
}

const inspect=repo?repositoryPicker({render,showSaved,slugFor,message}):null

async function fromFile():Promise<Workflow> {
  const selected=file?.files?.[0]
  if(!selected)throw Error('Choose a workflow JSON or full ZIP.')
  const imported=await parseFile(selected)
  if(imported.report)throw Error('Use Import workflow to review the migration first, then save the updated draft as a template.')
  return imported.workflow
}

async function saveTemplate() {
  const source=draft?.value?await loadWorkflow(draft.value):await fromFile()
  if(!source)throw Error('This draft is unavailable. Select another draft or a workflow file.')
  const name=title!.value.trim()
  if(!name)throw Error('Enter a template name.')
  if(['UI Design',...index.filter(r=>r[2]==='Template').map(r=>r[0])].some(t=>t.toLowerCase()===name.toLowerCase()))
    throw Error('This name belongs to a built-in template. Choose a different name.')
  const entry=await addTemplate(source,name)
  await showSaved(entry.id)
}

trigger.onclick=async()=>{
  if(busy)return
  if(inspect)return inspect()
  form.reset()
  status.hidden=error.hidden=true
  dialog.showModal()
  if(!draft||!file)return
  draft.length=1
  file.required=true
  get('#fileLabel').hidden=false
  try {
    const drafts=await listDrafts()
    for(const w of drafts)draft.add(new Option(w.title+' · r'+w.revision+' · '+w.id.slice(-6),w.id))
  }catch(e){message('Cannot list drafts. '+explain(e))}
}

if(draft&&file&&title){
  draft.onchange=()=>{
    file.required=!draft.value
    get('#fileLabel').hidden=!!draft.value
    file.value=''
    error.hidden=true
    title.value=draft.value?draft.selectedOptions[0].text.split(' · r')[0]+' copy':''
    title.value=title.value.slice(0,120)
  }
  file.onchange=async()=>{
    const candidate=file.files?.[0]
    error.hidden=true
    if(!candidate)return
    try {
      const source=await fromFile()
      if(file.files?.[0]===candidate&&!title.value)title.value=(source.title+' copy').slice(0,120)
    }catch(e){if(file.files?.[0]===candidate)message(explain(e))}
  }
}
if(!repo){
  form.onsubmit=async event=>{
    event.preventDefault()
    if(busy)return
    busy=submit.disabled=true
    error.hidden=true
    try {await saveTemplate()}
    catch(e){message(explain(e))}
    finally{busy=submit.disabled=false}
  }
  dialog.oncancel=e=>{if(busy)e.preventDefault()}
  for(const cancel of form.querySelectorAll<HTMLButtonElement>('.cancel-entry'))
    cancel.onclick=()=>{if(!busy)dialog.close()}
}

document.addEventListener('click',async e=>{
  const target=e.target instanceof Element?e.target.closest<HTMLButtonElement>('[data-inspect]'):null
  if(target&&inspect){inspect(target.dataset.inspect);return}
  const button=e.target instanceof Element?e.target.closest<HTMLButtonElement>('[data-local-action]'):null
  const article=button?.closest('article')
  if(!button||!article)return
  try {
    if(button.dataset.localAction==='download'){
      download(article.id+'.json',serialize(await readTemplate(article.id)))
    } else if(confirm('Remove “'+article.querySelector('strong')!.textContent+'” from this browser? Existing drafts will stay available.')){
      await removeEntry(article.id)
      if(location.hash==='#'+article.id)history.replaceState(history.state,'',location.pathname)
      await render()
      trigger.focus()
      message('Removed from this browser.')
    }
  } catch(e){message(explain(e))}
})
window.addEventListener('pageshow',()=>render().catch(e=>message(explain(e))))
trigger.disabled=false
