import { defaultRules, levels, mode, scopes, sources, type Workflow, type Check, type Level, type Scope } from '../../compose'
import { download } from '../../compose/browser'
import { esc, ico, mark } from '../brand'
import { get, explain } from '../navigation'
import copy from '../rule-copy.json'
import example from '../blog-example.json'
import { counts, included, toast } from './controls'

const choices=Object.keys(levels) as Level[]
const contexts=Object.keys(scopes) as Scope[]
const triggers={always:'',async:'Async actions',search:'Search',motion:'Motion'}
const fixed=new Set(defaultRules().filter(r=>r.level==='required').map(r=>r.id))

export function description(rule:Check) {
  return Object.hasOwn(copy,rule.id)?copy[rule.id as keyof typeof copy]:rule.body
}

function options(keys:string[],chosen:string) {
  return keys.map((label,k)=>`<option value="${k}" ${label===chosen?'selected':''}>${esc(label)}</option>`).join('')
}

function ruleItem(w:Workflow,r:Check) {
  const i=choices.indexOf(r.level),off=mode(w.conditions.scope,r)==='na'
  const name=w.graph.nodes.find(n=>n.id===r.target)!.name
  const when=triggers[r.condition]
  const level=fixed.has(r.id)
    ? `<span class="level lv0" title="Required by this template">${ico('lock',13)} Required</span>`
    : `<select class="level lv${i}" data-rule="${r.id}" aria-label="${esc(r.title)}">${options(Object.values(levels),levels[r.level])}</select>`
  return `<article class="ruleItem ${r.level==='omit'||off?'faded':''}" data-check="${r.id}">
    <strong>${esc(r.title)}</strong><p>${esc(description(r))}</p>${when?'<small class="why">'+(off?'Not applicable · ':'When present · ')+when+'</small>':''}
    <div class="ruleLine"><span>${ico('flow',13)} ${esc(name)}</span>${level}</div></article>`
}

function columns(w:Workflow) {
  return sources.map((name,k)=>`<section>
    <div class="sourceName" title="Local example. No external Skill is installed."><i style="color:${['#b65f39','#3d65a2','#34383e'][k]}">${ico(['spark','layout','check'][k],20)}</i>${esc(name)}</div>
    <div class="under">${['Art direction','Interaction','Inspection'][k]}</div>
    ${w.rules.filter(r=>r.source===name).map(r=>ruleItem(w,r)).join('')}</section>`).join('')
}

function modules(w:Workflow) {
  const buttons=w.modules.map(m=>{
    const n=w.graph.nodes.find(n=>n.id===m.target)!
    return `<button data-jump="${n.id}">${mark(n.icon,22)}<span><b>${esc(m.title)}</b><small>${n.stage===1?'Design':'Delivery'} review · ${m.level==='advisory'?'Advisory':'Core'}</small></span>${ico('right',16)}</button>`
  })
  return `<div class="modIntro"><strong>Core modules</strong><p>These checks travel with UI Design. Open a module to inspect its instructions. Any unapplied edits will be discarded.</p></div><div class="modList">${buttons.join('')}</div><div class="modIntro"><strong>Approval gates</strong><p>Requirements, design and delivery each need owner approval. Changing the additional rules cannot approve a gate.</p></div>`
}

// This is a bundled read-only example. Imported documents never supply HTML or links here.
function post(md:string,i:number) {
  const title=md.split('name: ')[1].split('\n')[0],summary=md.split('summary: "')[1].split('"')[0]
  const body=md.split('---')[2].split('## Explore')[0].trim().split('\n\n')
    .map(v=>v.startsWith('## ')?'<b>'+esc(v.slice(3))+'</b>':'<p>'+esc(v)+'</p>').join('')
  const links=Array.from(md.matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g),
    m=>'<a href="'+esc(m[2])+'" rel="noopener" target="_blank">'+esc(m[1])+'</a>').join('')
  return `<section class="post ${i?'updated':''}"><small>${i?'Proposed':'Current source'}</small><h2>${esc(title)}</h2><p>${esc(summary)}</p><hr>${body}<b>Explore</b><div class="blogLinks">${links}</div></section>`
}

function blog(w:Workflow) {
  const waiting=w.rules.filter(r=>mode(w.conditions.scope,r)==='na')
  const names=(list:Check[])=>list.map(r=>esc(r.title)).join(' · ')
  return `<div class="blogHead"><b>Projects / Skills</b><p>Draft copy for the personal blog. Compare the text before applying a local patch. The live site stays unchanged.</p></div>
    <div class="blogGrid">${[example.previous,example.proposed].map(post).join('')}</div>
    <div class="blogHead"><b>Planned checks · ${scopes[w.conditions.scope]}</b><p>${names(included(w))}</p>${waiting.length?'<p>Not applicable · '+names(waiting)+'</p>':''}<p>This only previews rule selection. No checks have run on the blog.</p><button class="button" data-patch>${ico('download',16)}Download patch</button></div>`
}

export function editRules(current:Workflow,initial:number,save:(change:unknown)=>Promise<void>,inspect:(id:string)=>void) {
  const popup=get<HTMLDialogElement>('#composeRules')
  const draft=structuredClone(current)
  let area=initial,applying=false
  if(initial===2)draft.conditions.scope='project'
  function draw(focus?:string,preserveScroll=false) {
    const top=preserveScroll?popup.querySelector('.ruleBody')?.scrollTop:0
    popup.innerHTML=`<div class="rulesWrap"><div class="ruleHead"><div><small>UI Design &nbsp; / &nbsp; Workflow settings</small><h2>Compose rules</h2></div><button class="button" data-cancel>Cancel</button></div>
      <div class="ruleNav"><div>${['Rules','Modules','Blog example'].map((name,k)=>`<button aria-pressed="${area===k}" data-tab="${k}">${name}</button>`).join('')}</div>
      <label>Scope <select aria-label="Scope" data-scope>${options(Object.values(scopes),scopes[draft.conditions.scope])}</select></label></div>
      <div class="ruleBody"><div class="${['ruleGrid','mod','blog'][area]}">${[columns,modules,blog][area](draft)}</div></div>
      <div class="ruleFoot"><div><strong id="tally" aria-live="polite">${counts(draft)}</strong><small>Additional rules only. All three approval gates stay in place.</small><small hidden class="error" role="alert" tabindex="-1"></small></div><div class="rbtn"><button class="button" data-reset>Reset</button><button class="button hot" data-apply>Apply to workflow</button></div></div></div>`
    if(top)get('.ruleBody').scrollTop=top
    if(focus)get(focus).focus({preventScroll:true})
  }
  popup.onchange=e=>{
    const control=e.target
    if(!(control instanceof HTMLSelectElement)||applying)return
    const id=control.dataset.rule
    if(id){
      const rule=draft.rules.find(r=>r.id===id)
      if(!rule||fixed.has(id))return
      rule.level=choices[Number(control.value)]
      draw('[data-rule="'+id+'"]',true)
    }else if(control.hasAttribute('data-scope')){
      draft.conditions.scope=contexts[Number(control.value)]
      draw('[data-scope]')
    }
  }
  popup.oncancel=e=>{if(applying)e.preventDefault()}
  popup.onclick=async e=>{
    e.stopPropagation()
    const el=e.target instanceof Element?e.target.closest('button'):null
    if(!el||applying)return
    const {tab,jump}=el.dataset
    if(el.hasAttribute('data-cancel'))popup.close()
    else if(tab){area=Number(tab);draw('[data-tab="'+tab+'"]')}
    else if(jump){popup.close();inspect(jump)}
    else if(el.hasAttribute('data-patch'))download('Unravel-Skills-Blog.patch',example.patch,'text/plain')
    else if(el.hasAttribute('data-reset')){
      draft.conditions.scope='full'
      draft.rules=defaultRules()
      draw('[data-reset]')
    }else if(el.hasAttribute('data-apply')){
      applying=true
      try {
        const levels=Object.fromEntries(draft.rules.map(r=>[r.id,r.level]))
        await save({op:'rules',scope:draft.conditions.scope,choices:levels})
        popup.close()
        get('[data-a=rules]').focus({preventScroll:true})
        toast('Applied · '+counts(draft))
      } catch(error) {
        const msg=get('#composeRules .error')
        msg.textContent=explain(error)
        msg.hidden=false
        msg.focus()
      } finally {applying=false}
    }
  }
  draw()
  popup.showModal()
}
