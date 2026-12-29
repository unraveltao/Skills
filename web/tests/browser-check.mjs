// Exercise the compiled, shared modules in a real browser without any private UI assets.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {writeFileSync,mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

export async function checkBrowser(chromium) {
  const build=new URL('../.cli-build/',import.meta.url)
  const server=createServer(async (req,res)=>{
    if(req.url==='/') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Workflow storage test</title>');return}
    if(!/^\/(?:templates\/)?[a-z-]+\.(?:json|js)$/.test(req.url)){res.writeHead(404);res.end();return}
    try {
      const data=await readFile(new URL('src/compose'+req.url,build))
      res.setHeader('Content-Type',req.url.endsWith('.json')?'application/json':'text/javascript')
      res.end(data)
    } catch {res.writeHead(404);res.end()}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  let browser
  try {
    browser=await chromium.launch({channel:'chrome',headless:true})
    const ctx=await browser.newContext()
    const pages=await Promise.all([ctx.newPage(),ctx.newPage()])
    for(const p of pages) await p.goto('http://127.0.0.1:'+server.address().port)
    const base=await pages[0].evaluate(async()=>{
      const core=await import('/index.js'),db=await import('/browser.js')
      const draft=core.createWorkflow()
      draft.annotations[0].locked=true
      return db.saveNew(draft)
    })
    const responses=await Promise.all(pages.map((p,i)=>p.evaluate(async({base,i})=>{
      const db=await import('/browser.js')
      try {
        const next=await db.saveRevision(base,{...base,title:'Tab '+i})
        return next.revision
      }catch(e){return e.code}
    },{base,i})))
    assert.deepEqual(responses.sort(),[1,'CONFLICT'])
    await pages[1].reload()
    const saved=await pages[1].evaluate(async()=>{
      const db=await import('/browser.js')
      return db.loadWorkflow(db.recentId())
    })
    assert.equal(saved.id,base.id)
    assert.equal(saved.revision,1)
    const drafts=await pages[1].evaluate(async()=> (await import('/browser.js')).listDrafts())
    assert.deepEqual(drafts,[{id:saved.id,title:saved.title,revision:1}])
    assert.equal(await pages[0].evaluate(async saved=>{
      const db=await import('/browser.js')
      saved.revision++
      saved.annotations[0].text='wrong'
      try {await db.acceptImport({workflow:saved,report:null,original:''});return false}
      catch(e){return e.code}
    },saved),'LOCKED')
    const cwd=mkdtempSync(join(tmpdir(),'uskill-cross-'))
    const cli=fileURLToPath(new URL('cli/uskill.js',build))
    const run=(...args)=>{
      const p=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',timeout:15000})
      assert.equal(p.status,0,p.stdout+p.stderr)
      return JSON.parse(p.stdout)
    }
    writeFileSync(join(cwd,'B.json'),JSON.stringify(saved))
    writeFileSync(join(cwd,'title.json'),'[{"op":"title","value":"From CLI"}]')
    run('apply','B.json','--base','1','--patch','title.json')
    const b=readFileSync(join(cwd,'B.json'),'utf8')
    const hashes=await pages[1].evaluate(async raw=>{
      const core=await import('/index.js'),db=await import('/browser.js')
      const w=await db.acceptImport(await db.parseFile(new File([raw],'B.json')))
      const digests={}
      for(const mode of ['full','light']){
        const data=core.createPackage(w,mode)
        const sum=await crypto.subtle.digest('SHA-256',data)
        digests[mode]=[...new Uint8Array(sum)].map(b=>b.toString(16).padStart(2,'0')).join('')
      }
      return {digests,w}
    },b)
    assert.deepEqual(hashes.w,JSON.parse(b))
    for(const mode of ['full','light']){
      run('export','B.json','--mode',mode,'--out',mode+'.zip')
      const zip=readFileSync(join(cwd,mode+'.zip'))
      assert.equal(createHash('sha256').update(zip).digest('hex'),hashes.digests[mode])
    }
    console.log(JSON.stringify({browser:browser.version(),responses,lockedImport:'rejected',revision:hashes.w.revision,
      clientAndCli:hashes.digests,authorized:false}))
  } finally {
    await browser?.close()
    server.close()
    server.closeAllConnections()
  }
}
