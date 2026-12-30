import {test} from 'node:test'
import assert from 'node:assert/strict'
import {repositoryLink,candidate,sourceLink,discover,getDetails,getSkills} from '../src/visual/github.ts'

const repo=repositoryLink('https://github.com/owner/skills/tree/draft/folder?ignored=yes#section')
const item=(path,mode='100644',type='blob')=>({path,mode,type})
const metadata={full_name:'Owner/Skills',private:false,description:'My skills',default_branch:'release/v2',stargazers_count:1234,license:{spdx_id:'MIT'}}
function fixture(t,respond){
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    requests.push({url,init})
    return respond(url,init)
  })
  return requests
}

test('Find regular SKILL.md files at every depth, ignoring symlinks, folders, submodules and traversal',()=>{
  const tree=[item('SKILL.md'),item('a/one/SKILL.md','100755'),item('b/one/SKILL.md'),item('a/one/SKILL.md'),
    item('alias/SKILL.md','120000'),item('folder/SKILL.md','040000','tree'),item('module/SKILL.md','160000','commit'),
    item('refs/SKILL.md.txt'),item('other/skill.md'),item('SKILL.md.bak')]
  const found=discover(repo,{tree,truncated:false})
  assert.equal(found.truncated,false)
  assert.deepEqual(found.items.map(i=>i.title),['one','one','skills'])
  assert.equal(new Set(found.items.map(i=>i.key)).size,3)
  assert.notEqual(candidate(repo,'a/one/SKILL.md').key,candidate(repo,'A/one/SKILL.md').key)
  assert.throws(()=>candidate(repo,'folder/../SKILL.md'))
  assert.throws(()=>sourceLink(repo,'../main','SKILL.md'))
  assert.equal(sourceLink(repo,'release/v2','中文 #?%/SKILL.md'),'https://github.com/owner/skills/blob/release/v2/%E4%B8%AD%E6%96%87%20%23%3F%25/SKILL.md')
})
test('Partial trees stay partial and malformed GitHub responses cannot be reported as empty',()=>{
  assert.deepEqual(discover(repo,{tree:[],truncated:true}),{items:[],truncated:true})
  assert.equal(discover(repo,{tree:[item('bad/../SKILL.md')],truncated:false}).truncated,true)
  assert.throws(()=>discover(repo,{tree:[]}))
  assert.throws(()=>discover(repo,{message:'unavailable'}))
})

test('GitHub gets the normalized public identifier only, with the default branch encoded',async t=>{
  const requests=fixture(t,url=>Response.json(url.includes('/git/trees/')?{tree:[],truncated:false}:metadata))
  const signal=new AbortController().signal
  const details=await getDetails(repo,signal)
  assert.equal(details.license,'MIT')
  assert.equal(details.stars,1234)
  assert.equal(details.description,'My skills')
  await getSkills(repo,details,signal)
  assert.deepEqual(requests.map(r=>r.url),['https://api.github.com/repos/owner/skills','https://api.github.com/repos/owner/skills/git/trees/release%2Fv2?recursive=1'])
  for(const {init} of requests){
    assert.equal(init.credentials,'omit')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.redirect,'error')
    assert.deepEqual(Object.keys(init.headers),['Accept'])
  }
})
test('No invented license, star counts, private results or mismatched repository identity',async t=>{
  let result={...metadata,license:null,description:null,stargazers_count:0}
  fixture(t,()=>Response.json(result))
  const read=()=>getDetails(repo,new AbortController().signal)
  const details=await read()
  assert.equal(details.license,'Not reported')
  assert.equal(details.stars,0)
  result={...metadata,license:{spdx_id:'NOASSERTION'}}
  assert.equal((await read()).license,'Unidentified')
  for(const patch of [{private:true},{full_name:'someone/else'},{stargazers_count:-1},{default_branch:'../trick'}]){
    result={...metadata,...patch}
    await assert.rejects(read)
  }
})
test('Rate limits and missing repositories produce actionable errors',async t=>{
  let code=429
  fixture(t,()=>new Response('',{status:code}))
  const read=()=>getDetails(repo,new AbortController().signal)
  await assert.rejects(read,/limited/)
  code=404
  await assert.rejects(read,/public access/)
  code=502
  await assert.rejects(read,/502/)
})
test('Only an explicit empty repository maps to an empty tree, and license files are discovered without guessing',async t=>{
  let message='Unrelated conflict'
  fixture(t,()=>Response.json({message},{status:409}))
  const repoDetails={description:'',stars:0,license:'Unidentified',branch:'main',checkedAt:1}
  const read=()=>getSkills(repo,repoDetails,new AbortController().signal)
  await assert.rejects(read,/409/)
  message='Git Repository is empty.'
  assert.deepEqual((await read()).items,[])
  const result=discover(repo,{tree:[item('docs/LICENSE'),item('LICENSE.md'),item('a/SKILL.md')],truncated:false})
  assert.equal(result.licenseFile,'LICENSE.md')
  assert.equal(result.items.length,1)
})
