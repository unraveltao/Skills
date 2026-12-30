import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createWorkflow } from '../src/compose/profiles.ts'
import { serializeLibrary, publicCopy, combine, parseLibrary, forSharing, project, fileName, endpoint } from '../src/visual/library-data.ts'
import { remoteLibrary, branchPrefix, repositoryPath as root } from '../src/visual/library-remote.ts'
import { publishSelection, handleSync } from '../cli/library-sync.ts'

const base='1'.repeat(40),tree='2'.repeat(40),head='3'.repeat(40),next='4'.repeat(40)
const branch=branchPrefix+base
const repo={kind:'repository',url:'https://github.com/owner/example'}
const skill={kind:'skill',repo:repo.url,path:'skills/目录/SKILL.md',branch:'dev/one'}
const template=publicCopy(createWorkflow('blank','private-local-id'))
const items=[repo,skill,template]
const request=(items,head=base)=>JSON.stringify({items,head,confirm:'Share publicly on '+project})
const expected='refs/heads/'+branch

function fixture({stored=[],pending=false,owner='unraveltao',draft=true,fail='',truncated=false}={}) {
  const writes=[]
  const pr={draft,number:123,head:{ref:branch,repo:{full_name:project},sha:head},
    base:{ref:'main'},user:{login:owner},state:'open'}
  const api=async(path,method='GET',body)=>{
    if(path==='/user')return {login:owner}
    assert.ok(path.startsWith(root+'/'))
    const route=path.slice(root.length)
    if(method!=='GET'){
      writes.push({route,method,body})
      if(fail===route)throw Error('interrupted')
      if(route==='/git/trees')return {sha:next}
      if(route==='/git/commits')return {sha:next}
      if(route==='/git/refs'||route==='/git/'+expected)return {ref:expected,object:{sha:next}}
      if(route==='/pulls')return {draft:true,number:123}
    }
    if(route==='/pulls?state=open&base=main&per_page=100')return pending?[pr]:[]
    if(route==='/pulls/123')return pr
    if(route==='/git/ref/heads/main')return {object:{sha:base}}
    if(route==='/git/commits/'+head||route==='/git/commits/'+base)return {tree:{sha:tree}}
    if(route==='/git/trees/'+tree)return {truncated,tree:stored.length?[{type:'blob',path:fileName,sha:head,mode:'100644'}]:[]}
    if(route==='/git/blobs/'+head)return {content:Buffer.from(serializeLibrary(stored)).toString('base64'),encoding:'base64'}
    assert.fail(route)
  }
  return {api,writes}
}

test('minimal library round trip retains the workflow and strips the browser ID',()=>{
  const json=serializeLibrary(items)
  assert.deepEqual(parseLibrary(json),items)
  assert.ok(!json.includes('private-local-id'))
  assert.deepEqual(combine(items,items),items)
  assert.throws(()=>combine(items,[{...skill,branch:'main'}]),/Conflicting/)
  const changed=structuredClone(template)
  changed.workflow.budget.time=0
  changed.workflow.budget.tokens++
  assert.throws(()=>combine(items,[changed]),/Conflicting/)
})
test('rejects unreviewed fields, paths, pending policy changes and oversized libraries',()=>{
  for(const invalid of [{...repo,url:'https://github.com/example/demo?token=abc'},
    {...repo,details:{}},{...skill,path:'../SKILL.md'},{...skill,branch:'..'},
    {...template,workflow:{...template.workflow,revision:2}},
    {...template,workflow:{...template.workflow,approvalPolicy:[]}}])
    assert.throws(()=>serializeLibrary([invalid]))
  assert.throws(()=>serializeLibrary([skill,skill]),/Duplicate/)
  assert.throws(()=>parseLibrary(' '.repeat(921601)),/900 KiB/)
  assert.throws(()=>parseLibrary('{"items":[],"items":[]}'),/Duplicate/)
  for(const title of ['file:///private','ghp_'+'x'.repeat(32),'https://host/?token=example']){
    assert.throws(()=>forSharing([{...template,workflow:{...template.workflow,title}}]),/credential/)
  }
})
test('writes only the single library file on a new review branch and opens a draft',async()=>{
  const {api,writes}=fixture()
  assert.deepEqual(await publishSelection(request(items),api),{number:123,head:next})
  assert.deepEqual(writes.map(w=>w.route),['/git/trees','/git/commits','/git/refs','/pulls'])
  assert.deepEqual(writes[0].body,{base_tree:tree,tree:[{path:fileName,type:'blob',mode:'100644',content:serializeLibrary(items)}]})
  assert.deepEqual(writes[1].body.parents,[base])
  assert.equal(writes[2].body.ref,expected)
  assert.equal(writes[3].body.draft,true)
  assert.equal(writes[3].body.base,'main')
  assert.equal(writes[3].body.head,branch)
})
test('subsequent sync keeps previous items and fast-forwards the same draft',async()=>{
  const {api,writes}=fixture({pending:true,stored:[repo,skill]})
  await publishSelection(request([template],head),api)
  assert.deepEqual(parseLibrary(writes[0].body.tree[0].content),items)
  assert.deepEqual(writes[1].body.parents,[head])
  assert.deepEqual(writes[2],{method:'PATCH',route:'/git/'+expected,body:{sha:next,force:false}})
  assert.equal(writes.length,3)
})
test('stale heads, collisions, unapproved requests, non-drafts and invalid accounts do not write',async()=>{
  for(const [input,opts] of [
    [request([skill],next),{}],[request(items),{stored:items}],
    [request([{...skill,branch:'other'}]),{stored:[skill]}],
    [request([repo]),{owner:'elsewhere'}],[request([repo]),{truncated:true}],
    [request([repo]),{pending:true,draft:false}],[request([]),{}],
    [request(items).replace('Share publicly','Skip'),{}],
    [JSON.stringify({...JSON.parse(request(items)),ref:'main'}),{}]
  ]){
    const {api,writes}=fixture(opts)
    await assert.rejects(publishSelection(input,api))
    assert.deepEqual(writes,[])
  }
})
test('a missing draft response leaves an actionable recovery message',async()=>{
  const {api,writes}=fixture({fail:'/pulls'})
  await assert.rejects(publishSelection(request(items),api),/public branch review\/library-data-.*Do not resubmit/)
  assert.equal(writes.length,4)
})
test('a missing library is distinct from an incomplete or ambiguous response',async()=>{
  const {api}=fixture()
  assert.deepEqual((await remoteLibrary(path=>api(root+path))).items,[])
  await assert.rejects(remoteLibrary(async()=>Array(100).fill({})),/unique/)
  await assert.rejects(remoteLibrary(async()=>{throw Error('network')}),/network/)
})
test('loopback HTTP boundary rejects foreign origins, simple forms and missing custom headers',async t=>{
  let host
  const {api,writes}=fixture()
  const server=createServer((req,res)=>handleSync(req,res,host,api))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  host='127.0.0.1:'+server.address().port
  const origin='http://'+host
  const headers={origin,'Sec-Fetch-Site':'same-origin','X-Skills-Sync':'1','Content-Type':'application/json'}
  const post=overrides=>fetch(origin+endpoint,{method:'POST',headers:{...headers,...overrides},body:request(items)})
  for(const override of [{origin:'https://example.org'},{'Sec-Fetch-Site':'cross-site'},{'X-Skills-Sync':''},{'Content-Type':'text/plain'}]){
    assert.equal((await post(override)).status,403)
  }
  assert.equal(writes.length,0)
  assert.equal((await post({})).status,200)
  assert.equal(writes.length,4)
})
