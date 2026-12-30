import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { ownerRequest } from '../server/owner.ts'
import { project, fileName } from '../src/visual/library-data.ts'
import { branchPrefix } from '../src/visual/library-remote.ts'
import handler from '../api/owner.ts'

const host='owner-preview.example.test',origin='https://'+host,endpoint=origin+'/api/owner'
const base='1'.repeat(40),tree='2'.repeat(40),head='3'.repeat(40)
const owner={id:157708171,login:'unraveltao'}
const repo={id:1456061660,full_name:project,owner}
const perms={contents:'write',pull_requests:'write',metadata:'read'}
const fresh=()=>randomBytes(24).toString('hex')
const selected={head:base,confirm:'Share publicly on '+project,items:[{kind:'repository',url:'https://github.com/unraveltao/Skills'}]}

function setup(){
 const config={host,key:randomBytes(32).toString('hex')}
 const app={id:50,owner,client_id:fresh(),client_secret:fresh(),slug:'owner-app',permissions:perms}
 const access=fresh(),installation={app_id:app.id,id:75,account:owner,repository_selection:'selected',permissions:perms}
 const db={user:owner,app,installation,repos:[repo],access}
 const mutations=[],cookies=new Map(),calls=[]
 let challenge
 const send=async(url,options)=>{
   const body=options.body?JSON.parse(options.body):null
   const path=new URL(url).pathname
   calls.push(path)
   assert.equal(options.redirect,'error')
   if(path.includes('app-manifests'))return Response.json({...db.app,pem:fresh(),webhook_secret:fresh()})
   if(url==='https://github.com/login/oauth/access_token'){
      assert.equal(body.client_secret,app.client_secret)
      assert.equal(body.redirect_uri,endpoint)
      assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),challenge)
      return Response.json({access_token:access,refresh_token:fresh(),token_type:'bearer'})
   }
   if(path.startsWith('/applications/')){
     assert.equal(options.method,'DELETE')
     assert.equal(body.access_token,access)
     return new Response(null,{status:204})
   }
   assert.equal(options.headers.Authorization,'Bearer '+access)
   if(path==='/user')return Response.json(db.user)
   if(path==='/user/installations')return Response.json({installations:[db.installation]})
   if(path==='/user/installations/75/repositories')return Response.json({total_count:db.repos.length,repositories:db.repos})
   assert.ok(path.startsWith('/repos/'+project+'/'))
   if(options.method!=='GET')mutations.push([path,body])
   if(path.endsWith('/pulls')&&options.method==='GET')return Response.json([{
     head:{repo:{full_name:project},ref:branchPrefix+base},number:111,draft:true
   }])
   if(path.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:base}})
   if(path.endsWith('/git/commits/'+base))return Response.json({tree:{sha:tree}})
   if(path.endsWith('/git/trees/'+tree))return Response.json({tree:[],truncated:false})
   if(path.endsWith('/git/trees'))return Response.json({sha:tree})
   if(path.endsWith('/git/commits'))return Response.json({sha:head})
   if(path.endsWith('/git/refs'))return Response.json({ref:body.ref,object:{sha:head}})
   if(path.endsWith('/pulls'))return Response.json({number:120,draft:true})
   throw Error('Unexpected provider request')
 }
 const request=async(path,body,extra={})=>{
   const text=body?JSON.stringify(body):undefined
   const headers={cookie:[...cookies.values()].join('; '),...(body?{
    origin,'content-length':String(Buffer.byteLength(text)),'content-type':'application/json','sec-fetch-site':'same-origin','x-skills-sync':'1'
   }:{}),...extra}
   const res=await ownerRequest(new Request(endpoint+path,{method:body?'POST':'GET',headers,body:text}),config,send)
   for(const cookie of res.headers.getSetCookie()){
     assert.match(cookie,/^__Host-skills-.*Path=\/; HttpOnly; Secure; SameSite=(Strict|Lax)/)
     assert.ok(!cookie.includes(access)&&!cookie.includes(app.client_secret))
     const key=cookie.split('=')[0]
     if(cookie.includes('Max-Age=0'))cookies.delete(key)
     else cookies.set(key,cookie.split(';')[0])
   }
   const output=await res.clone().text()
   assert.ok(!output.includes(access)&&!output.includes(app.client_secret))
   assert.match(res.headers.get('cache-control'),/no-store/)
   return res
 }
 async function register(){
   const start=await (await request('?action=register',{})).json()
   assert.equal(start.manifest.public,false)
   assert.deepEqual(start.manifest.default_permissions,{contents:'write',pull_requests:'write'})
   assert.deepEqual(start.manifest.callback_urls,[endpoint])
   const state=new URL(start.url).searchParams.get('state')
   return request('?state='+state+'&code='+fresh())
 }
 async function authorize(){
   const start=await (await request('?action=login&page=https://example.org',{})).json()
   const params=new URL(start.url).searchParams
   assert.equal(params.get('redirect_uri'),endpoint)
   assert.equal(params.get('code_challenge_method'),'S256')
   challenge=params.get('code_challenge')
   return request('?state='+params.get('state')+'&code='+fresh())
 }
 return {db,request,register,authorize,calls,mutations,cookies,config}
}
test('production, missing configuration, wrong origin and unconfirmed callers cannot write',async()=>{
 const h=setup()
 assert.equal((await handler.fetch(new Request(endpoint))).status,503)
 assert.equal((await h.request('?action=publish',selected)).status,401)
 for(const bad of [{origin:'https://example.test'},{'sec-fetch-site':'cross-site'},{'x-skills-sync':'0'},{'content-type':'text/plain'}]){
   assert.equal((await h.request('?action=publish',selected,bad)).status,403)
 }
 assert.deepEqual(h.calls,[])
})
test('login state, app ownership and permissions are mandatory',async()=>{
 const h=setup()
 await h.request('?action=register',{})
 const denied=await h.request('?code=invalidstate&state=other')
 assert.match(denied.headers.get('location'),/#github-denied$/)
 assert.deepEqual(h.calls,[])
 for(const changes of [{owner:{...owner,id:111}},{permissions:{...perms,actions:'write'}}]){
   const k=setup()
   Object.assign(k.db.app,changes)
   assert.match((await k.register()).headers.get('location'),/#github-denied$/)
   assert.equal(k.cookies.size,0)
 }
})
test('OAuth with PKCE allows the owner to create one draft, keeping the test branch separate',async()=>{
 const h=setup()
 assert.equal((await h.register()).headers.get('location'),'https://github.com/apps/owner-app/installations/new')
 assert.equal((await h.authorize()).headers.get('location'),'/Skills/curated/#github-sync')
 assert.equal((await (await h.request('?action=status')).json()).signedIn,true)
 assert.equal((await h.request('?action=read',{})).status,200)
 assert.equal((await h.request('?action=publish',{...selected,confirm:'no'})).status,409)
 assert.equal(h.mutations.length,0)
 assert.equal((await h.request('?action=publish',selected)).status,200)
 assert.equal(h.mutations.length,4)
 assert.deepEqual(h.mutations[0][1].tree.map(e=>e.path),[fileName])
 assert.equal(h.mutations[2][1].ref,'refs/heads/review/shared-library-'+base)
 assert.equal(h.mutations[3][1].draft,true)
 assert.equal(h.mutations[3][1].base,'main')
 assert.equal((await h.request('?action=logout',{})).status,200)
 assert.equal((await h.request('?action=publish',selected)).status,401)
})
test('wrong user, extra repos, revoked installation and changed account fail closed at write time',async()=>{
 for(const alter of [
   d=>d.user={...owner,id:42},
   d=>d.user={...owner,login:'not-owner'},
   d=>d.repos.push(repo),
   d=>d.repos=[{...repo,id:9999}],
   d=>d.installation.repository_selection='all',
   d=>d.installation.suspended_at='today',
   d=>d.installation.permissions={...perms,administration:'write'}
 ]){
   const h=setup()
   await h.register();await h.authorize()
   alter(h.db)
   assert.equal((await h.request('?action=publish',selected)).status,403)
   assert.equal(h.mutations.length,0)
   assert.equal((await (await h.request('?action=status')).json()).signedIn,false)
 }
})
test('a different GitHub account cannot complete sign-in',async()=>{
 const h=setup()
 await h.register()
 h.db.user={id:1,login:'another'}
 assert.match((await h.authorize()).headers.get('location'),/#github-denied$/)
 assert.equal((await h.request('?action=read',{})).status,401)
})
test('tampered session and rotated protection key are rejected',async()=>{
 const h=setup()
 await h.register();await h.authorize()
 const key='__Host-skills-session'
 h.cookies.set(key,h.cookies.get(key).slice(0,-7)+'invalid')
 assert.equal((await h.request('?action=publish',selected)).status,401)
 await h.authorize()
 h.config.key=randomBytes(32).toString('hex')
 assert.equal((await h.request('?action=publish',selected)).status,401)
 assert.deepEqual(h.mutations,[])
})
