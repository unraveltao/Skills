import { cases, createPackage, decide, requireThat, serialize, slug, startRun } from '../../compose'
import { acceptImport, download, downloadMigration, loadMigration, parseFile } from '../../compose/browser'
import { explain, get, openEditor, visit } from '../navigation'
import { esc } from '../brand'
import { startEditor, type Session } from './session'
import { boards, bucket, header, shelf, type Selection } from './chrome'
import { btn, drawer, showError, toast } from './controls'
import { editRules } from './rules'
import { nestedView } from './graph'
import { Viewport, limit } from './viewport'
import { guide, policy, exporting, simulate, budgetValues } from './panels'
import { inspectNode, noteChange } from './inspect'
import { addForm, confirmRemoval, dependency, edges, groups, parseForm, rename, resource, titleForm } from './forms'
import { contextPanel, localReference } from './stage'

function editor(session:Session) {
  const state:Selection={board:0,selected:'',highlight:'',shelf:innerWidth>910,
    tab:0,tool:'cursor',expanded:new Set()}
  const d=get('#drawer')
  const rules=get<HTMLDialogElement>('#composeRules')
  const input=get<HTMLInputElement>('#uploader')
  const graph=new Viewport(session,state,move)
  const current=()=>session.data
  let trial=startRun(current().budget)
  let returnAction='menu'
  let keyboard=false

  function render(fit=true) {
    const w=current()
    state.selected=state.highlight=''
    state.tool='cursor'
    d.hidden=true
    d.replaceChildren()
    header(w,state)
    shelf(w,state)
    if(fit)graph.fit()
    else graph.draw()
    const url=new URL(location.href)
    if(state.board)url.searchParams.set('board',String(state.board))
    else url.searchParams.delete('board')
    history.replaceState(null,'',url)
  }

  function go(board:number) {
    requireThat(Number.isInteger(board)&&boards(current())[board],'This view is unavailable.')
    state.board=board
    if(innerWidth<=910)state.shelf=false
    render()
  }

  function restoreFocus(action:string) {
    if(!/^[a-z0-9:-]+$/.test(action))return
    const el=document.querySelector<HTMLElement>('#world [data-a="'+action+'"], header > .tools [data-a="'+action+'"],header .rightbar [data-a="'+action+'"],footer [data-a="'+action+'"]')
    if(el && el.getClientRects().length && !el.matches(':disabled'))el.focus({preventScroll:true})
    else get('[data-a=menu]').focus({preventScroll:true})
  }

  function close(fit=true) {
    const restore=!d.hidden
    state.highlight=state.selected=''
    d.hidden=true
    d.replaceChildren()
    bucket(current(),state)
    if(fit)graph.fit()
    else graph.draw()
    if(restore)restoreFocus(returnAction)
  }

  function showMenu(open:boolean) {
    get('.pop').hidden=!open
    get('[data-a=menu]').setAttribute('aria-expanded',String(open))
    if(open&&keyboard)get('.pop button').focus()
  }

  function step(id:string) {
    const n=current().graph.nodes.find(n=>n.id===id)
    requireThat(n,'This step is missing.')
    return n
  }

  function inspect(id:string,focusNote=false,noteId?:string) {
    const n=step(id)
    if(n.board!==state.board)go(n.board)
    if(state.shelf&&innerWidth<=910){state.shelf=false;shelf(current(),state)}
    const group=current().groups.find(g=>g.kind==='subflow'&&g.members.includes(id))
    if(group)state.expanded.add(group.id)
    state.selected=id
    state.tool='cursor'
    state.highlight=''
    graph.draw()
    bucket(current(),state)
    inspectNode(current(),n,noteId)
    if(focusNote)get('#memo').focus()
    else if(keyboard)get('#drawer [data-a=close]').focus({preventScroll:true})
    graph.exposeNode(id)
  }

  async function commit(...changes:unknown[]) {
    const changed=await session.apply(...changes)
    if(changed)trial=startRun(current().budget)
    render(false)
  }

  async function move(change:unknown) {
    try {await commit(change)}
    catch(error){graph.draw();showError(explain(error))}
  }

  function simulation() {
    if(current().profile==='ui-design'&&state.board!==3)go(3)
    if(state.shelf){state.shelf=false;shelf(current(),state)}
    state.selected=''
    state.highlight=trial.steps.at(-1)?.route??''
    simulate(current(),trial)
    graph.exposeTrial()
  }

  async function migrate(part?:'report'|'original') {
    const data=await loadMigration(current().id)
    requireThat(data?.report,'No migration details for this workflow.')
    if(part)return downloadMigration(data,part)
    drawer('Migration report','doc',`<p>Imported from ${esc(data.report.from)}. All gates remain pending. No evidence was transferred.</p>
      <div class="tint"><pre>${esc(JSON.stringify(data.report,null,2))}</pre></div>
      ${btn('original','Save original file','button block')}${btn('report','Save migration report','button block')}`,current().title)
  }

  async function dispatch(key:string) {
    const [action,id]=key.split(':')
    const w=current()
    if(session.pending)throw new Error('Wait for the current save to finish.')
    switch(action) {
      case 'home':return visit('home')
      case 'drafts':return visit('compose')
      case 'new':return openEditor('blank')
      case 'template':return openEditor('0')
      case 'rules':
      case 'modules':
      case 'blog':
        if(w.profile!=='ui-design')return policy(w)
        return editRules(w,{rules:0,modules:1,blog:2}[action],commit,inspect)
      case 'menu':return showMenu(get('.pop').hasAttribute('hidden'))
      case 'board':go(Number(id));if(keyboard)restoreFocus('menu');return
      case 'tab':
        state.tab=Number(id);shelf(w,state)
        if(keyboard)get('[data-a="tab:'+id+'"]').focus()
        return
      case 'shelf':
        state.shelf=!state.shelf;shelf(w,state);close()
        if(keyboard&&state.shelf)get('.shelf .tabs .on').focus()
        return
      case 'open':
      case 'annotate':return inspect(id,state.tool==='note'||action==='annotate')
      case 'close':return close()
      case 'fit':return graph.fit()
      case 'minus':
      case 'plus':return graph.magnify(action==='plus'?1.2:1/1.2)
      case 'cursor':
      case 'note':
      case 'hand':state.tool=action;close(false);return
      case 'undo':
      case 'redo': {
        if(await session.undo(action==='undo')){
          trial=startRun(current().budget)
          render(false)
          if(keyboard)restoreFocus(action)
        }
        return
      }
      case 'memo': {
        const note=w.annotations.find(a=>a.id===id)
        requireThat(note,'Unknown note.')
        return inspect(note.target,true,id)
      }
      case 'append':return inspect(id,true,'new')
      case 'savememo':
      case 'clear':
        await commit(noteChange(w,id,action==='clear'))
        graph.fit()
        toast('Updated note for '+step(id).name+'.')
        if(keyboard)restoreFocus('open:'+id)
        return
      case 'sim':return simulation()
      case 'case':
        requireThat(Object.hasOwn(cases,id),'Unknown simulation outcome.')
        decide(trial,id as keyof typeof cases);simulation()
        if(keyboard)get(trial.ended?'[data-a=restart]':'[data-a="case:'+id+'"]').focus()
        return
      case 'restart':trial=startRun(w.budget);return simulation()
      case 'set':
        await commit({op:'budget',value:budgetValues()})
        trial=startRun(current().budget)
        simulation()
        toast('Budget updated')
        return
      case 'info':return guide(w)
      case 'export':return exporting(w)
      case 'json':return download(slug(w)+'.workflow.json',serialize(w))
      case 'light':
      case 'pack': {
        const mode=action==='light'?'light':'full'
        return download(slug(w)+'-'+mode+'.zip',createPackage(w,mode),'application/zip')
      }
      case 'import':return input.click()
      case 'migration':return migrate()
      case 'original':
      case 'report':return migrate(action)
      case 'title':return titleForm(w,!!(await loadMigration(w.id)))
      case 'add':return addForm(w,state.board,id)
      case 'rename':return rename(w,step(id))
      case 'remove':return confirmRemoval(step(id))
      case 'resource':return resource(w,step(id))
      case 'unref':return commit({op:'remove-resource',id})
      case 'dependency':return dependency(w,step(id))
      case 'decline':{
        const proposal=w.dependencies.find(item=>item.id===id&&item.state==='proposed')
        requireThat(proposal,'This proposal is no longer pending.')
        return commit({op:'dependency',...proposal,state:'declined'})
      }
      case 'forget':return commit({op:'remove-dependency',id})
      case 'pin':return localReference(w,step(id).id,commit)
      case 'match':{
        const reference=w.resources.find(item=>item.id===id)
        requireThat(reference,'Reference unavailable.')
        return localReference(w,reference.target,commit,reference)
      }
      case 'stage':return contextPanel(w,Number(id),()=>current()===w)
      case 'edges':return edges(w,state.board,id)
      case 'groups':return groups(w,state.board)
      case 'group': {
        const group=w.groups.find(g=>g.id===id)
        requireThat(group,'Group unavailable.')
        const board=step(group.members[0]).board
        if(board!==state.board)go(board)
        return groups(w,board,group)
      }
      case 'ungroup':await commit({op:'ungroup',id});state.expanded.delete(id);return
      case 'toggle':
        if(state.expanded.has(id))state.expanded.delete(id)
        else state.expanded.add(id)
        close(false)
        if(keyboard)restoreFocus(key)
        return
      case 'submit':
      case 'disconnect': {
        const edits=parseForm(w,state.board,action==='disconnect')
        await commit(...edits)
        toast('Saved · Revision '+current().revision)
        if(keyboard)restoreFocus('menu')
        return
      }
      default:throw new Error('Unknown command.')
    }
  }

  async function act(key:string) {
    const previous=d.firstElementChild
    try {
      await dispatch(key)
      if(keyboard&&!d.hidden&&d.firstElementChild!==previous&&!d.contains(document.activeElement)&&!rules.open)
        get('#drawer [data-a=close]').focus({preventScroll:true})
    }catch(error){showError(explain(error))}
  }

  input.onchange=async()=>{
    const file=input.files?.[0]
    input.value=''
    if(!file)return
    try {
      const parsed=await parseFile(file)
      const w=await acceptImport(parsed)
      openEditor(parsed.report?'migration':'resume',w.id)
    }catch(error){showError(explain(error))}
  }

  let recent={id:'',time:0}
  document.addEventListener('input',e=>{
    if(e.target instanceof HTMLInputElement && e.target.matches('.shelf input'))bucket(current(),state)
  })
  document.addEventListener('submit',e=>{
    if(e.target instanceof HTMLFormElement&&e.target.matches('[data-edit]')){
      e.preventDefault()
      void act('submit')
    }
  })
  document.addEventListener('click',e=>{
    const target=e.target
    if(rules.open||!(target instanceof Element))return
    keyboard=e.detail===0
    const el=target.closest<HTMLElement>('[data-a]')
    const key=el?.dataset.a
    if(key!=='menu')showMenu(false)
    if(!key){
      if(target.closest('#canvas'))close(false)
      return
    }
    if(!d.contains(el))returnAction=el?.closest('.pop')?'menu':key
    const id=el?.dataset.id,time=performance.now()
    if(id&&!keyboard){
      const board=nestedView(current(),id)
      if(board!==undefined&&recent.id===id&&time-recent.time<485){
        recent.id=''
        void act('board:'+board)
        return
      }
    }
    recent={id:id??'',time}
    void act(key)
  })
  document.addEventListener('keydown',async e=>{
    if(rules.open||!(e.target instanceof HTMLElement))return
    keyboard=true
    const pop=get('.pop')
    if(e.key==='Escape'){
      if(!pop.hidden){showMenu(false);restoreFocus('menu');return}
      if(!d.hidden){state.tool='cursor';close(false);return}
      if(state.shelf&&innerWidth<=910){state.shelf=false;shelf(current(),state);graph.fit();restoreFocus('shelf');return}
      state.tool='cursor';graph.controls();return
    }
    if(e.key==='Tab') {
      const panel=!pop.hidden?pop:!d.hidden?d:state.shelf&&innerWidth<=910?get('.shelf'):null
      if(panel) {
        const focusable=[...panel.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]')]
          .filter(el=>el.getClientRects().length)
        const first=focusable[0],last=focusable.at(-1)
        if(!panel.contains(e.target)||e.shiftKey&&e.target===first||!e.shiftKey&&e.target===last){
          e.preventDefault()
          ;(e.shiftKey?last:first)?.focus()
        }
      }
      return
    }
    if(e.target.matches('input,textarea,select')||e.altKey)return
    const key=e.key.toLowerCase()
    if(e.ctrlKey||e.metaKey){
      if(key==='z'||key==='y'){
        e.preventDefault()
        await act(e.shiftKey||key==='y'?'redo':'undo')
      }
      return
    }
    if(key==='v'||key==='n'||key==='h')return act({v:'cursor',n:'note',h:'hand'}[key])
    const id=e.target.dataset.id
    if(id&&key.startsWith('arrow')){
      e.preventDefault()
      const {x,y}=current().layout[id]
      const next=limit(x+(key==='arrowleft'?-5:key==='arrowright'?5:0),y+(key==='arrowup'?-5:key==='arrowdown'?5:0))
      await move({op:'move',id,...next})
      restoreFocus('open:'+id)
    }
  })
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
  window.addEventListener('resize',()=>{
    if(innerWidth<=910&&state.shelf){state.shelf=false;shelf(current(),state)}
    if(!d.hidden&&d.querySelector('#decision'))graph.exposeTrial()
    else graph.fit()
  })
  return function launch(view:string|null,board:number) {
    state.board=Number.isInteger(board)&&boards(current())[board]?board:0
    render()
    if(!view||view==='blank'||view==='resume')return
    if(/^[0-3]$/.test(view))go(Number(view))
    else if(['rules','modules','blog','sim','export','migration'].includes(view))void act(view)
    else if(current().graph.nodes.some(n=>n.id===view))inspect(view)
    else toast('This view is unavailable. Open Files and views to choose a board.')
  }
}

async function start() {
  const url=new URL(location.href)
  const board=Number(url.searchParams.get('board'))
  const {session,view}=await startEditor(url)
  editor(session)(view,board)
}

start().catch(error=>{
  get('#app').hidden=true
  get('#fatal p').textContent=explain(error)
  get('#fatal').hidden=false
})
