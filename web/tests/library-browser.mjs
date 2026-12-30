import assert from 'node:assert/strict'
import { createWorkflow } from '../src/compose/profiles.ts'
import { publishSelection } from '../cli/library-sync.ts'
import { branchPrefix, repositoryPath as root } from '../src/visual/library-remote.ts'
import { endpoint, fileName, parseLibrary } from '../src/visual/library-data.ts'

// Two clean browser contexts. All outgoing GitHub requests and Git objects are fixtures.
export async function checkLibrary(browser,base,capture=async()=>{}) {
  const baseSha='1'.repeat(40),head='2'.repeat(40),blob='3'.repeat(40)
  let draft=false,content='',writes=0
  const results=[],errors=[]
  const owner='unraveltao'
  const api=async(path,method='GET',body)=>{
    if(path==='/user')return {login:owner}
    const route=path.slice(root.length)
    if(method!=='GET'){
      if(route==='/git/trees'){content=body.tree[0].content;return {sha:blob}}
      if(route==='/git/commits')return {sha:head}
      if(route==='/git/refs')return {ref:body.ref,object:{sha:head}}
      if(route==='/pulls'){draft=body.draft;return {draft,number:123}}
      throw Error(path)
    }
    if(route==='/pulls?state=open&base=main&per_page=100')return draft?[{
      draft,number:123,user:{login:owner},state:'open',base:{ref:'main'},
      head:{sha:head,ref:branchPrefix+baseSha,repo:{full_name:'unraveltao/Skills'}}
    }]:[]
    if(route==='/git/ref/heads/main')return {object:{sha:baseSha}}
    if(route.startsWith('/git/commits/'))return {tree:{sha:route.split('/').at(-1)}}
    if(route==='/git/trees/'+baseSha)return {tree:[],truncated:false}
    if(route==='/git/trees/'+head)return {tree:[{sha:blob,path:fileName,mode:'100644',type:'blob'}],truncated:false}
    if(route==='/git/blobs/'+blob)return {encoding:'base64',content:Buffer.from(content).toString('base64')}
    throw Error(path)
  }
  async function page(width) {
    const ctx=await browser.newContext({viewport:{width,height:width>500?920:844}})
    const p=await ctx.newPage()
    p.setDefaultTimeout(6500)
    p.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',async r=>{
      const req=r.request(),u=new URL(req.url())
      try{
        if(u.origin===new URL(base).origin){
          if(u.pathname!==endpoint)return r.continue()
          assert.equal(req.method(),'POST')
          assert.equal(req.headers()['x-skills-sync'],'1')
          writes++
          return r.fulfill({json:await publishSelection(req.postData(),api)})
        }
        assert.equal(u.origin,'https://api.github.com')
        assert.equal(req.method(),'GET')
        const name='example/collection'
        const path=u.pathname+u.search
        if(path==='/repos/'+name)return r.fulfill({json:{full_name:name,private:false,description:'Example',default_branch:'main',stargazers_count:5}})
        if(path.includes('/repos/'+name+'/git/trees/'))return r.fulfill({json:{
          tree:['readme','excluded'].map(n=>({path:'skills/'+n+'/SKILL.md',type:'blob',mode:'100644'})),truncated:false
        }})
        return r.fulfill({json:await api(path)})
      }catch(e){errors.push(e.message);return r.abort()}
    })
    return p
  }

  const a=await page(1366),b=await page(390)
  const at=async(p,path)=>{await p.goto(base+path);await p.locator('#librarySync:enabled').waitFor()}
  try{
    await at(a,'library/')
    await a.click('#addEntry')
    await a.fill('#repositoryUrl','https://github.com/example/collection')
    await a.click('#entryForm [type=submit]')
    await a.locator('#choices label').filter({hasText:'readme'}).locator('input').check()
    await a.click('#entryForm [type=submit]')
    await a.waitForSelector('#pickedEntries article')
    await at(a,'templates/')
    await a.click('#addEntry')
    await a.setInputFiles('#templateFile',{name:'template.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(createWorkflow('blank','private-source-workflow-123')))})
    await a.fill('#templateName','Review notes 中文')
    await a.click('#entryForm [type=submit]')
    await a.waitForSelector('#savedEntries article')
    await a.click('#librarySync')
    await a.waitForSelector('#syncList label')
    const boxes=a.locator('#syncList input')
    assert.equal(await boxes.count(),3)
    assert.equal(await a.locator('#syncList input:checked').count(),0)
    for(let i=0;i<3;i++)await boxes.nth(i).check()
    assert.ok(await a.isDisabled('#syncApply'))
    await a.check('#confirmPublic')
    await boxes.first().uncheck()
    assert.ok(await a.isDisabled('#syncApply'))
    await boxes.first().check()
    assert.equal(writes,0)
    await capture(a,'selection')
    await a.check('#confirmPublic')
    await a.click('#syncApply')
    await a.locator('#syncMessage').filter({hasText:'Saved 3'}).waitFor()
    assert.equal(writes,1)
    assert.deepEqual(parseLibrary(content).map(i=>i.kind).sort(),['repository','skill','template'])
    assert.equal(parseLibrary(content).find(i=>i.kind==='template').workflow.id,'shared-template')
    assert.ok(!/excluded|local-|private-source-workflow-123/.test(content))
    assert.equal(await a.locator('#syncList input:disabled').count(),3)
    results.push('Selection, explicit confirmation, public draft, no local identifiers and no duplicates')
    await at(b,'library/')
    assert.equal(await b.locator('#pickedEntries article').count(),0)
    await b.click('#librarySync')
    await b.click('#restoreMode')
    await b.click('#restoreAll')
    await capture(b,'restore')
    assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#syncDialog').scrollWidth<=document.querySelector('#syncDialog').clientWidth))
    await b.click('#syncApply')
    await b.locator('#syncMessage').filter({hasText:'Restored 3'}).waitFor()
    await b.click('#syncClose')
    await b.waitForSelector('#pickedEntries article')
    assert.match(await b.locator('#pickedEntries a').first().getAttribute('href'),/skills\/readme\/SKILL\.md$/)
    await at(b,'templates/')
    await b.waitForSelector('#savedEntries article')
    const [dl]=await Promise.all([b.waitForEvent('download'),b.click('[data-local-action=download]')])
    const chunks=[]
    for await(const c of await dl.createReadStream())chunks.push(c)
    const copy=JSON.parse(Buffer.concat(chunks).toString())
    const shared=parseLibrary(content).find(item=>item.kind==='template').workflow
    assert.equal(copy.title,'Review notes 中文')
    assert.notEqual(copy.id,shared.id)
    assert.deepEqual({...copy,id:shared.id},shared)
    results.push('Fresh browser retains the Skill and a complete, separately editable template across pages')
    await b.click('#librarySync')
    await b.click('#restoreMode')
    await b.waitForSelector('#syncList input:disabled',{state:'attached'})
    assert.equal(await b.locator('#syncList input:disabled').count(),3)
    assert.equal(writes,1)
    assert.deepEqual(errors,[])
    results.push('Restore is read-only and keeps all three existing items')
    return results
  }finally{
    for(const p of [a,b])await p.context().close()
  }
}
