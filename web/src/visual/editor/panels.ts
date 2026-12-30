import { cases, gateIds, scopes, slug, type Workflow, type startRun } from '../../compose'
import { esc } from '../brand'
import { get } from '../navigation'
import { boards } from './chrome'
import { btn, counts, drawer, linkButton, viewIcons } from './controls'

const fields={rounds:'Max rounds',stale:'Stalled rounds',repeat:'Repeated errors',pivots:'Strategy changes',time:'Time limit (min)',tokens:'Token limit'} as const
type BudgetKey=keyof typeof fields
const keys=Object.keys(fields) as BudgetKey[]

export function budgetValues() {
  const values:Partial<Workflow['budget']>={}
  for(const key of keys) {
    const input=get<HTMLInputElement>('#'+key)
    const min=['pivots','time','tokens'].includes(key)?0:1
    if(!/^\d{1,9}$/.test(input.value.trim())||Number(input.value)<min){
      input.focus()
      throw new Error(fields[key]+' must be a whole number of at least '+min+'.')
    }
    values[key]=Number(input.value)
  }
  return values
}

export function simulate(w:Workflow,run:ReturnType<typeof startRun>) {
  const last=run.steps.at(-1)
  const title=(step:typeof run.steps[number])=>esc(w.graph.nodes.find(n=>n.id===step.route)?.name??step.action)
  const scenes=Object.entries(cases).map(([k,name])=>`<button data-a="case:${k}" ${run.ended?'disabled':''} class="${k===last?.type?'chosen':''}">${name}</button>`)
  const log=run.steps.slice(-5).reverse().map(x=>`<div class="logline">V${x.round}<b>${cases[x.type]}</b>→ ${title(x)}</div>`)
  const inputs=keys.map(k=>`<div><label for="${k}">${fields[k]}</label><input type="text" inputmode="numeric" id="${k}" value="${w.budget[k]}"></div>`)
  drawer('Iteration controller','loop',`<p>Choose a result to simulate one round. These runs do not change real approvals.</p><div class="spread"><b>Round ${run.round} of ${w.budget.rounds}</b><span class="sub">Switches ${run.pivots} / ${w.budget.pivots}</span></div>
    <div class="scenes">${scenes.join('')}</div>
    <div class="tint result" id="decision" aria-live="polite">${last?`<strong>${title(last)}</strong>${esc(last.why)}`:'Try Partial progress, then Regression, then Repeated error twice. Watch when the strategy changes.'}</div>
    <div class="spread"><span class="sub">Simulation history</span>${btn('restart','Reset','link')}</div>${log.join('')}
    <hr><b>Iteration budget</b><div class="grid2">${inputs.join('')}</div><p class="sub">Set time or tokens to 0 to defer the limit to the project. Confirm limits before a live run. Simulation is free.</p><div class="sub" id="error"></div>${btn('set','Apply budget and reset','button block')}`,'Single loop · Shared budget')
}

export function exporting(w:Workflow) {
  drawer('Export Skill draft','download',`<div class="tint">${scopes[w.conditions.scope]}<br>${counts(w)}</div>${btn('rules','Review composition','button block')}<p>Save the workflow instructions, dependencies, node notes and budget. All three gates remain pending. Simulation history stays out of the export.</p><div class="tint" title="Main files. The full package also includes LICENSE and references/provenance.json.">${slug(w)}/<br>&emsp;SKILL.md<br>&emsp;references/flow.md<br>&emsp;references/rules.md<br>&emsp;references/dependencies.md<br>&emsp;workflow.json</div><p>The package excludes external Skills, credentials, live validators and authorization. Reopen the JSON file in this canvas to continue editing.</p>${btn('pack','Download Skill ZIP','button hot block')}${btn('json','Save workflow JSON','button block')}`,w.title)
}

export function guide(w:Workflow) {
  drawer('Review guide','book',`<p>This canvas shows how the composite Skill works. It does not start a project, call external tools or grant approvals.</p><h4>Explore the workflow</h4>
    <p>Click a node or lock to inspect it. Double-click a grouped node or click its layers icon to open the next level. Select a node in Layers to find it on the canvas.</p>
    ${boards(w).map((b,i)=>linkButton('board:'+i,viewIcons[i],b[0])).join('')}
    <h4>Edit the draft</h4><p>Use Files and views to add a step, edit connections or group steps. Required dependencies cannot be removed. Drag nodes or move a focused node with the arrow keys. Choose the pencil to attach notes or the hand to pan. A locked note or reference cannot be changed, even by undo.</p>
    <p>Save a JSON file or full ZIP to reopen the draft. The light ZIP is for reading only. Both packages include the license. The full ZIP also includes references/provenance.json.</p>
    <h4>Execution requirements</h4><p>The host environment must provide models, tools, independent checks and access controls. The files alone cannot enforce external approvals. External source labels identify examples. They do not indicate installed tools.</p>`,w.title)
}

export function policy(w:Workflow) {
  const checks=w.modules.concat(w.rules)
  drawer('Compose rules','settings',`<p>${w.profile==='blank'?'This editable workflow uses the three owner approvals. It has no additional UI Design checks.':'This migrated workflow keeps its original check set.'}</p>
    ${checks.map(c=>linkButton('open:'+c.target,'check',c.title)).join('')}
    <h4>Approval gates</h4>${gateIds.map(id=>linkButton('open:'+id,'lock',w.graph.nodes.find(n=>n.id===id)!.name)).join('')}
    <p>Every owner review stays pending. No imported approval authorizes delivery.</p>`,w.title)
}
