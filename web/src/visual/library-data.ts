import { canonical, list, parseJSON, record, requireThat, shape, str, utf8 } from '../compose/data.ts'
import type { Workflow } from '../compose/types.ts'
import { validate } from '../compose/validate.ts'
import { candidate, repositoryLink, sourceLink } from './github.ts'

export type Shared =
  | {kind:'repository', url:string}
  | {kind:'skill', repo:string, branch:string, path:string}
  | {kind:'template', workflow:Workflow}

export const fileName='library-sync.json'
export const project='unraveltao/Skills'
export const endpoint='/Skills/api/library-sync'
export const maxSize=900*1024
const schema='unravel-library/1'
const portableId='shared-template'

export function publicCopy(workflow:Workflow):Shared {
  return {kind:'template',workflow:{...workflow,id:portableId}}
}

export function label(item:Shared) {
  if(item.kind==='template')return item.workflow.title
  if(item.kind==='repository')return repositoryLink(item.url).title
  return repositoryLink(item.repo).title+' · '+item.path+' · '+item.branch
}

export function itemKey(item:Shared) {
  if(item.kind==='template')return 'template:'+item.workflow.title.normalize('NFC').toLowerCase()
  if(item.kind==='repository')return repositoryLink(item.url).key
  return candidate(repositoryLink(item.repo),item.path).key
}

function validItem(value:unknown):asserts value is Shared {
  record(value,'library item')
  if(value.kind==='template'){
    shape(value,'kind workflow','template')
    validate(value.workflow)
    const {id,revision,title}=value.workflow
    requireThat(id===portableId&&revision===0&&title.trim()===title,'Use a saved template, not a draft.')
    return
  }
  if(value.kind==='repository'){
    shape(value,'kind url','repository')
    str(value.url,'repository URL')
    requireThat(repositoryLink(value.url).url===value.url,'Use a canonical repository URL')
    return
  }
  requireThat(value.kind==='skill','Unknown library item')
  shape(value,'kind repo path branch','skill')
  str(value.repo,'repository URL')
  const repo=repositoryLink(value.repo)
  requireThat(repo.url===value.repo,'Use a canonical repository URL')
  str(value.path,'Skill path',4096)
  str(value.branch,'branch',1024)
  sourceLink(repo,value.branch,value.path)
}

export function parseLibrary(text:string):Shared[] {
  requireThat(utf8.encode(text).length<=maxSize,'A shared library can contain up to 900 KiB.')
  const blob=parseJSON(text)
  shape(blob,'schema items','library')
  requireThat(blob.schema===schema,'Unknown library version')
  list(blob.items,'library items',5000)
  const seen=new Set<string>()
  return blob.items.map(item=>{
    validItem(item)
    const key=itemKey(item)
    requireThat(!seen.has(key),'Duplicate item in shared library')
    seen.add(key)
    return item
  })
}

export function serializeLibrary(items:Shared[]) {
  const text=canonical({schema,items})
  parseLibrary(text)
  return text
}

export function forSharing(items:Shared[]) {
  requireThat(items.length>0,'Choose at least one item.')
  const text=serializeLibrary(items)
  // Conservative checks only. Review the full proposed JSON before sharing.
  const sensitive=/(?:github_pat_|gh[pousr]_|sk-(?:proj-)?[A-Za-z0-9_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY|[a-z]:\\\\|file:\/\/|\/(?:home|Users)\/|https?:\/\/[^\s"]*(?:[?&](?:key|token|signature|access_token|auth)=|:[^/\s"]+@))/i
  requireThat(!sensitive.test(text),'Possible credential or local path. Review your selection before sharing.')
  return text
}

export function combine(existing:Shared[], additions:Shared[]) {
  const entries=new Map(existing.map(item=>[itemKey(item),item]))
  for(const item of additions){
    const key=itemKey(item)
    const previous=entries.get(key)
    if(!previous) entries.set(key,item)
    else requireThat(canonical(previous)===canonical(item),
      'Conflicting '+item.kind+' “'+label(item)+'”. Keep the existing version or rename your copy.')
  }
  return [...entries.values()]
}
