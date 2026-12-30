import { canonical, checkLocator, digestBytes, maxResourceBytes, requireThat, stageContext, verifyResource,
  type Resource, type Workflow } from '../../compose'
import {download} from '../../compose/browser'
import {esc} from '../brand'
import {explain,get} from '../navigation'
import {btn,drawer,showError} from './controls'

const names=['Requirements','Design','Build & test','Handoff']
const count=(n:number,label:string)=>n+' '+label+(n===1?'':'s')

export async function contextPanel(w:Workflow,stage:number,isCurrent:()=>boolean){
  drawer('Stage context','layers','<p id="loadingStage">Reading checks…</p>',w.title)
  const pending=get('#loadingStage')
  const ctx=await stageContext(w,stage)
  if(!pending.isConnected||!isCurrent())return
  const loaded=ctx.checks.map(c=>`<h4>${esc(c.title)} · ${esc(c.level)}</h4><p>${esc(c.body)}</p>
    <p class="sub">${esc(c.id)} · ${esc(c.source)} · ${esc(c.condition)}</p>`)
  const switches=names.map((name,i)=>btn('stage:'+i,name,'button block'+(i===stage?' hot':'')))
  drawer('Stage context','layers',switches.join('')+`
    <h4>${names[stage]} · ${count(ctx.reads.length,'check')} loaded</h4>
    <p>Embedded checks only. No steps, model requests or external tools ran. All owner reviews are pending.</p>
    <div class="tint">Required across stages · ${ctx.required.map(esc).join(', ')||'None'}<br>
      ${count(ctx.locks.length,'locked item')} · ${count(ctx.budget.rounds,'round')} shared<br>
      ${count(ctx.pending.length,'pending component proposal')} in this stage</div>
    <button class="button hot block" id="contextDownload">Download context and read log</button>
    ${loaded.join('')||'<p>No module text is needed for this stage.</p>'}`,w.title+' · Revision '+w.revision)
  get('#contextDownload').onclick=()=>download('stage-'+stage+'.json',canonical(ctx))
}

// Decode a bounded PNG only. Other reference files can still be pinned by their exact bytes.
async function preview(bytes:Uint8Array,canvas:HTMLCanvasElement) {
  const signature=[137,80,78,71,13,10,26,10]
  if(bytes.length<33||!signature.every((b,i)=>bytes[i]===b))return
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const width=data.getUint32(16),height=data.getUint32(20)
  if(data.getUint32(8)!==13||data.getUint32(12)!==0x49484452||
    !width||!height||width>8192||height>8192||width*height>16000000)return
  const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}))
  try {
    const ratio=Math.min(1,300/image.width,220/image.height)
    canvas.width=Math.max(1,Math.round(image.width*ratio))
    canvas.height=Math.max(1,Math.round(image.height*ratio))
    const painter=canvas.getContext('2d')
    requireThat(painter,'Image preview unavailable.')
    painter.drawImage(image,0,0,canvas.width,canvas.height)
    canvas.hidden=false
  }finally{image.close()}
}

export function localReference(w:Workflow,target:string,commit:(edit:unknown)=>Promise<void>,existing?:Resource) {
  drawer(existing?'Check a local file':'Pin a local reference','image',`
    <form class="edit" id="localPin">
      <p>Choose a file up to 8 MiB. A small PNG preview stays in memory. The workflow stores a name, license and SHA-256 digest. Keep the original file separately.</p>
      ${existing?`<div class="tint">${esc(existing.locator)}<br>${esc(existing.version)}</div>`:''}
      <label>Local file<input type="file" id="referenceFile" required></label>
      <canvas hidden role="img" aria-label="Local PNG preview" class="referencePreview"></canvas>
      <p id="referenceStatus" role="status"></p>
      ${existing?'':`<label>Reference name<input name="locator" required maxlength="1024"></label>
        <label>License<input required name="license" maxlength="160"></label>
        <label class="optionLine"><input type="checkbox" name="locked">Lock reference</label>
        <p class="hint">Locking is permanent for this workflow. The preview is never exported.</p>
        <button class="button hot block" type="submit" disabled>Save reference</button>`}
    </form>`,w.title)
  const form=get<HTMLFormElement>('#localPin')
  const input=get<HTMLInputElement>('#referenceFile')
  const message=get('#referenceStatus')
  const button=form.querySelector('button')
  let version=''
  let attempt=0
  input.onchange=async()=>{
    const revision=++attempt
    const file=input.files?.[0]
    version=''
    if(button)button.disabled=true
    const old=form.querySelector('canvas')!
    const image=old.cloneNode(false) as HTMLCanvasElement
    image.hidden=true
    old.replaceWith(image)
    get('#drawerError').hidden=true
    message.textContent=''
    if(!file)return
    try{
      requireThat(file.size>0&&file.size<=maxResourceBytes,'Choose a nonempty file up to 8 MiB.')
      const bytes=new Uint8Array(await file.arrayBuffer())
      const sha=existing?(await verifyResource(w,existing.id,bytes)).sha256:await digestBytes(bytes)
      await preview(bytes,image)
      if(revision!==attempt||!form.isConnected)return
      version='sha256:'+sha
      message.textContent=(existing?'File matches · ':'')+version
      if(!existing){
        get<HTMLInputElement>('#localPin [name=locator]').value=file.name
        if(button)button.disabled=false
      }
    }catch(error){
      if(revision===attempt&&form.isConnected)showError(explain(error))
    }
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(existing||!button||button.disabled)return
    try{
      requireThat(!!version,'Select the reference file again.')
      const data=new FormData(form)
      const locator=String(data.get('locator')).trim()
      checkLocator(locator)
      button.disabled=true
      await commit({op:'resource',id:'ref-'+crypto.randomUUID(),target,locator,
        license:String(data.get('license')).trim(),version,locked:data.has('locked')})
    }catch(error){button.disabled=false;showError(explain(error))}
  }
}
