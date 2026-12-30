import { readdirSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { skills } from './catalog.ts'
import { pages } from './docs.ts'
import { requireThat, str, identifier, record, integer, parseJSON } from '../compose/data.ts'
import { validate } from '../compose/validate.ts'

const project = resolve(process.cwd(), '..')
type Entry = Record<string, unknown>

function metadata(file:string, fields:string[]):Entry {
  const data:unknown=parseJSON(readFileSync(file,'utf8'))
  record(data,file)
  for(const key of Object.keys(data)) requireThat(fields.includes(key),'Unknown field '+key+' in '+file)
  return data
}

function text(entry:Entry,field:string) {
  const value=entry[field]
  str(value,field,2000)
  requireThat(value.trim().length>0,'Empty '+field)
  return value
}

function optional(entry:Entry,field:string) {
  return Object.hasOwn(entry,field)?text(entry,field):undefined
}

function distinct(values:string[],label:string) {
  requireThat(new Set(values).size===values.length,'Duplicate '+label)
}

export function readRepositories(root:string) {
  const list=readdirSync(root).filter(f=>f.endsWith('.json')).sort().map(file=>{
    const slug=file.slice(0,-5)
    identifier(slug,'repository slug')
    const data=metadata(join(root,file),['name','type','description','sourceUrl','status','review','note','skillUrl','guidePath'])
    const sourceUrl=text(data,'sourceUrl')
    requireThat(/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(sourceUrl) &&
      !/\/\.{1,2}$/.test(sourceUrl),'Expected GitHub owner/repository URL in '+file)
    const status=optional(data,'status')??'Collected'
    const review=optional(data,'review')
    requireThat(['Collected','Reviewed','Tested'].includes(status),'Unknown repository status in '+file)
    requireThat(status!=='Tested'||!!review,'Test evidence required in '+file)
    const skillUrl=optional(data,'skillUrl')
    if(skillUrl) requireThat(skillUrl.startsWith(sourceUrl+'/tree/')&&new URL(skillUrl).href.startsWith(sourceUrl+'/tree/'),'Invalid Skill URL in '+file)
    const guidePath=optional(data,'guidePath')
    if(guidePath) requireThat(pages.some(p=>guidePath==='/docs/'+p.slug+'/'),'Missing guide in '+file)
    return {slug,name:text(data,'name'),description:text(data,'description'),type:text(data,'type'),
      sourceUrl,status,review,note:optional(data,'note'),skillUrl,guidePath}
  })
  distinct(list.map(item=>item.sourceUrl.toLowerCase()),'repository URL')
  return list
}

export const repositories=readRepositories(join(project,'library/repositories'))

function references<T extends {slug:string}>(data:Entry,key:string,items:T[]) {
  const ids=data[key]??[]
  requireThat(Array.isArray(ids),'Expected an array of '+key)
  distinct(ids,key)
  return ids.map(id=>{
    const item=items.find(entry=>entry.slug===id)
    requireThat(item,'Missing '+key+' entry '+id)
    return item
  })
}

// A package contains an ordinary editable workflow. Saved drafts never depend on
// the current catalog or on the continued availability of an upstream project.
export function readTemplates(root:string) {
  return readdirSync(root,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(({name:slug})=>{
    identifier(slug,'template slug')
    requireThat(slug!=='ui-design','Reserved template slug')
    const dir=join(root,slug)
    const data=metadata(join(dir,'template.json'),['version','description','skills','repositories'])
    const version=data.version
    integer(version,1,999999,'template version')
    const workflow:unknown=parseJSON(readFileSync(join(dir,'workflow.json'),'utf8'))
    validate(workflow)
    const key=slug+'-v'+version
    identifier(key,'versioned template ID')
    requireThat(key.length<=39,'Template ID too long for a versioned draft')
    requireThat(workflow.profile==='blank','Use an editable workflow created from Start blank')
    const seed={...workflow,id:key,revision:0}
    validate(seed)
    return {slug,version,key,seed,title:seed.title,description:text(data,'description'),
      skills:references(data,'skills',skills),repositories:references(data,'repositories',repositories)}
  }).sort((a,b)=>a.title.localeCompare(b.title))
}
export const templates=readTemplates(join(project,'templates'))
export type Template = typeof templates[number]
