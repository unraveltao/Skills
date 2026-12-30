import { esc } from './brand'
import { get, explain } from './navigation'
import { repositoryLink, getDetails, getSkills, sourceLink, type Details, type Repository, type Candidate } from './github'
import { personalEntries, saveRepository, saveSkills } from './personal'

export function facts(info:Details) {
  return '<p class="github-details sub" title="Retrieved '+esc(new Date(info.checkedAt).toLocaleString())+'">★ '+info.stars.toLocaleString('en-US')+' stars · License: '+esc(info.license)+'</p>'
    +'<p class="github-details muted">'+esc(info.description||'No description provided.')+'</p>'
}

interface Callbacks {
  render:()=>Promise<void>
  showSaved:(id:string,exists?:boolean,path?:string)=>Promise<void>
  slugFor:(repo:Repository)=>string|undefined
  message:(text:string)=>void
}

export function repositoryPicker({render,showSaved,slugFor,message}:Callbacks) {
  const dialog=get<HTMLDialogElement>('#entryDialog')
  const form=get<HTMLFormElement>('#entryForm')
  const input=get<HTMLInputElement>('#repositoryUrl')
  const local=get<HTMLInputElement>('#offlineLink')
  const summary=get('#repoSummary'),status=get('#scanStatus'),picker=get('#skillPicker')
  const choices=get('#choices'),filter=get<HTMLInputElement>('#searchCandidates')
  const submit=get<HTMLButtonElement>('#entryForm [type=submit]')
  const cancel=get<HTMLButtonElement>('#entryForm .actions .cancel-entry')
  const more=get<HTMLButtonElement>('#moreMatches')
  const selected=new Set<string>()
  const pageSize=50
  let limit=pageSize
  let items:Candidate[]=[]
  let matches:Candidate[]=[]
  let saved=new Set<string>()
  let found:{repo:Repository,info:Details,id:string}|undefined
  let controller:AbortController|undefined
  let writing=false

  function reset() {
    controller?.abort()
    controller=undefined
    found=undefined
    selected.clear()
    items=matches=[]
    limit=pageSize
    filter.value=''
    picker.hidden=summary.hidden=status.hidden=true
    choices.replaceChildren()
    message('')
    submit.disabled=false
    submit.textContent=local.checked?'Save link':'Find skills'
    cancel.textContent='Cancel'
  }

  function count() {
    get('#selectMatches').textContent=filter.value.trim()?'Select matches':'Select all'
    get('#pickedCount').textContent=selected.size+' selected · Source links only. No installation.'
    submit.textContent=selected.size?'Add to Library ('+selected.size+')':'View repository'
    get<HTMLButtonElement>('#clearMatches').disabled=!selected.size
    get<HTMLButtonElement>('#selectMatches').disabled=!matches.some(item=>!saved.has(item.key))
  }

  function draw() {
    if(!found)return
    const {repo,info}=found
    const query=filter.value.trim().toLowerCase()
    matches=items.filter(item=>item.path.toLowerCase().includes(query)||item.title.toLowerCase().includes(query))
    const visible=matches.slice(0,limit)
    choices.innerHTML=visible.map((item,i)=>{
      const exists=saved.has(item.key)
      const url=sourceLink(repo,info.branch,item.path)
      return `<label>
        <input type="checkbox" value="${i}" ${exists?'checked disabled':selected.has(item.path)?'checked':''}/>
        <span>${esc(item.title)}${exists?' · Saved':''}<small>${esc(item.path)}</small></span>
        <a href="${esc(url)}" aria-label="View ${esc(item.path)} on GitHub" target="_blank" rel="noopener noreferrer">↗</a>
      </label>`
    }).join('')||'<p class="sub">No matching skills.</p>'
    more.hidden=matches.length<=limit
    get('#skillTotal').textContent=query?matches.length+' of '+items.length:items.length+(items.length===1?' skill':' skills')
    count()
  }

  choices.onchange=event=>{
    const box=event.target
    if(!(box instanceof HTMLInputElement))return
    const path=matches[Number(box.value)].path
    if(box.checked)selected.add(path)
    else selected.delete(path)
    count()
  }
  filter.oninput=()=>{limit=pageSize;choices.scrollTop=0;draw()}
  more.onclick=()=>{limit+=pageSize;draw()}
  get('#clearMatches').onclick=()=>{selected.clear();draw()}
  get('#selectMatches').onclick=()=>{
    for(const item of matches)if(!saved.has(item.key))selected.add(item.path)
    draw()
  }

  async function lookup(repo:Repository) {
    reset()
    const operation=controller=new AbortController()
    const {signal}=operation
    submit.disabled=true
    status.hidden=false
    status.textContent='Reading GitHub repository…'
    try {
      const info=await getDetails(repo,signal)
      signal.throwIfAborted()
      const entry=await saveRepository(repo,info)
      signal.throwIfAborted()
      summary.hidden=false
      summary.innerHTML=`<a class="source-url" href="${esc(repo.url)}" target="_blank" rel="noopener noreferrer">${esc(repo.title)} ↗</a>`+facts(info)
      cancel.textContent='Close'
      status.textContent='Repository saved. Looking for SKILL.md on '+info.branch+'…'
      await render()
      signal.throwIfAborted()
      const tree=await getSkills(repo,info,signal)
      if(tree.licenseUrl){
        const link=document.createElement('a')
        link.className='source-url'
        link.href=tree.licenseUrl
        link.rel='noopener noreferrer'
        link.target='_blank'
        link.textContent=tree.licenseFile+' ↗'
        summary.append(link)
      }
      const entries=await personalEntries()
      signal.throwIfAborted()
      saved=new Set(entries.map(e=>e.key))
      found={repo,info,id:slugFor(repo)??entry.id}
      items=tree.items
      status.textContent=tree.truncated?'Partial results. The full file tree was unavailable.':
        items.length?'Saved locally. Select skills from '+info.branch+'.':'Repository saved. No SKILL.md found on '+info.branch+'.'
      picker.hidden=!items.length
      draw()
    }catch(e){
      if(signal.aborted)return
      status.textContent=summary.hidden?'Check the address or choose “Save link only”.':'Repository saved. Skill list unavailable.'
      message(explain(e))
      submit.textContent='Retry'
    }finally{
      if(!signal.aborted)submit.disabled=false
    }
  }

  async function act() {
    if(writing||submit.disabled)return
    const repo=repositoryLink(input.value)
    if(!local.checked&&!found)return lookup(repo)
    writing=true
    submit.disabled=local.disabled=input.disabled=true
    try {
      if(local.checked){
        const existing=slugFor(repo)??(await personalEntries()).find(e=>e.key===repo.key)?.id
        const id=existing??(await saveRepository(repo)).id
        await showSaved(id,!!existing)
      }else if(found&&found.repo.key===repo.key){
        const entries=await saveSkills(repo,found.info.branch,[...selected])
        if(entries.length)await showSaved(entries[0].id,false,'library/')
        else await showSaved(found.id,true)
      }
    }finally{
      writing=false
      submit.disabled=local.disabled=input.disabled=false
    }
  }

  form.onsubmit=event=>{event.preventDefault();act().catch(e=>message(explain(e)))}
  input.oninput=reset
  local.onchange=reset
  input.onpaste=event=>{
    const text=event.clipboardData?.getData('text/plain')?.trim()
    if(!text)return
    event.preventDefault()
    reset()
    if(/[\r\n]/.test(text)){message('Paste one link at a time.');return}
    input.value=text
    form.requestSubmit()
  }
  dialog.oncancel=e=>{if(writing)e.preventDefault()}
  dialog.addEventListener('close',()=>{if(!dialog.open)controller?.abort()})
  for(const button of form.querySelectorAll<HTMLButtonElement>('.cancel-entry'))
    button.onclick=()=>{if(!writing){controller?.abort();dialog.close()}}
  return (url?:string)=>{
    form.reset()
    dialog.showModal()
    reset()
    if(url){input.value=url;form.requestSubmit()}
  }
}
