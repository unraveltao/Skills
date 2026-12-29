import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const p=await browser.newPage({viewport:{width:1100,height:1100}}),errors=[];
 p.on('pageerror',e=>{console.log("JS_ERROR",e.message);errors.push(e.message)});
 await p.route(/^https?:/,r=>r.abort());
 p.setDefaultTimeout(9000);
 await p.goto(pathToFileURL('Postcard-K.html').href);
 const frames=[0,1].map(i=>p.frameLocator('iframe').nth(i));
 async function shot(id){
  const img=await p.screenshot({type:'jpeg',quality:88,path:'out/'+id+'.jpg',clip:{x:128,y:120,width:844,height:908}});
  for(const part of img.toString('base64').match(/.{1,2400}/g))console.log(id+' '+part)
 }
 await p.waitForTimeout(600);
 console.log("BOX",await p.locator('main').boundingBox());
 for(const f of frames){
  const old=await f.locator('.lamp').count();
  await f.locator('#sky').click({position:{x:80,y:76}});
  assert.equal(await f.locator('.lamp').count(),old+1);
  assert(await f.locator('h2 svg').first().isVisible());
  console.log('EDITOR',await f.locator('#note').evaluate(e=>[e.clientHeight,getComputedStyle(e).lineHeight]));
 }
 await p.waitForTimeout(450);await shot('EDIT');
 await p.click('#demo');await p.waitForFunction(()=>!document.querySelector('#demo').disabled);
 for(const f of frames){
  await f.locator('#receipt').waitFor({state:'visible'});
  console.log('RECEIPT',await f.locator('#copy').evaluate(e=>[e.clientHeight,e.scrollHeight,e.textContent,getComputedStyle(e).overflow,innerWidth]));
 }
 await shot('RESULT');
 await p.click('#first');assert.equal(await p.locator('iframe:visible').count(),1);
 await p.click('#second');assert.equal(await p.locator('iframe:visible').count(),1);
 await p.click('#reset');await p.waitForTimeout(480);
 console.log('AFTER RESET',await p.locator('main').getAttribute('data-active'),await p.locator('iframe:visible').count(),await p.locator('#msg').textContent());
 for(const f of frames){console.log('AFTER', (await f.locator('body').innerText()).slice(-120));await f.locator('#note').waitFor({state:'visible'});assert(await f.locator('#note').isVisible())}
 await p.setViewportSize({width:390,height:844});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=390));
 assert.equal(errors.length,0)
}finally{await browser.close()}