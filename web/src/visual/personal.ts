import { publicCopy, serializeLibrary, type Shared } from './library-data.ts'
import { identifier, requireThat } from '../compose/data.ts'
import { validate } from '../compose/validate.ts'
import type { Workflow } from '../compose/types.ts'

import {candidate,checkDetails,repositoryLink,sourceLink,type Repository,type Details} from './github.ts'
export {repositoryLink} from './github.ts'

export type SavedSkill={kind:'skill';id:string;key:string;title:string;repo:string;path:string;branch:string}
export type Bookmark = { kind:'repository'; id:string; key:string; title:string; url:string; details?:Details }
export type SavedTemplate = { kind:'template'; id:string; key:string; title:string; steps:number }
export type Entry = Bookmark | SavedTemplate | SavedSkill

export function snapshot(source:Workflow,title:string,id:string) {
  validate(source)
  const copy={...structuredClone(source),title:title.trim(),id,revision:0}
  validate(copy)
  const entry:SavedTemplate={kind:'template',id,key:'template:'+copy.title.normalize('NFC').toLowerCase(),
    title:copy.title,steps:copy.graph.nodes.length-copy.approvalPolicy.length}
  return {entry,copy}
}

// Separate database from Compose. The unique index prevents concurrent duplicate saves.
// Keep lightweight search entries and full workflow snapshots in the same transaction.
function transact<T>(write:boolean, operation:(tx:IDBTransaction)=>IDBRequest<T>) {
  return new Promise<T>((resolve,reject)=>{
    const db=indexedDB.open('unravel-skills.personal',1)
    db.onupgradeneeded=()=>{
      db.result.createObjectStore('entries',{keyPath:'id'}).createIndex('unique','key',{unique:true})
      db.result.createObjectStore('snapshots',{keyPath:'id'})
    }
    db.onerror=()=>reject(db.error)
    db.onsuccess=()=>{
      const connection=db.result
      try {
        const tx=connection.transaction(['entries','snapshots'],write?'readwrite':'readonly')
        tx.onabort=()=>reject(tx.error?.name==='ConstraintError'?
          new Error('Already saved in this browser. Check your library or choose another template name.'):
          tx.error??new Error('Browser storage unavailable.'))
        try {
          const request=operation(tx)
          tx.oncomplete=()=>resolve(request.result)
        } catch(error) {
          tx.abort()
          reject(error)
        }
      } catch(error){reject(error)}
      finally {connection.close()}
    }
  })
}

export async function personalEntries():Promise<Entry[]> {
  const rows:unknown[]=await transact(false,tx=>tx.objectStore('entries').getAll())
  return rows.map(row=>{
    const entry=row as Entry
    identifier(entry.id,'local entry ID')
    requireThat(typeof entry.title==='string'&&entry.title.length<=(entry.kind==='skill'?4096:141),'Invalid local title')
    if(entry.kind==='repository'){
      const parsed=repositoryLink(entry.url)
      requireThat(entry.url===parsed.url&&parsed.key===entry.key,'Invalid saved link')
      if(entry.details)checkDetails(entry.details)
    }else if(entry.kind==='skill'){
      const repo=repositoryLink(entry.repo)
      const skill=candidate(repo,entry.path)
      requireThat(skill.key===entry.key&&skill.title===entry.title,'Invalid saved Skill')
      sourceLink(repo,entry.branch,entry.path)
    }else requireThat(entry.kind==='template'&&Number.isInteger(entry.steps),'Invalid template entry')
    return entry
  }).sort((a,b)=>a.title.localeCompare(b.title))
}

export async function saveRepository(repo:Repository,details?:Details) {
  const previous=(await personalEntries()).find((e):e is Bookmark=>e.kind==='repository'&&e.key===repo.key)
  if(previous&&!details)return previous
  if(details)checkDetails(details)
  const entry:Bookmark={...repo,kind:'repository',id:previous?.id??'local-'+crypto.randomUUID(),details}
  await transact(true,tx=>tx.objectStore('entries').put(entry))
  return entry
}

export async function saveSkills(repo:Repository,branch:string,paths:string[]) {
  const existing=new Set((await personalEntries()).map(e=>e.key))
  const selected:SavedSkill[]=[]
  for(const path of new Set(paths)){
    const item=candidate(repo,path)
    if(existing.has(item.key))continue
    sourceLink(repo,branch,path)
    selected.push({...item,kind:'skill',id:'local-'+crypto.randomUUID(),repo:repo.url,branch})
  }
  if(selected.length)await transact(true,tx=>{
    const store=tx.objectStore('entries')
    for(const entry of selected.slice(1))store.add(entry)
    return store.add(selected[0])
  })
  return selected
}

export async function addTemplate(source:Workflow,title:string) {
  const {entry,copy}=snapshot(source,title,'local-'+crypto.randomUUID())
  await transact(true,tx=>{
    tx.objectStore('snapshots').add(copy)
    return tx.objectStore('entries').add(entry)
  })
  return entry
}

export async function readTemplate(id:string) {
  identifier(id,'local template ID')
  const data:unknown=await transact(false,tx=>tx.objectStore('snapshots').get(id))
  requireThat(data,'This template is unavailable in this browser. Open Templates to choose another.')
  validate(data)
  requireThat(data.id===id&&data.revision===0,'Invalid saved template')
  return data
}

export async function removeEntry(id:string) {
  identifier(id,'local entry ID')
  await transact(true,tx=>{
    tx.objectStore('snapshots').delete(id)
    return tx.objectStore('entries').delete(id)
  })
}

export async function sharedEntries():Promise<Shared[]> {
  const entries=await personalEntries()
  return Promise.all(entries.map(async (entry):Promise<Shared>=>{
    if(entry.kind==='template')return publicCopy(await readTemplate(entry.id))
    if(entry.kind==='repository')return {kind:entry.kind,url:entry.url}
    return {kind:entry.kind,repo:entry.repo,path:entry.path,branch:entry.branch}
  }))
}

// The unique index is the final concurrency guard. A duplicate in another
// tab aborts the entire restore, including any workflow snapshots.
export async function restoreEntries(items:Shared[]) {
  if(!items.length)return
  serializeLibrary(items)
  const rows=items.map(item=>{
    const id='local-'+crypto.randomUUID()
    if(item.kind==='template')return snapshot(item.workflow,item.workflow.title,id)
    const entry:Entry=item.kind==='repository'?
      {...repositoryLink(item.url),kind:item.kind,id}:
      {...candidate(repositoryLink(item.repo),item.path),...item,id}
    return {entry}
  })
  await transact(true,tx=>{
    const entries=tx.objectStore('entries')
    const snapshots=tx.objectStore('snapshots')
    const requests=rows.map(row=>{
      if('copy' in row)snapshots.add(row.copy)
      return entries.add(row.entry)
    })
    return requests[0]
  })
}
