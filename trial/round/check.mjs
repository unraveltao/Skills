import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true});
const url=pathToFileURL('Ring-Blind-01.html').href;
const out={};
try{
  const page=await browser.newPage({viewport:{width:1366,height:930}});
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.abort());
  await page.goto(url);
  for(const entry of ['X','Y']){
    const report=out[entry]={};
    await page.locator('#'+entry).click();
    const frame=page.frameLocator('iframe:visible');
    const body=frame.locator('body');
    const wait=ms=>page.waitForTimeout(ms);
    const label=()=>body.innerText({timeout:2400});
    const active=()=>body.evaluate(()=>{const e=document.activeElement;return [e.id,e.innerText?.trim().slice(0,30),e.matches(':focus-visible'),getComputedStyle(e).outlineStyle]});
    await body.locator("button").first().waitFor({state:"attached"});
    await wait(300);
    report.initial=await label();
    await page.screenshot({path:'review/'+entry+'.jpg',quality:86});
    const img=await page.screenshot({type:'jpeg',quality:62});
    for(const chunk of img.toString('base64').match(/.{1,2600}/g))console.log('VIEW'+entry+' '+chunk);
    report.accessible=await body.ariaSnapshot();
    report.unlabelled=report.accessible.split('\n').filter(x=>/^-? *(?:- )?(button|combobox|checkbox|textbox|link)(?:$| \[)/.test(x));
    const reset=async()=>{await page.locator('#reset').click();await wait(320);await body.locator('button').first().waitFor({state:'attached'})};
    const select = {swap:'#swap',check:'#check',retry:'#check',start:'#start',back:'#back'};
    const get=k=>frame.locator(select[k]);
    const record=async()=>({text:await label(),focus:await active(),locked:await get('start').evaluate(e=>e.disabled||e.getAttribute('aria-disabled')==='true'||e.hidden),width:await body.evaluate(()=>document.documentElement.scrollWidth)});
    const tabTo=async k=>{
      for(let i=0;i<24;i++){
        if(await get(k).evaluate(e=>document.activeElement===e)){
          (report.tabStops??=[]).push(await active());
          return;
        }
        await page.keyboard.press('Tab');
      }
      throw Error("Tab cannot reach "+k);
    };
    try{
      await tabTo('swap');
      await page.keyboard.press('Enter');await wait(340);report.swapped=await record();
      await page.keyboard.press('Enter');await wait(340);report.restored=await record();
      await tabTo('check');await page.keyboard.press('Enter');await wait(3200);
      report.timeout=await record();
      await tabTo('retry');await page.keyboard.press('Enter');await wait(3200);
      report.retry=await record();
      await tabTo('start');await page.keyboard.press('Enter');await wait(550);
      report.playing=await label();report.playfocus=await active();
      await tabTo('back');await page.keyboard.press('Enter');await wait(350);
      report.back=await record();
    }catch(err){report.keyboardProblem=err.message.slice(0,240)}
    try{
      await reset();
      await get('check').click();await wait(3250);await get('retry').click();await wait(3300);
      report.beforeSwap=await record();
      await get('swap').click();await wait(350);
      report.afterGreen=await record();
    }catch(err){report.invalidateProblem=err.message.slice(0,240)}
    try{
      await reset();
      await get('check').click();await wait(3200);await get('retry').click();await wait(150);
      await get('swap').click({timeout:600});await wait(3450);
      report.late=await record();
    }catch(err){report.lateProblem=err.message.slice(0,240)}
    await reset();
    await page.locator('#size').click();
    await wait(350);
    report.narrow=await record();
    await get('swap').click();
    await wait(400);
    report.narrowAfter=await record();
    report.phoneWidth=await body.evaluate(()=>innerWidth);
    await page.screenshot({path:'review/'+entry+'-390.jpg',quality:85});
    if(await page.locator('main.phone').count())await page.locator('#size').click();
    await page.locator('#vote').click();
    await page.locator('dialog summary').click();
    assert((await page.locator('#rA').innerText()).length>3);
    assert((await page.locator('#rB').innerText()).length>3);
    await page.locator('dialog summary').click();
    await page.locator('#choices button').nth(entry==='X'?0:1).click();
    assert((await page.locator('#copied').innerText()).includes(entry));
    await page.locator('#close').click();
    for(const chunk of JSON.stringify(report).match(/.{1,1700}/gu))console.log("SAMPLE"+entry+" "+chunk);
  }
  console.log('ERRORS '+JSON.stringify(errors));
  fs.writeFileSync("observations.json",JSON.stringify({out,errors},null,2));
  assert.equal(errors.length,0);
}finally{await browser.close()}