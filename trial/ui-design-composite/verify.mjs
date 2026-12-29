import { chromium } from 'playwright-core'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
let fonts=['@fontsource-variable/inter','@fontsource/caveat'].map(f=>'node_modules/'+f+'/')
console.log('font info',fonts.map(f=>fs.readdirSync(f+'files').filter(s=>s.includes('-latin-')&&!s.includes('ext')&&s.endsWith('normal.woff2')).slice(0,12)))
const read=f=>fs.readFileSync(f,'utf8')
const emit=(id,buf)=>{console.log('HASH',id,createHash('sha256').update(buf).digest('hex'));for(let b of buf.toString('base64').match(/.{1,2376}/g))console.log('X'+id+' '+b)}
const woff=(i,file)=>fs.readFileSync(fonts[i]+'files/'+file).toString('base64')
let h=read('canvas.html').replace('INTER_DATA',woff(0,'inter-latin-wght-normal.woff2')).replace('CAVEAT_DATA',woff(1,'caveat-latin-500-normal.woff2')).replace('FONT_LICENSES',()=>fonts.map(f=>read(f+'LICENSE').replace(/--/g,'—')).join('\n'))
const name='out/UI-Design-Composite-EN.html'
fs.writeFileSync(name,h);assert.doesNotMatch(h,/\p{Script=Han}/u);emit('HTML',Buffer.from(h));console.log('digest',createHash('sha256').update(h).digest('hex'))
const browser=await chromium.launch({channel:'chrome',headless:true})
let page=await browser.newPage({viewport:{width:1672,height:955}}),errors=[]
page.setDefaultTimeout(3800)
page.on('pageerror',e=>{console.log('JSERR',e.message,e.stack.slice(0,160));errors.push(e.message)})
const click=a=>page.locator('[data-a="'+a+'"]:visible').first().click()
const shot=async (k)=>{let b=await page.screenshot({path:'out/'+k+'.jpg',type:'jpeg',quality:k==='MAIN'?82:63});if(['MAIN','SIM'].includes(k))emit(k,b)
 const bad=await page.evaluate(()=>Array.from(document.querySelectorAll('.node .nlabel,.node small,.piece,.rightbar .button,.tag,.scenes button,#drawer .button')).filter(x=>x.clientWidth>0&&(x.scrollWidth>x.clientWidth+1||x.closest('.node')&&x.getBoundingClientRect().right>x.closest('.node').getBoundingClientRect().right-4)).map(x=>x.textContent));console.log(k,'overflow',bad);assert.deepEqual(bad,[])}
const save=async(a,path)=>{let e=page.waitForEvent('download');await click(a);await (await e).saveAs(path)}
try{
 await page.goto(pathToFileURL(name).href);await page.evaluate(()=>document.fonts.ready)
 await shot('MAIN')
 assert.equal(await page.locator('.gate').count(),3)
 await page.locator('.gate[data-a="open:g1"]').click();assert.match(await page.innerText('#drawer'),/Pending/);await click('close')
 await page.locator('.node[data-id="ideas"] .nest').click();await shot('LAB')
 await click('board:2');await shot('TEST')
 await page.locator('.node[data-id="control"] .nest').click();await shot('RULE')
 await click('sim')
 for(let [s,w] of [['better','Iterate'],['regress','Roll back'],['same','Iterate'],['same','Switch strategy'],['missing','Get evidence'],['blocked','Pause']]){
  await click('case:'+s);assert.match(await page.innerText('#decision'),new RegExp(w))
  if(s==='regress')await shot('SIM')
 }
 console.log('PASS routing and strategy')
 await click('restart');await click('case:ok');assert.match(await page.innerText('#decision'),/still required/)
 await click('restart');await click('case:lost');assert.match(await page.innerText('#decision'),/Roll back/)
 await click('restart');await click('case:cost');assert.match(await page.innerText('#decision'),/Pause/)
 await click('close');await click('menu');await page.locator('.pop [data-a="board:0"]').click()
 await click('export');await save('pack','out/ui-design-composite.zip')
 emit('ZIP',fs.readFileSync('out/ui-design-composite.zip'))
 assert.doesNotMatch(execFileSync('unzip',['-p','out/ui-design-composite.zip'],{encoding:'utf8'}),/\p{Script=Han}/u)
 console.log('PASS English HTML and all ZIP entries')
 const json=JSON.parse(execFileSync('unzip',['-p','out/ui-design-composite.zip','ui-design-composite/workflow.json'],{encoding:'utf8'}))
 assert.deepEqual(json.approvals,[]);assert.equal(json.budget.rounds,8);assert.ok(json.notes.deps.startsWith('Check what'));assert.match(execFileSync('unzip',['-p','out/ui-design-composite.zip','ui-design-composite/references/flow.md'],{encoding:'utf8'}),/Check what changes/)
 assert.equal(Object.values(json.nodes).filter(n=>n.icon==='lock').length,3)
 for(let [a,b] of json.links)assert.ok(json.nodes[a]&&json.nodes[b]&&json.nodes[a].board===json.nodes[b].board)
 console.log('PASS graph and ZIP',Object.keys(json.nodes).length,json.links.length)
 await click('close')
 await page.locator('.node[data-id="ask"]').click();await page.fill('#memo','Keep thin lines and notes');await click('savememo:ask')
 await click('menu');await page.locator('.pop [data-a="json"]').click();await page.waitForTimeout(70)
 await click('undo');await click('redo')
 await click('menu');let d=page.waitForEvent('download');await page.locator('.pop [data-a="json"]').click();await (await d).saveAs('draft.json')
 assert.equal(JSON.parse(read('draft.json')).notes.ask,'Keep thin lines and notes')
 await page.setInputFiles('#uploader','draft.json');await page.waitForTimeout(250)
 assert.match(await page.innerText('#toast'),/imported/)
 console.log('PASS note import and undo')
 await page.setViewportSize({width:390,height:844})
 await page.locator('.rightbar [data-a=sim]').click()
 await click('case:missing');assert.match(await page.innerText('#decision'),/UNKNOWN/)
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[]);console.log('PASS narrow view and console')
}finally{await browser.close()}