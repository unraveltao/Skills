import { canonical, identifier, list, maxBytes, parseJSON, requireThat, same, shape, str, utf8 } from './data.ts'
import { checkLocator } from './validate.ts'

type Provenance = {locator:string,version:string,license:string}
type Part = {id:string,start:number,end:number,kind:'metadata'|'text'|'code'|'rules'}
type Candidate = {id:string,title:string,body:string,parts:string[]}
type Proposal = {schema:'unravel-rule-proposal/1',author:string,sourceSHA256:string,rules:Candidate[]}
export type SkillReview = {
  schema:'unravel-skill-review/1'
  source:Provenance & {text:string,sha256:string}
  metadata:Record<string,string>
  parts:Part[]
  explicit:Candidate[]
  proposal:Proposal|null
  corrections:Candidate[]
  references:string[]
  uncovered:string[]
  warnings:string[]
  authorized:false
}

export async function digestText(text:string) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

function candidate(raw:unknown,parts:Set<string>,explicitPart?:string):Candidate {
  shape(raw,explicitPart?'id title body':'id title body parts','rule')
  identifier(raw.id,'rule ID')
  str(raw.title,'rule title',120)
  str(raw.body,'rule text',8000)
  const ids=explicitPart?[explicitPart]:raw.parts
  list(ids,'source parts',128)
  requireThat(ids.length>0 && ids.length===new Set(ids).size,'Include at least one distinct source part')
  for(const id of ids)requireThat(typeof id==='string'&&parts.has(id),'Unknown source part')
  return {id:raw.id,title:raw.title,body:raw.body,parts:ids as string[]}
}

// Collect references for inspection only. No path is opened, resolved or rendered.
function collect(line:string,refs:Set<string>) {
  function add(value:string) {
    const dest=value.trim().replace(/^<([^>]+)>$/,'$1')
    if(dest.startsWith('#'))return
    const path=dest.split('#',1)[0]
    checkLocator(path)
    refs.add(dest)
    requireThat(refs.size<=512,'Too many references')
  }
  for(const m of line.matchAll(/\]\(\s*(<[^>\r\n]+>|[^\s)]+)|^\s*\[[^\]]+\]:\s*(<[^>]+>|\S+)|\b(?:href|src)\s*=\s*["']([^"']+)["']/gi))
    add(m[1]??m[2]??m[3])
  for(const m of line.matchAll(/https:\/\/[^\s<>"'()[\]]+/gi))add(m[0].replace(/[.,;]+$/,''))
}

function analyze(text:string) {
  const metadata:Record<string,string>={}
  const parts:Part[]=[],explicit:Candidate[]=[]
  const references=new Set<string>(),warnings=new Set<string>()
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  const part=(start:number,end:number,kind:Part['kind'])=>{
    requireThat(parts.length<2048,'Too many source parts')
    const id='p'+(start+1)
    parts.push({id,start:start+1,end,kind})
    return id
  }
  let i=0
  if(lines[0].trim()==='---'){
    const end=lines.findIndex((line,k)=>k>0&&line.trim()==='---')
    requireThat(end>0,'Unclosed front matter')
    for(i=1;i<end;i++){
      const line=lines[i]
      if(!line.trim())continue
      const m=/^(name|description|license|version):\s*(.+)$/.exec(line)
      if(m&&!/^[|>[\]{&*!]/.test(m[2])&&!Object.hasOwn(metadata,m[1])){
        metadata[m[1]]=m[2].trim().replace(/^(['"])(.*)\1$/,'$2')
      }else{
        part(i,i+1,'metadata')
        warnings.add('Review unrecognized or multiline front matter.')
        collect(line,references)
      }
    }
    i=end+1
  }
  const fence=/^ {0,3}(`{3,}|~{3,})\s*(.*)$/
  const boundary=/^\s*(?:#{1,6}|[-*+]|\d+[.)])\s+/
  while(i<lines.length){
    if(!lines[i].trim()){i++;continue}
    const start=i
    const match=fence.exec(lines[i])
    if(match){
      const marker=match[1],label=match[2].trim()
      i++
      while(i<lines.length&&!(lines[i].trim().startsWith(marker)&&
        lines[i].trim().split(marker[0]).join('')===''))i++
      requireThat(i<lines.length,'Unclosed fenced block at line '+(start+1))
      const structured=label==='unravel-rules'
      const id=part(start,i+1,structured?'rules':'code')
      if(structured){
        const block=parseJSON(lines.slice(start+1,i).join('\n'))
        shape(block,'schema rules','rule block')
        requireThat(block.schema==='unravel-rules/1','Unsupported rules schema')
        list(block.rules,'explicit rules',256)
        requireThat(block.rules.length>0,'An explicit block has no rules')
        for(const item of block.rules)explicit.push(candidate(item,new Set([id]),id))
        requireThat(explicit.length<=256,'Too many explicit rules')
      }else warnings.add('Code is inert. Inspect its dependencies and permissions separately.')
      i++
      continue
    }
    do {
      const line=lines[i++]
      collect(line,references)
      if(/<\/?[a-z][^>]*>/i.test(line))warnings.add('Markup is shown as plain text.')
      if(/^\s*#{1,6}\s/.test(line))break
    }while(i<lines.length&&lines[i].trim()&&!boundary.test(lines[i])&&!fence.test(lines[i]))
    part(start,i,'text')
  }
  if(references.size)warnings.add('References were listed only. Review access, licensing and versions separately.')
  return {metadata,parts,explicit,references:[...references],warnings:[...warnings]}
}

export function effectiveRules(review:SkillReview) {
  type Entry=Candidate & {origin:'explicit'|'proposal'|'human'}
  const result=new Map<string,Entry>()
  for(const rule of review.explicit)result.set(rule.id,{...rule,origin:'explicit'})
  for(const rule of review.proposal?.rules??[])result.set(rule.id,{...rule,origin:'proposal'})
  for(const rule of review.corrections)result.set(rule.id,{...rule,origin:'human'})
  return [...result.values()]
}

function cover(review:SkillReview) {
  const ids=new Set<string>()
  for(const rule of [...review.explicit,...review.proposal?.rules??[]]) {
    requireThat(!ids.has(rule.id),'Duplicate rule ID')
    ids.add(rule.id)
  }
  const covered=new Set(effectiveRules(review).flatMap(r=>r.parts))
  const uncovered=review.parts.map(p=>p.id).filter(id=>!covered.has(id))
  const result={...review,uncovered}
  requireThat(utf8.encode(canonical(result)).length<=maxBytes,'Review exceeds 2 MiB')
  return result
}

export async function reviewMarkdown(text:string,info:Provenance):Promise<SkillReview>{
  str(text,'Skill Markdown',512*1024)
  requireThat(utf8.encode(text).length<=512*1024,'Markdown exceeds 512 KiB')
  checkLocator(info.locator)
  str(info.version,'source version',160)
  str(info.license,'license',240)
  const {locator,version,license}=info
  const parsed=analyze(text)
  for(const field of ['version','license'] as const){
    if(/^unknown$/i.test(info[field]))parsed.warnings.push('Missing '+field+'. Confirm before using the Skill.')
    if(parsed.metadata[field]&&parsed.metadata[field]!==info[field])parsed.warnings.push('Conflicting '+field+' in front matter.')
  }
  return cover({schema:'unravel-skill-review/1',source:{text,locator,version,license,sha256:await digestText(text)},
    ...parsed,proposal:null,corrections:[],uncovered:[],authorized:false})
}

export function attachProposal(base:SkillReview,input:unknown) {
  requireThat(!base.proposal,'A proposal is already attached. Start from the original for another comparison.')
  shape(input,'schema author sourceSHA256 rules','proposal')
  requireThat(input.schema==='unravel-rule-proposal/1','Unsupported proposal')
  requireThat(input.sourceSHA256===base.source.sha256,'Proposal belongs to another source')
  str(input.author,'proposal author',160)
  list(input.rules,'suggested rules',256)
  requireThat(input.rules.length>0,'Empty proposal')
  const parts=new Set(base.parts.map(p=>p.id))
  const rules=input.rules.map(r=>candidate(r,parts))
  return cover({...base,proposal:{schema:input.schema,author:input.author,sourceSHA256:input.sourceSHA256,rules}})
}

function appendCorrections(base:SkillReview,input:unknown) {
  list(input,'corrections',256)
  requireThat(base.corrections.length+input.length<=256,'Too many corrections')
  const parts=new Set(base.parts.map(p=>p.id))
  return cover({...base,corrections:[...base.corrections,...input.map(r=>candidate(r,parts))]})
}

export function correctReview(base:SkillReview,rule:unknown) {
  return appendCorrections(base,[rule])
}

export function applyCorrections(base:SkillReview,input:unknown) {
  shape(input,'schema sourceSHA256 rules','corrections')
  requireThat(input.schema==='unravel-corrections/1'&&input.sourceSHA256===base.source.sha256,'Check corrections source and schema')
  return appendCorrections(base,input.rules)
}

/** Recompute the hash, extracted rules, warnings and gaps. No imported approval can survive. */
export async function readReview(raw:string) {
  const value=parseJSON(raw)
  shape(value,'schema source metadata parts explicit proposal corrections references uncovered warnings authorized','review')
  requireThat(value.schema==='unravel-skill-review/1','Unsupported review')
  const source=value.source
  shape(source,'locator version license text sha256','source')
  str(source.text,'Skill Markdown',512*1024)
  str(source.locator,'source locator',1024)
  str(source.version,'source version',160)
  str(source.license,'source license',240)
  const original=await reviewMarkdown(source.text,{locator:source.locator,version:source.version,license:source.license})
  const draft=value.proposal===null?original:attachProposal(original,value.proposal)
  const result=appendCorrections(draft,value.corrections)
  requireThat(same(value,result),'Modified source or inconsistent review')
  return result
}
