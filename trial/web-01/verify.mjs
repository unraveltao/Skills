import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
const errs=[]
page.on('pageerror',e=>{errs.push(e.message);console.log('JSERR',e.stack)})
page.setDefaultTimeout(4500)
const goto=f=>page.goto(pathToFileURL(f||'Unravel-Skills-Preview.html').href)
const click=act=>page.locator('[data-act="'+act+'"]:visible').first().click()
const get=async(sel,path)=>{let event=page.waitForEvent('download');await page.locator(sel).first().click();let f=await event;await f.saveAs(path)}
const shot=async id=>{let b=await page.screenshot({type:'jpeg',quality:78,path:'out/'+id+'.jpg'});for(let s of b.toString('base64').match(/.{1,2400}/g))console.log(id+' '+s)}
try{
 await goto()
 await shot('HOME')
 const tile=page.locator('.tile').first(),rect=await tile.boundingBox()
 await page.mouse.move(rect.x+35,rect.y+24);await page.mouse.down();await page.mouse.move(rect.x+50,rect.y+4,{steps:5});await page.mouse.up()
 assert.notEqual((await tile.boundingBox()).x,rect.x)
 await click('lib');await page.fill('#search','里程碑');await click('add:22')
 assert.equal(await page.locator('.node').count(),1)
 await click('add:23');await click('undo')
 assert.equal(await page.locator('.node').count(),1)
 console.log('PASS · drag, search, create from one Skill, insert and undo')
 for(let i=0;i<3;i++){
  await goto();await page.locator('.intro [data-act="tpl"]').click();await click('start:'+i)
  if(i===0){
   await click('select:n8')
   await page.selectOption('#rule','required')
   await page.selectOption('#rule','advisory')
   await shot('CANVAS')
   await click('connect:n3');await click('select:n5');await click('export')
   assert.match(await page.innerText('dialog'),/绕过/)
   await click('close');await click('undo');await click('select:n8');assert.equal(await page.inputValue('#title'),'视觉层级')
   await page.fill('#body','保留手写批注和纸飞机。示例：<b> & </script> $&')
   await get('[data-act="json"]','copy.json')
   await page.setInputFiles('#file','copy.json');await click('replace')
   await click('select:n8');assert.match(await page.inputValue('#body'),/手写批注/)
   console.log('PASS · advisory control, bypass rejected, JSON round trip')
  }
  await click('export')
  const dir='trial'+i,cli=dir+'.zip',web=dir+'web.zip'
  await get('[data-act="pack"]',web)
  await page.locator('dialog [data-act="cli"]').click()
  await get('[data-act="bundle"]',cli)
  execFileSync('unzip',['-q',cli,'-d',dir])
  const run=(...a)=>execFileSync(process.execPath,['uskill.cjs',...a],{cwd:dir,encoding:'utf8'})
  console.log(i,run('check').trim(),run('build').trim())
  let data=JSON.parse(fs.readFileSync(dir+'/workflow.json','utf8'))
  const file=dir+'/'+data.slug+'.zip'
  assert.deepEqual(fs.readFileSync(file),fs.readFileSync(web))
  assert.match(execFileSync('unzip',['-p',web,data.slug+'/SKILL.md'],{encoding:'utf8'}),/等待人工审批/)
  await goto(dir+'/index.html')
  assert.equal(await page.locator('.namebtn strong').innerText(),data.name)
  if(!i){await click('select:n8');assert.match(await page.inputValue('#body'),/纸飞机/)}
  data.edges.push(['n3','n5']);fs.writeFileSync(dir+'/bad.json',JSON.stringify(data))
  assert.equal(spawnSync(process.execPath,['uskill.cjs','check','bad.json'],{cwd:dir}).status,1)
  console.log('PASS · identical ZIP, CLI negative, offline reload',data.slug)
 }
 await page.setViewportSize({width:390,height:844});await goto()
 const width=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await width();await page.locator('.intro [data-act="tpl"]').click();await width()
 await click('start:0');await width();await click('right');await width();await page.locator('.right [data-act="hide"]').click()
 await click('export');await width()
 assert.deepEqual(errs,[])
 console.log('PASS · mobile widths and console')
}finally{await browser.close()}
