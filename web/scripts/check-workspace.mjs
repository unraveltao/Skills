import assert from 'node:assert/strict'

// Run on the built site with a fresh Playwright browser. The landing page must
// accept navigation even when its JavaScript module has not executed yet.
export async function checkWorkspace(browser, base) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/Skills\/$/)
  const observations=[]
  for(const width of [1366,390]){
    const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:width===390?844:936}})
    try {
      const page=await context.newPage()
      page.setDefaultTimeout(5000)
      await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin ?
        route.continue() : route.abort())
      const go=async(control, target)=>{
        await control.focus()
        const expected=new URL(target,base)
        const navigation=page.waitForURL(url=>url.pathname===expected.pathname && url.search===expected.search)
        await page.keyboard.press('Enter')
        await navigation
        observations.push({width,target})
      }
      const button=name=>page.getByRole('button',{name,exact:true})
      await page.goto(base)
      await go(button('Browse templates'),'templates/')
      await go(page.getByRole('button',{name:/^UI Design /}),'templates/ui-design/')
      await go(button('Open in Compose'),'compose/editor/?view=0')
      await page.goto(base+'templates/ui-design/')
      await go(button('Compose rules'),'compose/editor/?view=rules')
      await page.goto(base+'compose/')
      await go(page.getByRole('button',{name:/^Start blank /}),'compose/editor/?view=blank')
    } finally {await context.close()}
  }
  return observations
}
