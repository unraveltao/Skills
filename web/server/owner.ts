import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto'
import {record,requireThat,Rejected} from '../src/compose/data.ts'
import {project,maxSize} from '../src/visual/library-data.ts'
import {remoteLibrary,repositoryPath} from '../src/visual/library-remote.ts'
import {publishSelection,type Api} from './publish.ts'

const owner=157708171, repository=1456061660
const login='unraveltao'
const git='https://github.com'
const api='https://api.github.com'
const random=()=>randomBytes(32).toString('base64url')
type Settings={host:string,key:string,app?:Client}
type Client={id:number,slug:string,client:string,secret:string}
type Flow={type:'register'|'login',state:string,verifier:string,page:string}
type Session={access:string,appId:number}
class Denied extends Error {}
function check(ok:unknown,message:string): asserts ok {
  if(!ok)throw new Denied(message)
}

// The encrypted values never become readable by frontend scripts. Bind each
// envelope to the exact preview host, its purpose and an absolute expiry.
function cookies(request:Request,headers:Headers,settings:Settings) {
  const key=Buffer.from(settings.key,'hex')
  const name=(kind:string)=>'__Host-skills-'+kind
  const aad=(kind:string)=>Buffer.from(settings.host+'|'+kind)
  function put(kind:string,value:unknown,seconds:number) {
    let body=''
    if(seconds>0){
      const iv=randomBytes(12)
      const cipher=createCipheriv('aes-256-gcm',key,iv)
      cipher.setAAD(aad(kind))
      const data=cipher.update(JSON.stringify({value,exp:Date.now()+seconds*1000}))
      body=Buffer.concat([iv,data,cipher.final(),cipher.getAuthTag()]).toString('base64url')
      check(body.length<3700,'Unexpected cookie size.')
    }
    const site=kind==='session'?'Strict':'Lax'
    headers.append('Set-Cookie',name(kind)+'='+body+'; Path=/; HttpOnly; Secure; SameSite='+site+'; Max-Age='+seconds)
  }
  function read<T>(kind:string):T|undefined {
    const prefix=name(kind)+'='
    const parts=(request.headers.get('cookie')||'').split(';').map(p=>p.trim()).filter(p=>p.startsWith(prefix))
    if(parts.length!==1)return
    try{
      const buf=Buffer.from(parts[0].slice(prefix.length),'base64url')
      const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
      cipher.setAAD(aad(kind))
      cipher.setAuthTag(buf.subarray(-16))
      const data=Buffer.concat([cipher.update(buf.subarray(12,-16)),cipher.final()])
      const payload=JSON.parse(data.toString())
      if(payload.exp>Date.now())return payload.value as T
    }catch{return}
  }
  return {put,read,clear:(kind:string)=>put(kind,null,0)}
}

type Transport=typeof fetch
async function call(send:Transport,url:string,method:string,body?:object,authorization?:string){
  const response=await send(url,{
    method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(14000),
    headers:{Accept:'application/json','User-Agent':'Unravel-Skills-Preview',
      ...(authorization?{Authorization:authorization}:{}),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined
  })
  if(response.status===401)throw new Denied('GitHub session expired. Sign in again.')
  if(!response.ok)throw new Error('Provider failure')
  if(response.status===204)return null
  return response.json()
}

function scope(permissions:unknown) {
  record(permissions,'permissions')
  check(permissions.contents==='write'&&permissions.pull_requests==='write'&&
    Object.entries(permissions).every(([k,v])=>['contents','pull_requests'].includes(k)||k==='metadata'&&v==='read'),
    'Use only Contents and Pull requests write access.')
}

async function authorized(send:Transport,session:Session) {
  const run:Api=(path,method='GET',body)=>{
    check(path==='/user'||path.startsWith('/user/installations')||path.startsWith(repositoryPath+'/'),
      'Unrecognized GitHub operation.')
    return call(send,api+path,method,body,'Bearer '+session.access)
  }
  const user=await run('/user')
  record(user,'user')
  check(user.id===owner&&user.login===login,'Only the owner of unraveltao/Skills can sign in.')
  const installs=await run('/user/installations?per_page=100')
  record(installs,'installations')
  check(Array.isArray(installs.installations),'Install the app on unraveltao/Skills only.')
  const install=installs.installations.find(i=>i?.app_id===session.appId&&i?.account?.id===owner)
  check(install&&Number.isSafeInteger(install.id)&&!install.suspended_at&&install.repository_selection==='selected',
    'Install the app on the Skills repository only.')
  scope(install.permissions)
  const repos=await run('/user/installations/'+install.id+'/repositories?per_page=2')
  record(repos,'repositories')
  const repo=Array.isArray(repos.repositories)&&repos.repositories[0]
  check(repos.total_count===1&&repo?.id===repository&&repo.full_name===project&&repo.owner?.id===owner,
    'Select exactly one repository, unraveltao/Skills, in GitHub App settings.')
  return ((path,method,body)=>path==='/user'?Promise.resolve(user):run(path,method,body)) as Api
}

export async function ownerRequest(req:Request,settings:Settings,send:Transport=fetch):Promise<Response>{
  const headers=new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"})
  const json=(body:object,status=200)=>Response.json(body,{status,headers})
  const redirect=(location:string)=>{
    headers.set('Location',location)
    return new Response(null,{status:303,headers})
  }
  const url=new URL(req.url)
  const origin='https://'+settings.host
  if(!/^[0-9a-f]{64}$/.test(settings.key)||!settings.host||url.origin!==origin)
    return json({error:'Open the designated owner preview.'},403)
  const jar=cookies(req,headers,settings)
  const client=settings.app??jar.read<Client>('app')
  const session=jar.read<Session>('session')
  const flow=jar.read<Flow>('flow')
  const callback=origin+'/api/owner'
  const home='/Skills/curated/'
  const page=url.searchParams.get('page')||home
  const destination=['/Skills/curated/','/Skills/skills/','/Skills/library/','/Skills/templates/'].includes(page)?page:home
  const action=url.searchParams.get('action')
  const installUrl=client?git+'/apps/'+client.slug+'/installations/new':null
  const start=(type:Flow['type'],page:string)=>{
    const value={type,state:random(),verifier:random(),page}
    jar.put('flow',value,600)
    return value
  }
  function loginUrl(app:Client,page:string){
    const {state,verifier}=start('login',page)
    const params=new URLSearchParams({client_id:app.client,redirect_uri:callback,state,login,
      code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')})
    return git+'/login/oauth/authorize?'+params
  }
  try{
    if(req.method==='GET'){
      if(action==='status'){
        return json({configured:!!client,signedIn:!!client&&session?.appId===client.id,installUrl})
      }
      if(url.searchParams.has('installation_id')&&client){
        return redirect(home+'#github-installed')
      }
      jar.clear('flow')
      const code=url.searchParams.get('code')
      check(flow&&url.searchParams.get('state')===flow.state&&code&&/^[a-zA-Z0-9_-]{8,300}$/.test(code),
        'Invalid or expired sign-in. Try again.')
      if(flow.type==='register'){
        const app=await call(send,api+'/app-manifests/'+code+'/conversions','POST')
        check(app.owner?.id===owner&&app.owner.login===login&&Number.isSafeInteger(app.id)&&
          /^[a-z0-9-]+$/.test(app.slug)&&typeof app.client_id==='string'&&typeof app.client_secret==='string',
          'Only the repository owner can configure this preview.')
        scope(app.permissions)
        // Retain only OAuth client data. Never store the generated PEM or webhook secret.
        jar.put('app',{id:app.id,client:app.client_id,secret:app.client_secret,slug:app.slug},30*86400)
        jar.clear('session')
        return redirect(git+'/apps/'+app.slug+'/installations/new')
      }
      check(client,'Configure the owner app first.')
      const token=await call(send,git+'/login/oauth/access_token','POST',{client_id:client.client,
        client_secret:client.secret,code,redirect_uri:callback,code_verifier:flow.verifier})
      check(typeof token?.access_token==='string'&&token.token_type==='bearer','GitHub did not authorize the request.')
      const next={access:token.access_token,appId:client.id}
      await authorized(send,next)
      jar.put('session',next,Math.min(3600,token.expires_in||3600))
      return redirect(flow.page+'#github-sync')
    }
    if(req.method!=='POST'||req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')!=='same-origin'||
      req.headers.get('x-skills-sync')!=='1'||req.headers.get('content-type')!=='application/json')
      return json({error:'This action requires the owner preview.'},403)
    if(action==='logout'){
      jar.clear('session')
      jar.clear('flow')
      if(client&&session&&client.id===session.appId){
        await call(send,api+'/applications/'+client.client+'/token','DELETE',{access_token:session.access},
          'Basic '+Buffer.from(client.client+':'+client.secret).toString('base64'))
      }
      return json({signedIn:false})
    }
    if(action==='register'&&!client){
      const {state}=start('register',destination)
      return json({url:git+'/settings/apps/new?state='+state,manifest:{
        name:'Skills owner '+random().slice(0,8).toLowerCase(),url:origin+home,public:false,
        hook_attributes:{active:false},redirect_url:callback,callback_urls:[callback],setup_url:callback,
        request_oauth_on_install:false,default_permissions:{contents:'write',pull_requests:'write'},default_events:[]
      }})
    }
    if(action==='login'&&client)return json({url:loginUrl(client,destination)})
    if(!client||!session||session.appId!==client.id)return json({error:'Sign in as unraveltao.'},401)
    if(action!=='read'&&action!=='publish')return json({error:'Unknown operation.'},400)
    const run=await authorized(send,session)
    if(action==='read')return json(await remoteLibrary(path=>run(repositoryPath+path),true))
    const length=Number(req.headers.get('content-length'))
    check(Number.isSafeInteger(length)&&length>0&&length<=maxSize+512,'Invalid selection size.')
    const raw=await req.text()
    check(Buffer.byteLength(raw)===length,'Incomplete selection.')
    return json(await publishSelection(raw,run,true))
  }catch(error){
    if(error instanceof Denied||req.method==='GET'||action==='logout')jar.clear('session')
    if(req.method==='GET')return redirect(home+'#github-denied')
    if(error instanceof Denied)return json({error:error.message},403)
    if(error instanceof Rejected)return json({error:error.message},409)
    return json({error:action==='logout'?'Signed out here. Check token revocation on GitHub.':
      'GitHub could not confirm this operation. Check your app installation and open drafts before retrying.'},502)
  }
}
