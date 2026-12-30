import { requireThat, record, integer } from '../compose/data.ts'

/** Parse pasted paths locally. Only a validated owner/repo goes to the API. */
export function repositoryLink(input:string) {
  const value=input.trim()
  const error='Enter a GitHub repository link such as https://github.com/owner/repository.'
  requireThat(value.length<=4096&&!/[\s\\\u0000-\u001f]/.test(value),error)
  const path=value.split(/[?#]/,1)[0]
  const match=/^(?:https:\/\/)?(?:www\.)?github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]+)(?:\/(?:tree|blob|issues|pull|pulls|releases|discussions|commit|commits|wiki|actions|tags|archive)(?:\/.*)?)?\/?$/i.exec(path)
  requireThat(match,error)
  const [,owner,raw]=match
  const repo=raw.replace(/\.git$/i,'')
  requireThat(!owner.endsWith('-')&&!owner.includes('--')&&repo.length<=100&&!!repo&&!/^\.+$/.test(repo),error)
  requireThat(!['settings','orgs','users','marketplace','topics','features','collections','sponsors','notifications','search','login','organizations','explore','apps','codespaces','account'].includes(owner.toLowerCase()),error)
  const title=owner+'/'+repo
  return {title,url:'https://github.com/'+title,key:'repo:'+title.toLowerCase()}
}


export type Repository=ReturnType<typeof repositoryLink>
export type Details={description:string;stars:number;license:string;branch:string;checkedAt:number}
export type Candidate={path:string;title:string;key:string}
export type Discovery={items:Candidate[];truncated:boolean;licenseFile?:string}

const api='https://api.github.com/repos/'
const maxResults=10000
const safeSegment=(part:string)=>!!part&&part!=='.'&&part!=='..'&&!/[\\\u0000-\u001f\u007f]/.test(part)
const safePath=(path:string)=>path.length<=4096&&path.split('/').every(safeSegment)
const encodePath=(path:string)=>path.split('/').map(encodeURIComponent).join('/')

export function checkDetails(d:unknown):asserts d is Details {
  record(d,'GitHub metadata')
  integer(d.stars,0,Number.MAX_SAFE_INTEGER,'star count')
  requireThat(typeof d.branch==='string'&&safePath(d.branch),'Invalid GitHub default branch')
  requireThat(typeof d.license==='string'&&d.license.length<=160&&
    typeof d.description==='string'&&d.description.length<=4096,'Invalid GitHub details')
  integer(d.checkedAt,0,Number.MAX_SAFE_INTEGER,'retrieval date')
}

export function candidate(repo:Repository,path:string):Candidate {
  requireThat(safePath(path)&&/(^|\/)SKILL\.md$/.test(path),'Invalid Skill path')
  return {path,key:'skill:'+repo.key+':'+path,title:path.split('/').at(-2)??repo.title.split('/')[1]}
}

export function sourceLink(repo:Repository,branch:string,path:string) {
  requireThat(safePath(branch),'Invalid branch')
  candidate(repo,path)
  return repo.url+'/blob/'+encodePath(branch)+'/'+encodePath(path)
}

async function request(repo:Repository,tail:string,signal:AbortSignal):Promise<unknown> {
  const target=repositoryLink(repo.url)
  requireThat(target.key===repo.key,'Invalid repository')
  const timeout=AbortSignal.timeout(18000)
  try {
    const response=await fetch(api+target.title+tail,{
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      signal:AbortSignal.any([signal,timeout]),cache:'no-store',
      headers:{Accept:'application/vnd.github+json'}
    })
    if(response.status===409&&tail){
      const problem=await response.json().catch(()=>null)
      if(typeof problem?.message==='string'&&/^Git Repository is empty\.?$/i.test(problem.message))
        return {tree:[],truncated:false}
    }
    if(response.status===404)throw Error('Repository or branch unavailable. Check the URL and public access.')
    if(response.status===403||response.status===429){
      const reset=Number(response.headers.get('x-ratelimit-reset'))*1000
      const when=Number.isFinite(reset)&&reset>Date.now()?' Try again after '+new Date(reset).toLocaleTimeString()+'.':' Try again later.'
      throw Error('GitHub limited or denied this request.'+when)
    }
    if(!response.ok)throw Error('GitHub request failed (HTTP '+response.status+'). Try again later.')
    return await response.json()
  }catch(error) {
    signal.throwIfAborted()
    if(timeout.aborted)throw Error('GitHub timed out. Try again or save just the link.')
    if(error instanceof TypeError)throw Error('Cannot reach GitHub. Check your connection or the repository address.')
    throw error
  }
}

export async function getDetails(repo:Repository,signal:AbortSignal):Promise<Details> {
  const data=await request(repo,'',signal)
  record(data,'GitHub response')
  requireThat(typeof data.full_name==='string'&&data.full_name.toLowerCase()===repo.title.toLowerCase()&&data.private===false,
    'Expected the requested public GitHub repository.')
  const license=data.license
  let label='Not reported'
  if(license!=null){
    record(license,'GitHub license')
    const code=license.spdx_id
    label=typeof code==='string'&&code&&code!=='NOASSERTION'&&code!=='NONE'?code:'Unidentified'
  }
  const info={description:data.description??'',stars:data.stargazers_count,branch:data.default_branch,
    license:label,checkedAt:Date.now()}
  checkDetails(info)
  return info
}

export function discover(repo:Repository,data:unknown):Discovery {
  record(data,'GitHub tree')
  requireThat(Array.isArray(data.tree)&&typeof data.truncated==='boolean','Incomplete GitHub tree response')
  const items:Candidate[]=[]
  const seen=new Set<string>()
  let truncated=data.truncated
  let licenseFile:string|undefined
  for(const entry of data.tree){
    if(!entry||entry.type!=='blob'||!['100644','100755'].includes(entry.mode)||typeof entry.path!=='string')continue
    if(/^(licen[cs]e|copying)(\.(md|txt|rst))?$/i.test(entry.path))licenseFile??=entry.path
    if(!/(^|\/)SKILL\.md$/.test(entry.path)||seen.has(entry.path))continue
    if(!safePath(entry.path)){truncated=true;continue}
    if(items.length===maxResults){truncated=true;break}
    seen.add(entry.path)
    items.push(candidate(repo,entry.path))
  }
  return {items:items.sort((a,b)=>a.title.localeCompare(b.title)||a.path.localeCompare(b.path)),truncated,...(licenseFile?{licenseFile}:{})}
}

export async function getSkills(repo:Repository,details:Details,signal:AbortSignal) {
  checkDetails(details)
  const data=await request(repo,'/git/trees/'+encodeURIComponent(details.branch)+'?recursive=1',signal)
  const tree=discover(repo,data)
  const licenseUrl=tree.licenseFile?repo.url+'/blob/'+encodePath(details.branch)+'/'+encodeURIComponent(tree.licenseFile):undefined
  return {...tree,licenseUrl}
}
