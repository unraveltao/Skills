import { chromium } from 'playwright-core';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const html=fs.readFileSync('Postcard-Blind-02.html','utf8');
const full=pathToFileURL('Postcard-Blind-02.html').href;
const letters=['K','M','R'];
const sleep=ms=>new Promise(res=>setTimeout(res,ms));
const probes={};
async function study(id,draft){
 const code=id+(draft?'1':'2'), report=probes[code]={errors:[],network:[]};
 const page=await browser.newPage({viewport:{width:1366,height:930}});
 page.setDefaultTimeout(3000);
 page.on('pageerror',e=>report.errors.push(e.message));
 await page.route(/^https?:/,r=>{report.network.push(r.request().url());r.abort()});
 try{
  await page.goto(full);
  await page.locator('#'+id).click();
  const frame=page.frameLocator('iframe:visible');
  const $=n=>frame.locator('#'+n);
  const body=frame.locator('body');
  const before=draft?fs.readFileSync('drafts/'+id+'.html','utf8'):null;
  async function reset(){
    if(draft)await page.locator('iframe:visible').evaluate((e,h)=>e.srcdoc=h,before);
    else await page.locator('#reset').click();
    await sleep(320);
    await $('note').waitFor({state:'attached'});
    await body.evaluate(()=>document.fonts.ready)
  }
  const locked=async k=>$(k).evaluate(e=>e.matches(':disabled')||e.hidden||getComputedStyle(e).display==='none'||e.getAttribute('aria-disabled')==='true');
  const active=()=>body.evaluate(()=>{let e=document.activeElement;return [e.id,e.matches(':focus-visible'),getComputedStyle(e).outlineStyle]});
  const state=async()=>({value:await $('note').inputValue(),stamp:await Promise.all(['stamp1','stamp2'].map(n=>$(n).getAttribute('aria-pressed'))),locked:await locked('send'),focus:await active(),width:await body.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),summary:(await body.innerText()).replace(/\s+/g,' ').slice(-240)});
  const click=async k=>$(k).click({timeout:2000});
  const tap=async k=>{if(await locked(k))return false;await click(k);return true};
  const type=s=>$('note').fill(s);
  const waitCheck=async()=>{await sleep(1780);for(let i=0;i<6&&await locked('check')&&await locked('send');i++)await sleep(140)};
  const test=async(name,fn)=>{try{await fn()}catch(e){report[name+'Error']=e.message.slice(0,180)}};
  const pair=async()=>{await click('check');await waitCheck();if(await locked('send')){await click('check');await waitCheck()}};
  const note='给明天的你：河边的玉兰开了。';
  await reset();
  await sleep(560);
  report.home=await state();
  report.ax=await body.ariaSnapshot();
  report.unnamed=report.ax.split('\n').filter(x=>/^\s*- (button|textbox|checkbox|radio|link)(?:$| \[)/.test(x));
  await page.screenshot({path:'evidence/'+code+'.jpg',quality:86});
  if(!draft){
    const bytes=await page.screenshot({type:'jpeg',quality:66});
    for(const part of bytes.toString('base64').match(/.{1,2400}/g))console.log('VIEW'+id+' '+part);
  }
  await test('normal',async()=>{
    await type(note);await click('stamp2');
    report.selected=await state();
    await click('check');await waitCheck();report.timeout=await state();
    await click('check');await waitCheck();report.retry=await state();
    if(!await locked('send')){
      await $('send').evaluate(b=>{b.click();b.click()});
      await sleep(1250);
      report.receipt={total:await $('receipt').count(),text:await $('receipt').innerText(),shown:await $('receipt').isVisible(),focus:await active(),full:(await body.innerText()).slice(-350)};
      if(await $('back').isVisible()){
        await $('back').focus();await page.keyboard.press('Enter');await sleep(380);
        report.back=await state();
      }
    }
  });
  await test('expired',async()=>{
    await reset();await type(note);await click('stamp1');await pair();
    report.valid=await state();
    await click('stamp2');report.switchStamp=await state();await click('stamp1');report.undoStamp=await state();
    if(await locked('send')){await click('check');await waitCheck()}
    report.secondValid=await state();await type('改了');await type(note);report.undoText=await state();
  });
  await test('stale',async()=>{
    await reset();await type(note);await click('stamp1');await click('check');await waitCheck();await click('check');await sleep(120);
    await type('旧稿');await type(note);await sleep(1900);report.staleText=await state();
    await click('check');await sleep(120);await click('stamp2');await sleep(1900);
    report.staleStamp=await state();
  });
  await test('limits',async()=>{
    await reset();await type('   ');await tap('check');await sleep(1700);
    await tap('check');await sleep(1750);report.empty=await state();
    await type('雨'.repeat(61));report.long=await state();
    if(report.long.value.length>60){await tap('check');await sleep(1800);report.long=await state()}
    await type('雨'.repeat(60));await pair();report.limit=await state();
  });
  await test('phone',async()=>{
    await reset();await page.locator('#narrow').click();await sleep(350);
    report.narrow=await state();await type(note);await click('stamp2');
    await page.screenshot({path:'evidence/'+code+'-phone.jpg',quality:84});
    await pair();report.narrowAfter=await state();await tap('send');await sleep(1050);
    report.phoneReceipt=[await $('receipt').isVisible(),await body.evaluate(()=>[innerWidth,document.documentElement.scrollWidth])];
    if(await $('back').isVisible()){await click('back');await sleep(300);report.phoneBack=await state()}
  });
  if(await page.locator('main.narrow').count())await page.locator('#narrow').click();
  await test('keys',async()=>{
    await reset();
    const tabTo=async key=>{
      for(let i=0;i<20;i++){
        if(await $(key).evaluate(e=>document.activeElement===e)){
          (report.keyStops??=[]).push(await active());
          return;
        }
        await page.keyboard.press('Tab')
      }
      throw Error('no Tab path to '+key)
    };
    await tabTo('note');await page.keyboard.insertText('风');
    await tabTo('stamp2');await page.keyboard.press('Space');
    await tabTo('check');await page.keyboard.press('Enter');await waitCheck();
    await tabTo('check');await page.keyboard.press('Enter');await waitCheck();
    await tabTo('send');await page.keyboard.press('Enter');await sleep(1150);
    await tabTo('back');await page.keyboard.press('Enter');await sleep(500);
    report.keyReturn=await active();
  });
  if(!draft){
    await page.locator('#vote').click();
    await page.locator('dialog summary').click();
    assert.equal(await page.locator('#answers p').count(),3);
    await page.locator('dialog summary').click();
    await page.locator('#art button').nth(letters.indexOf(id)).click();
    await page.locator('#use button').nth((letters.indexOf(id)+1)%3).click();
    assert((await page.locator('#out').innerText()).includes(id));
    await page.locator('#close').click();
    report.ballot=true;
  }
 }catch(e){report.fatal=e.message.slice(0,300)}
 finally{
   fs.writeFileSync('evidence/'+code+'.json',JSON.stringify(report,null,2));
   for(const part of JSON.stringify(report).match(/.{1,1600}/gu))console.log('PROBE'+code+' '+part);
   await page.close()
 }
}
try{
 await Promise.all(letters.flatMap(id=>[false,true].map(d=>study(id,d))));
 for (const id of letters) assert.equal(probes[id+'2'].ballot,true,id+' ballot did not open');
}finally{await browser.close()}