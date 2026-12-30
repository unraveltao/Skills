import { type Workflow, type Step, type Annotation, isGate, levels, views, requireThat } from '../../compose'
import { esc, ico } from '../brand'
import { get } from '../navigation'
import { btn, drawer, included, linkButton } from './controls'
import { description } from './rules'
import { nestedView } from './graph'

function notePanel(note:Annotation|undefined,id:string) {
  const locked=note?.locked
  const buttons=locked?'<p class="sub">Locked · This note must be preserved.</p>':
    `<label class="optionLine"><input id="memoLock" type="checkbox">Lock note</label><p class="sub">Locking is permanent for this workflow, including undo.</p>
    <div class="btnrow">${btn('savememo:'+id,'Save note','button hot')}${btn('clear:'+id,'Clear')}</div>`
  return `<hr><label for="memo">Node note · ${id}</label>
    <textarea id="memo" data-key="${note?.id??''}" maxlength="2000" placeholder="What should stay the same?" ${locked?'readonly':''}>${esc(note?.text??'')}</textarea>${buttons}`
}

export function noteChange(w:Workflow,target:string,clear:boolean) {
  const input=get<HTMLTextAreaElement>('#memo')
  const id=input.dataset.key
  const previous=w.annotations.find(n=>n.id===id&&n.target===target)
  requireThat(!previous?.locked,'A locked note cannot be edited.')
  const text=input.value.trim()
  if(clear||!text){
    requireThat(previous,'Enter a note before saving.')
    return {op:'remove-note',id:previous.id}
  }
  const locked=get<HTMLInputElement>('#memoLock').checked
  const prefix='Request changes:'
  if(locked && isGate(target) && text.startsWith(prefix)){
    requireThat(!previous,'Use Add another note to preserve the previous review.')
    return {op:'request-changes',id:'note-'+crypto.randomUUID(),target,text:text.slice(prefix.length).trim()}
  }
  return {op:'note',id:previous?.id??'note-'+crypto.randomUUID(),target,text,locked}
}

export function inspectNode(w:Workflow,n:Step,noteId?:string) {
  const {id}=n
  const links=w.graph.edges.filter(([a])=>a===id).map(([,b])=>w.graph.nodes.find(next=>next.id===b)!)
  const target=nestedView(w,id)
  const rules=included(w).filter(r=>r.target===id)
  const modules=w.modules.filter(m=>m.target===id)
  const notes=w.annotations.filter(c=>c.target===id)
  const current=noteId==='new'?undefined:(notes.find(c=>c.id===noteId)??notes[0])
  const assets=w.resources.filter(r=>r.target===id)
  const dependencies=w.dependencies.filter(item=>item.target===id)
  const group=w.groups.find(g=>g.members.includes(id))
  const custom=id.startsWith('step-')
  drawer(n.name,n.icon,`<p>${esc(n.detail)}</p>${rules.length?'<h4>Additional rules</h4>'+
      rules.map(r=>`<p><b>${esc(r.title)} · ${r.label}</b><br>${esc(description(r))}</p>`).join('')+btn('rules','Compose rules','button block'):''}
    <h4>${isGate(id)?'Approval criteria':'Output'}</h4><p>${esc(n.out)}</p>
    ${isGate(id)?'<div class="tint amber">Owner approval required · Pending<br>Previewing, simulating and exporting cannot grant approval.</div>':''}
    ${target===undefined?'':btn('board:'+target,(target>n.board?'Open':'Back to')+' · '+esc(views[target][0])+ico('arrow',15),'button hot block')}
    ${['decide','control','build'].includes(id)?btn('sim','Configure and simulate','button block'):''}
    ${id==='proof'?'<div class="tint">PASS · Verified<br>FAIL · Requirement failed<br>UNKNOWN · Missing evidence<br>BLOCKED · Unmet prerequisite</div>':''}
    ${notePanel(current,id)}
    ${notes.filter(c=>c!==current).map(c=>linkButton('memo:'+c.id,c.locked?'lock':'pen',c.text.slice(0,55))).join('')}
    ${current?btn('append:'+id,'Add another note','button block'):''}
    ${links.length?'<h4>Next steps</h4>'+links.map(b=>linkButton('open:'+b.id,b.icon,b.name)).join(''):''}
    <hr><h4>Workflow</h4>
    ${custom?btn('rename:'+id,'Edit step','button block'):''}
    ${btn('add:'+id,'Add step after this','button block')}${btn('edges:'+id,'Edit connections','button block')}
    ${!isGate(id)?btn(group?'group:'+group.id:'groups',group?'Edit group':'Groups & subflows','button block'):''}
    ${custom?btn('remove:'+id,'Remove step','button block danger'):''}
    <h4>References</h4>${assets.map(r=>`<div class="tint">${esc(r.locator)}<br>${esc(r.version)} · ${esc(r.license)}<br>
      ${r.locked?'Locked':btn('unref:'+r.id,'Remove reference','link')}
      ${r.version.startsWith('sha256:')?btn('match:'+r.id,'Check a local file','link'):''}</div>`).join('')}
    ${btn('resource:'+id,'Add reference','button block')}
    ${btn('pin:'+id,'Pin a local reference','button block')}
    <h4>Components</h4>${dependencies.map(d=>`<div class="tint"><b>${d.state==='proposed'?'Pending owner review':'Declined'}</b>
      <br>${esc(d.source)} · ${esc(d.version)} · ${esc(d.license)}<br>Permissions · ${esc(d.permissions)}
      <br>Alternative · ${esc(d.alternative)}
      ${d.state==='proposed'?btn('decline:'+d.id,'Decline proposal','link'):btn('forget:'+d.id,'Remove declined proposal','link')}</div>`).join('')}
    ${btn('dependency:'+id,'Propose a component','button block')}
    ${btn('stage:'+n.stage,'Inspect stage context','button block')}
    ${modules.map(m=>`<h4>${esc(m.title)} · ${levels[m.level]}</h4><p>${esc(m.body)}</p>`).join('')}`,n.sub)
}
