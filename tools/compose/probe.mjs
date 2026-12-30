// Test only the existing offline fixture. Never commit an altered page.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [source, out] = process.argv.slice(2);
const url = pathToFileURL(source).href;
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const page = await browser.newPage({viewport:{width:1366, height:850}});
  await page.route(/^https?:/, route => route.abort());
  page.setDefaultTimeout(7000);
  const el = id => page.locator('#'+id);
  const key = k => page.keyboard.press(k);
  const state = value => page.waitForSelector('#status[data-state="'+value+'"]');
  const save = (name, data) => writeFileSync(out+'/'+name+'.json', JSON.stringify(data,null,2));
  const values = () => page.locator('select').evaluateAll(xs=>xs.map(x=>x.value));
  const tools = () => page.locator('.chips').allTextContents();
  const shot = name => page.screenshot({path:out+'/'+name+'.png',fullPage:true});
  const trace = [];
  async function focus(id) {
    const active = await page.evaluate(() => {
      const e = document.activeElement;
      return [e.id,e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none'];
    });
    assert.deepEqual(active,[id,true]);
    trace.push(id);
  }
  await page.goto(url);
  await el('swap').evaluate(button => button.tabIndex = -1);
  await key('Tab');
  const first = await page.evaluate(()=>document.activeElement.id);
  assert.equal(first,'m0');
  await assert.rejects(focus('swap'), {code:'ERR_ASSERTION'});
  save('skipped',{expected:'swap',actual:first,fixture:'temporary tabindex=-1',status:'fail'});

  await page.goto('about:blank');
  await page.goto(url);
  const initial = ['Vega Pro','v3.1','Lyra Mini','v2.4'];
  const swapped = ['Lyra Mini','v2.4','Vega Pro','v3.1'];
  const seats = await tools();
  assert.deepEqual(await values(),initial);
  assert.match(seats.join('|'),/Python.*Terminal.*\|.*Web search/s);
  assert(await el('start').isDisabled());
  await shot('original');
  const names = [];
  async function checkNames() {
    for (const e of await page.locator('button:visible,select:visible,input:visible').all()) {
      const id = await e.getAttribute('id');
      const expected = ({m0:'Seat A model',v0:'Seat A version',m1:'Seat B model',v1:'Seat B version',
        fail:'Simulate a timeout on the next check',swap:'Swap models',check:'Check network',
        start:'Start challenge →',reset:'Reset demo',back:'Back to setup'})[id];
      assert(expected, 'missing expected name '+id);
      const snapshot = await e.ariaSnapshot();
      assert(snapshot.includes('"'+expected+'"'),snapshot);
      names.push({id,expected,snapshot});
    }
  }
  await checkNames();
  await key('Tab'); await focus('swap'); await key('Enter');
  assert.deepEqual(await values(),swapped);
  assert.deepEqual(await tools(),seats);
  for (const id of ['m0','v0','m1','v1','check']) { await key('Tab'); await focus(id); }
  await key('Enter'); await state('busy'); await state('error'); await focus('check');
  assert(await el('start').isDisabled());
  assert.deepEqual(await values(),swapped);
  assert.equal(await el('check').innerText(),'Retry check');
  await shot('timeout');
  await key('Enter'); await state('ready'); await key('Tab'); await focus('start');
  assert(await el('start').isEnabled());
  assert.deepEqual(await values(),swapped);
  await shot('recovered');
  await key('Enter'); await state('live'); await focus('back');
  await checkNames();
  await key('Enter'); await focus('swap');
  await el('check').click(); await state('busy'); await el('swap').click();
  await page.waitForTimeout(1800);
  assert(await el('start').isDisabled());
  assert.deepEqual(await values(),initial);
  save('keyboard',{trace,initial,swapped,seats,timeoutBlocked:true,retry:true,staleBlocked:true});
  save('names',names);
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  const widths = [];
  for (const before of [true,false]) {
    if (!before) await el('swap').click();
    assert.deepEqual(await values(),before?initial:swapped);
    const width = await page.evaluate(()=>document.documentElement.scrollWidth);
    assert(width<=390,'overflow: '+width);
    widths.push(width);
  }
  await shot('narrow');
  save('narrow',{viewport:390,widths,swapped});
  console.log('D1 browser PASS', JSON.stringify({trace,widths,firstWrongFocus:first,names:names.length}));
} finally {
  await browser.close();
}
