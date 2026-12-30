import { execFile } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { decode, parseJSON, record, requireThat, shape } from '../src/compose/data.ts'
import { combine, fileName, forSharing, maxSize, parseLibrary, project, serializeLibrary } from '../src/visual/library-data.ts'
import { remoteLibrary, repositoryPath, pullNumber, sha } from '../src/visual/library-remote.ts'

type Api=(path:string,method?:'GET'|'POST'|'PATCH',body?:object)=>Promise<unknown>

// Route, repository and JSON field names are controlled by this module. Never
// interpolate a user-supplied value in a process argument or return CLI stderr.
export const github:Api=(path,method='GET',body)=>new Promise((resolve,reject)=>{
  const args=['api','--hostname','github.com','--method',method,path]
  if(body)args.push('--input','-')
  const child=execFile('gh',args,{
    shell:false,windowsHide:true,timeout:20000,maxBuffer:4*1024*1024,
    env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}
  },(error,stdout)=>{
    if(error)return reject(Error('GitHub CLI request failed. Check gh auth status, repository access and the draft before retrying.'))
    try{resolve(JSON.parse(stdout))}catch{reject(Error('Unexpected GitHub CLI response.'))}
  })
  child.stdin?.on('error',()=>reject(Error('GitHub CLI input failed.')))
  child.stdin?.end(body?JSON.stringify(body):undefined)
})

export async function publishSelection(raw:string,api:Api=github) {
  const input=parseJSON(raw)
  shape(input,'confirm items head','sync request')
  requireThat(input.confirm==='Share publicly on '+project,'Public sharing confirmation required.')
  const expected=sha(input.head)
  const selected=parseLibrary(JSON.stringify({schema:'unravel-library/1',items:input.items}))
  forSharing(selected)
  const account=await api('/user')
  record(account,'GitHub user')
  requireThat(account.login==='unraveltao','Sign in to GitHub CLI as the repository owner.')
  const current=await remoteLibrary(path=>api(repositoryPath+path))
  requireThat(expected===current.head,'GitHub changed. Load the Library again and review the new version.')
  const items=combine(current.items,selected)
  requireThat(items.length>current.items.length,'These items are already on GitHub.')
  const content=serializeLibrary(items)
  const tree=await api(repositoryPath+'/git/trees','POST',{
    base_tree:current.tree,tree:[{path:fileName,mode:'100644',type:'blob',content}]
  })
  record(tree,'new tree')
  const commit=await api(repositoryPath+'/git/commits','POST',{
    message:'Add selected shared Library items',parents:[current.head],tree:sha(tree.sha)
  })
  record(commit,'new commit')
  const next=sha(commit.sha)
  const ref='refs/heads/'+current.branch
  if(current.number){
    // Recheck draft status after object creation, then permit fast-forward only.
    const latest=await api(repositoryPath+'/pulls/'+current.number)
    record(latest,'pull request')
    record(latest.head,'draft head')
    requireThat(latest.state==='open'&&latest.draft===true&&latest.head.sha===expected&&
      latest.head.ref===current.branch,'Draft changed. Reload before sharing.')
    const updated=await api(repositoryPath+'/git/'+ref,'PATCH',{sha:next,force:false})
    checkRef(updated,ref,next)
    return {number:current.number,head:next}
  }
  // A deterministic new ref makes competing first writers fail closed.
  const created=await api(repositoryPath+'/git/refs','POST',{ref,sha:next})
  checkRef(created,ref,next)
  try{
    const pr=await api(repositoryPath+'/pulls','POST',{
      title:'Review additions to the shared Skills Library',base:'main',head:current.branch,draft:true,
      body:'Selected public links and saved workflows for owner review. No automated merge or deployment.'
    })
    record(pr,'draft')
    requireThat(pr.draft===true,'Draft was not confirmed.')
    return {number:pullNumber(pr.number),head:next}
  }catch{
    throw Error('The public branch '+current.branch+' was created. Check GitHub and open a draft from that branch if missing. Do not resubmit.')
  }
}

function checkRef(response:unknown,expected:string,head:string) {
  record(response,'reference')
  record(response.object,'reference target')
  requireThat(response.ref===expected&&response.object.sha===head,'Check the remote branch before retrying.')
}

let writing=false
export async function handleSync(req:IncomingMessage,res:ServerResponse,host:string,api:Api=github) {
  const reply=(code:number,body:object)=>{
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    res.end(JSON.stringify(body))
  }
  if(req.method!=='POST'||req.headers.host!==host||req.headers.origin!=='http://'+host||
    req.headers['sec-fetch-site']!=='same-origin'||req.headers['x-skills-sync']!=='1'||
    req.headers['content-type']!=='application/json')return reply(403,{error:'Use the local preview.'})
  const size=Number(req.headers['content-length'])
  if(!Number.isSafeInteger(size)||size<=0||size>maxSize+512)return reply(413,{error:'Invalid request size.'})
  if(writing)return reply(409,{error:'A draft update is pending. Wait and reload.'})
  writing=true
  try{
    const chunks:Buffer[]=[]
    let received=0
    for await(const chunk of req){
      received+=chunk.length
      requireThat(received<=size,'Invalid request length')
      chunks.push(chunk)
    }
    const result=await publishSelection(decode(Buffer.concat(chunks)),api)
    reply(200,result)
  }catch(error){
    reply(409,{error:error instanceof Error?error.message:'Unable to confirm the draft. Check GitHub.'})
  }finally{writing=false}
}
