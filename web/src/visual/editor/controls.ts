import { esc, ico, mark } from '../brand'
import { get } from '../navigation'
import { type Workflow, mode, levels, tally } from '../../compose'

export const btn=(action:string,html:string,cls='button',label='')=>
  `<button type="button" data-a="${esc(action)}" class="${cls}" ${label?`aria-label="${esc(label)}" title="${esc(label)}"`:''}>${html}</button>`
export const tip=(action:string,icon:string,label:string,cls='')=>btn(action,ico(icon,18),'tool '+cls,label)
export const linkButton=(action:string,icon:string,title:string)=>btn(action,mark(icon,18)+esc(title)+ico('right',15),'listrow')
export const section=(title:string,items:string[])=>`<div class="partitle">${esc(title)}<small>${items.length}</small></div>`+items.join('')
export const viewIcons=['flow','spark','grid','loop']
export const included=(w:Workflow)=>w.rules.flatMap(r=>{
  const actual=mode(w.conditions.scope,r)
  return actual==='omit'||actual==='na'?[]:[{...r,label:levels[actual]}]
})

export function counts(w:Workflow){
  const [must,advice,omit,na]=tally(w)
  return must+' Required   ·   '+advice+' Advisory   ·   '+omit+' Omitted'+(na?'   ·   '+na+' Not applicable':'')
}

let timer:number
export function toast(text:string) {
  const element=get('#toast')
  element.textContent=text
  element.hidden=false
  clearTimeout(timer)
  timer=window.setTimeout(()=>element.hidden=true,3200)
}

export function drawer(title:string,icon:string,body:string,sub='UI Design') {
  const d=get('#drawer')
  d.innerHTML=`<div class="row lead">${mark(icon,24)}<div><b>${esc(title)}</b><div class="sub">${esc(sub)}</div></div>${btn('close',ico('close'),'icon','Close')}</div>${body}<p hidden role="alert" id="drawerError" tabindex="-1"></p>`
  d.hidden=false
  d.setAttribute('aria-label',title)
  d.scrollTop=0
}

export function showError(reason:string) {
  const field=document.querySelector<HTMLElement>('#drawer:not([hidden]) #drawerError, #composeRules[open] .error')
  if(field){
    field.hidden=false
    field.textContent=reason
    field.focus()
  } else toast(reason)
}
