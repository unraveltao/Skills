import { decode, record, requireThat } from '../compose/data.ts'
import { combine, fileName, parseLibrary, project, serializeLibrary, type Shared } from './library-data.ts'

export type Get=(route:string)=>Promise<unknown>
export const branchPrefix='review/library-data-'
export const repositoryPath='/repos/'+project
export const pullUrl=(n:number)=>'https://github.com/'+project+'/pull/'+n

export function sha(value:unknown) {
  requireThat(typeof value==='string'&&/^[0-9a-f]{40}$/.test(value),'Invalid GitHub revision')
  return value
}

export function pullNumber(value:unknown) {
  requireThat(typeof value==='number'&&Number.isSafeInteger(value)&&value>0,'Invalid pull request')
  return value
}

function activeDraft(pulls:unknown,prefix:string) {
  requireThat(Array.isArray(pulls)&&pulls.length<100,'Cannot safely identify a unique Library draft.')
  const candidates=pulls.filter(p=>p?.head?.repo?.full_name===project&&
    typeof p.head.ref==='string'&&p.head.ref.startsWith(prefix))
  if(!candidates.length)return
  const [p]=candidates
  requireThat(candidates.length===1&&p.draft===true&&p.user?.login==='unraveltao'&&
    p.base?.ref==='main'&&p.state==='open'&&/^[0-9a-f]{40}$/.test(p.head.ref.slice(prefix.length)),
    'Review the existing Library pull requests on GitHub before syncing.')
  return {number:pullNumber(p.number),branch:p.head.ref as string,head:sha(p.head.sha)}
}

async function snapshot(get:Get,head:string) {
  const commit=await get('/git/commits/'+sha(head))
  record(commit,'commit')
  record(commit.tree,'tree')
  const tree=sha(commit.tree.sha)
  const listing=await get('/git/trees/'+tree)
  record(listing,'directory')
  requireThat(Array.isArray(listing.tree)&&listing.truncated===false,'Incomplete repository listing.')
  const entry=listing.tree.find(item=>item?.path===fileName)
  if(!entry)return {tree,items:[] as Shared[]}
  requireThat(entry.type==='blob'&&entry.mode==='100644','Unexpected Library file type.')
  const file=await get('/git/blobs/'+sha(entry.sha))
  record(file,'library file')
  requireThat(file.encoding==='base64'&&typeof file.content==='string'&&file.content.length<1_400_000,
    'Unsupported Library file.')
  return {tree,items:parseLibrary(decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))))}
}

// Read immutable commit and blob IDs. A missing file is valid only in a complete tree.
export async function remoteLibrary(get:Get,ownerMode=false) {
  // Keep the existing CLI test draft separate from the owner's hosted collection.
  const prefix=ownerMode?'review/shared-library-':branchPrefix
  const draft=activeDraft(await get('/pulls?state=open&base=main&per_page=100'),prefix)
  const main=await get('/git/ref/heads/main')
  record(main,'main')
  record(main.object,'main reference')
  const base=sha(main.object.sha)
  const published=await snapshot(get,base)
  if(!draft)return {...published,head:base,base,branch:prefix+base,number:0}
  const pending=await snapshot(get,draft.head)
  requireThat(pending.items.length>0,'The open Library draft has no contents.')
  const union=combine(pending.items,published.items)
  requireThat(union.length===pending.items.length,'Library changed on main. Reconcile the draft on GitHub first.')
  return {...draft,base,tree:pending.tree,items:pending.items}
}

export async function readPublic(signal:AbortSignal) {
  const result=await remoteLibrary(async path=>{
    const r=await fetch('https://api.github.com'+repositoryPath+path,{
      signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'
    })
    if(!r.ok)throw Error('Cannot read GitHub (HTTP '+r.status+'). Check your connection or try later.')
    return r.json()
  })
  serializeLibrary(result.items)
  return result
}
