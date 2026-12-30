import {canonical,decode,Rejected,requireThat,same} from './data.ts'
import {importWorkflow} from './import.ts'
import {maxArchiveBytes} from './zip.ts'
import {readPackage} from './package.ts'
import {revise,validate} from './validate.ts'
import type {Imported,Workflow} from './types.ts'

const recentKey='unravel-skills.recent.v1'
export function recentId() {
  try { return localStorage.getItem(recentKey) } catch { return null }
}

// Recency is a convenience only. A disabled localStorage must not undo a committed IndexedDB write.
export function remember(id:string) {
  try { localStorage.setItem(recentKey,id) } catch { return false }
  return true
}

export async function listDrafts() {
  const db=await database()
  try {
    return await new Promise<Array<Pick<Workflow,'id'|'title'|'revision'>>>((resolve,reject)=>{
      const result:Array<Pick<Workflow,'id'|'title'|'revision'>>=[]
      const request=db.transaction('workflows').objectStore('workflows').openCursor()
      request.onsuccess=()=>{
        const cursor=request.result
        if(!cursor){resolve(result);return}
        const w:unknown=cursor.value
        try {
          validate(w)
          result.push({id:w.id,title:w.title,revision:w.revision})
          cursor.continue()
        } catch(error) {reject(error)}
      }
      request.onerror=()=>reject(request.error)
    })
  } finally {db.close()}
}

function database() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('unravel-skills-workflows',1)
    request.onupgradeneeded=()=>{
      const db=request.result
      db.createObjectStore('workflows',{keyPath:'id'})
      db.createObjectStore('migrations')
      db.createObjectStore('revisions',{keyPath:['id','revision']})
    }
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error('Close older views and retry.'))
  })
}

export async function loadWorkflow(id:string) {
  const db=await database()
  try {
    const raw:unknown=await new Promise((resolve,reject)=>{
      const request=db.transaction('workflows').objectStore('workflows').get(id)
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    if(raw===undefined) return null
    validate(raw)
    return raw
  } finally {db.close()}
}

export async function loadMigration(id:string) {
  const db=await database()
  try {
    return await new Promise<{original:string,report:Imported['report']}|undefined>((resolve,reject)=>{
      const request=db.transaction('migrations').objectStore('migrations').get(id)
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
  } finally {db.close()}
}

/** Read the current head and write the next one inside the same serializable IndexedDB transaction. */
async function commit(id:string, choose:(head:Workflow|null)=>Workflow, migration?:Imported) {
  const db=await database()
  try {
    const stored=await new Promise<Workflow>((resolve,reject)=>{
      const tx=db.transaction(['workflows','revisions','migrations'],'readwrite')
      const current=tx.objectStore('workflows'), previous=tx.objectStore('revisions')
      const request=current.get(id)
      let next:Workflow
      tx.onabort=()=>reject(tx.error??new Error('Storage transaction aborted'))
      tx.oncomplete=()=>resolve(next)
      request.onsuccess=()=>{
        try {
          const head:unknown=request.result
          if(head!==undefined)validate(head)
          next=choose(head??null)
          validate(next)
          requireThat(next.id===id,'Workflow identity changed')
          if(head && same(head,next))return
          if(head)previous.add(head)
          current.put(next)
          if(migration?.report)tx.objectStore('migrations').add({original:migration.original,report:migration.report},id)
        } catch(error) {tx.abort();reject(error)}
      }
    })
    remember(stored.id)
    return stored
  } finally {db.close()}
}

export function saveRevision(base:Workflow, proposed:Workflow) {
  return commit(base.id,head=>{
    requireThat(head && same(head,base),'Another tab changed this draft. Reload before editing.','CONFLICT')
    return revise(head,proposed,base.revision)
  })
}

export function acceptImport(input:Imported) {
  const w=input.workflow
  validate(w)
  return commit(w.id,head=>{
    if(!head||same(head,w))return w
    if(w.revision!==head.revision+1)throw new Rejected('Import conflicts with the saved revision. Keep both originals for review.','CONFLICT')
    return revise(head,{...w,revision:head.revision},head.revision)
  },input)
}

export function saveNew(w:Workflow) {
  return commit(w.id,current=>{
    requireThat(!current,'This draft already exists','CONFLICT')
    return w
  })
}

export async function parseFile(file:File) {
  requireThat(file.size<=maxArchiveBytes,'Input exceeds the package limit')
  const data=new Uint8Array(await file.arrayBuffer())
  return data[0]===0x50 && data[1]===0x4b ? readPackage(data):importWorkflow(decode(data))
}

export function download(name:string,data:string|Uint8Array,type='application/json') {
  const url=URL.createObjectURL(new Blob([typeof data==='string'?data:new Uint8Array(data)],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),15000)
}

export function downloadMigration(input:{original:string,report:Imported['report']},part:'original'|'report') {
  download(part+'.json',part==='original'?input.original:canonical(input.report))
}
