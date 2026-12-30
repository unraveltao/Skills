import { readTemplate } from '../personal'
import { base } from '../navigation'
import { createWorkflow, validate, identifier, edit, requireThat, same, type Workflow } from '../../compose'
import { loadWorkflow, recentId, remember, saveNew, saveRevision } from '../../compose/browser'

const maxHistory=50

export async function startEditor(url:URL) {
  const view=url.searchParams.get('view')
  const template=url.searchParams.get('template')
  const savedTemplate=url.searchParams.get('saved')
  const key=url.searchParams.get('id') || (!view && !template && !savedTemplate && recentId())
  let current: Workflow
  if(savedTemplate!==null){
    requireThat(!key&&!view&&template===null,'Choose a single workflow source.')
    const source=await readTemplate(savedTemplate)
    current=await saveNew({...source,id:'wf-'+crypto.randomUUID()})
  } else if(template!==null){
    identifier(template,'template ID')
    requireThat(!key&&!view,'Choose a single workflow source.')
    const result=await fetch(base+'templates/'+template+'.json',{redirect:'error'})
    requireThat(result.ok,'Template unavailable. Choose a template from the gallery.')
    const seed:unknown=await result.json()
    validate(seed)
    requireThat(seed.profile==='blank'&&seed.id===template&&seed.revision===0,'Template version mismatch.')
    // Preserve the originating version within the workflow ID without changing the v1 schema.
    const unique=crypto.randomUUID().replaceAll('-','').slice(0,24)
    current=await saveNew({...seed,id:template+'-'+unique})
  } else if(key){
    const saved=await loadWorkflow(key)
    requireThat(saved,'Draft unavailable at this address. Import its saved JSON or full ZIP.')
    current=saved
    remember(current.id)
  } else {
    current=await saveNew(createWorkflow(view==='blank'?'blank':'ui-design'))
  }
  // Refresh restores the same draft without repeating a launch or a file import.
  url.search=''
  url.searchParams.set('id',current.id)
  history.replaceState(null,'',url)
  return {session:new Session(current),view}
}

/** One complete revision per user operation, even for a step with several new links. */
export class Session {
  private current:Workflow
  private past:Workflow[]=[]
  private future:Workflow[]=[]
  private writing=false

  constructor(initial:Workflow) {this.current=initial}
  get data(){return this.current}
  get canUndo(){return this.past.length>0}
  get canRedo(){return this.future.length>0}
  get pending(){return this.writing}

  async apply(...changes:unknown[]) {
    const draft=structuredClone(this.current)
    for(const change of changes)edit(draft,change)
    if(same(this.current,draft))return false
    await this.write(draft,this.past)
    this.future=[]
    return true
  }

  async undo(back=true) {
    const from=back?this.past:this.future
    const to=back?this.future:this.past
    const previous=from.at(-1)
    if(!previous)return false
    await this.write({...previous,revision:this.current.revision},to)
    from.pop()
    return true
  }

  private async write(draft:Workflow,stack:Workflow[]) {
    requireThat(!this.writing,'Wait for this edit to finish.')
    this.writing=true
    try {
      const next=await saveRevision(this.current,draft)
      stack.push(this.current)
      if(stack.length>maxHistory)stack.shift()
      this.current=next
    } finally { this.writing=false }
  }
}
