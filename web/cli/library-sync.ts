import { execFile } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { decode, requireThat } from '../src/compose/data.ts'
import { maxSize } from '../src/visual/library-data.ts'
import { publishSelection as publish, type Api } from '../server/publish.ts'

export function publishSelection(raw:string,api:Api=github){
  return publish(raw,api)
}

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
