import {lstatSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {applyCorrections,attachProposal,effectiveRules,readReview,reviewMarkdown} from '../src/compose/review.ts'
import {applyChanges, canonical, createPackage, createWorkflow, decode, importWorkflow, maxArchiveBytes,
  parseJSON, planStage, readPackage, Rejected, requireThat, revise, serialize, tally, verifyPackage} from '../src/compose/index.ts'
import {bytes,matchesCode,sha256,update,workflowFile,writeNew} from './io.ts'
import {maxResourceBytes,moduleDocuments,stageContext,verifyResource} from '../src/compose/stage.ts'
import {historyOf} from '../src/compose/history.ts'
import {preview} from './server.ts'
import {evidence} from './evidence.ts'

const help=`Unravel Skills · uskill preview
Usage
  uskill new --template blank|ui-design --out FILE
  uskill read WORKFLOW [--out NEW-FILE]
  uskill validate WORKFLOW
  uskill migrate LEGACY-JSON --out NEW-DIRECTORY
  uskill review SKILL.md --source LOCATOR --source-version VERSION --license NAME --out NEW.json
  uskill review REVIEW.json [--proposal FILE] [--corrections FILE] --out NEW.json
  uskill apply FILE --base REVISION --patch EDITS.json
  uskill restore FILE --base REVISION --from SNAPSHOT.json
  uskill plan WORKFLOW --stage 0|1|2|3
  uskill modules WORKFLOW --out NEW-DIRECTORY
  uskill stage WORKFLOW --stage 0|1|2|3 [--modules DIRECTORY] --out NEW.json
  uskill verify-resource WORKFLOW --resource ID --file FILE
  uskill history BASE-WORKFLOW --journal FILE [--head SHA256]
  uskill export WORKFLOW --mode full|light|json --out NEW-FILE
  uskill verify ZIP [--workflow WORKFLOW] [--mode full|light]
  uskill evidence WORKFLOW --manifest RECORDS.json
  uskill open [--home] [--port PORT] [--no-browser] [--library-sync]

WORKFLOW accepts current JSON or an editable full ZIP. Migrate legacy JSON first.
Use read --out to copy A to B. Apply and restore require the observed revision
and atomically replace only the selected working copy. Keep an original copy.
Edits are a JSON array, for example [{"op":"title","value":"Review copy"}].
Verify a light package with its source workflow. No command grants approval.
Review reads inert Markdown or rechecks a saved review. It never follows links.
Plan lists configuration. Stage prepares context without running a model or tool.
Use a modules directory to read only the selected files and verify their digests.
History replays reported outcomes. It does not authenticate proof or grant approval.
Open starts a local static server. --library-sync enables public draft writes via gh. Ctrl+C stops it. Use --port 0 for a free port.
All commands except help produce JSON. No model call or third-party install.
Exit 0 PASS, 1 FAIL, 2 ERROR, 3 UNKNOWN, 4 BLOCKED.`
class Usage extends Error {}
const exitCodes:Record<string,number>={PASS:0,FAIL:1,ERROR:2,UNKNOWN:3,BLOCKED:4}
const specs:Record<string,string[]>={new:['template','out'],read:['out'],validate:[],migrate:['out'],
  review:['source','source-version','license','proposal','corrections','out'],
  modules:['out'],stage:['stage','modules','out'],'verify-resource':['resource','file'],
  history:['journal','head'],
  apply:['base','patch'],restore:['base','from'],plan:['stage'],export:['mode','out'],
  verify:['mode','workflow'],evidence:['manifest'],open:['port','home','no-browser','library-sync']}

function argsFor(args:string[]) {
  const cmd=args[0]
  if (!Object.hasOwn(specs,cmd)) throw new Usage('Unknown command. Run uskill --help.')
  const flags=new Map<string,string>()
  const values:string[]=[]
  for(let i=1;i<args.length;i++) {
    const item=args[i]
    if(!item.startsWith('--')) {values.push(item);continue}
    const key=item.slice(2)
    if(!specs[cmd].includes(key) || flags.has(key)) throw new Usage('Unknown or repeated option. Run uskill --help.')
    const v=['home','no-browser','library-sync'].includes(key)?'true':args[++i]
    if(!v || v.startsWith('--'))throw new Usage('Missing value for --'+key)
    flags.set(key,v)
  }
  if(values.length!==(['new','open'].includes(cmd)?0:1))throw new Usage('Wrong input count. Run uskill --help.')
  const need=(k:string)=>{
    const v=flags.get(k)
    if(!v) throw new Usage('Missing --'+k)
    return v
  }
  const integer=(k:string,max:number)=>{
    const value=need(k)
    if(!/^(0|[1-9]\d*)$/.test(value) || Number(value)>max)throw new Usage('Invalid --'+k)
    return Number(value)
  }
  return {cmd,flags,need,integer,file:values[0]}
}

function current(file:string) {
  const input=workflowFile(file)
  requireThat(!input.report,'Legacy input needs migration. Use uskill migrate to preserve the original and report.')
  return input.workflow
}

async function run(args:string[]):Promise<Record<string,unknown>> {
  const {cmd,need,file,flags,integer}=argsFor(args)
  const mode=flags.get('mode')??'full'
  if(cmd==='open') return preview(flags.has('port')?integer('port',65535):4178,flags.has('home'),flags.has('no-browser'),flags.has('library-sync'))
  if(cmd==='review') {
    const out=need('out')
    const markdown=/\.md$/i.test(file)
    if(!markdown&&!/\.json$/i.test(file))throw new Usage('Choose a .md Skill or .json review')
    if(!markdown&&['source','source-version','license'].some(k=>flags.has(k)))
      throw new Usage('Reopen the original Markdown to change provenance')
    const raw=decode(bytes(file))
    let review=markdown?await reviewMarkdown(raw,{locator:need('source'),version:need('source-version'),license:need('license')}):await readReview(raw)
    if(flags.has('proposal'))review=attachProposal(review,parseJSON(decode(bytes(need('proposal')))))
    if(flags.has('corrections'))review=applyCorrections(review,parseJSON(decode(bytes(need('corrections')))))
    const data=canonical(review)
    writeNew(out,data)
    return {sourceSHA256:review.source.sha256,sha256:sha256(data),explicit:review.explicit.length,
      candidates:effectiveRules(review).length,uncovered:review.uncovered,references:review.references,
      warnings:review.warnings,installed:false,modelCalls:[],toolCalls:[]}
  }
  if(cmd==='new') {
    const profile=need('template')
    if(profile!=='ui-design' && profile!=='blank')throw new Usage('Use blank or ui-design')
    const w=createWorkflow(profile)
    writeNew(need('out'),serialize(w))
    return {id:w.id,revision:w.revision,profile:w.profile}
  }
  if(cmd==='migrate') {
    const dir=need('out'),raw=bytes(file)
    const {workflow:w,report}=importWorkflow(decode(raw))
    requireThat(report,'Already using the current protocol')
    const doc=serialize(w)
    const migration={...report,sourceSHA256:sha256(raw),workflowSHA256:sha256(doc)}
    mkdirSync(dir)
    writeNew(join(dir,'original.json'),raw)
    writeNew(join(dir,'report.json'),canonical(migration))
    writeNew(join(dir,'workflow.json'),doc)
    return {id:w.id,revision:w.revision,report:migration}
  }
  if(cmd==='apply'||cmd==='restore') {
    const base=integer('base',2147483646)
    if(cmd==='apply') {
      const edits=parseJSON(decode(bytes(need('patch'))))
      return update(file,w=>applyChanges(w,edits,base))
    }
    const snapshot=current(need('from'))
    return update(file,w=>revise(w,{...snapshot,revision:w.revision},base))
  }
  if(cmd==='verify') {
    if(mode!=='full' && mode!=='light')throw new Usage('Use full or light')
    const raw=bytes(file,maxArchiveBytes)
    const w=flags.has('workflow')?current(need('workflow')):readPackage(raw).workflow
    const files=verifyPackage(raw,w,mode)
    const scope=mode==='light'?'rendered instructions, workflow ID and revision':
      flags.has('workflow')?'exact workflow match':'internal consistency only'
    return {files,revision:w.revision,mode,sha256:sha256(raw),scope}
  }
  const w=current(file)
  const summary={id:w.id,revision:w.revision,policyVersion:w.policyVersion,profile:w.profile,
    nodes:w.graph.nodes.length,edges:w.graph.edges.length,additionalRules:tally(w),approvals:[]}
  if(cmd==='validate')return summary
  if(cmd==='read') {
    if(flags.has('out')) writeNew(need('out'),serialize(w))
    return {...summary,workflow:w}
  }
  if(cmd==='plan')return planStage(w,integer('stage',3))
  if(cmd==='history')return historyOf(w,parseJSON(decode(bytes(need('journal')))),flags.get('head'))
  if(cmd==='modules') {
    const folder=need('out'),documents=moduleDocuments(w)
    mkdirSync(folder)
    const files=[]
    for(const [id,body] of documents){
      const name=id+'.json'
      writeNew(join(folder,name),body)
      files.push({name,sha256:sha256(body)})
    }
    return {...summary,files}
  }
  if(cmd==='stage'){
    const out=need('out'),folder=flags.get('modules'),stage=integer('stage',3)
    const readModule=(id:string)=>{
      if(!folder)return undefined
      try{
        const stat=lstatSync(folder)
        requireThat(stat.isDirectory()&&!stat.isSymbolicLink(),'Expected a regular module directory')
        return decode(bytes(join(folder,id+'.json')))
      }catch(error){
        if(matchesCode(error,'ENOENT'))return undefined
        throw error
      }
    }
    const context=await stageContext(w,stage,folder?readModule:undefined)
    const data=canonical(context)
    writeNew(out,data)
    return {...summary,stage,mode:context.mode,reads:context.reads,pending:context.pending,
      toolCalls:context.toolCalls,modelCalls:context.modelCalls,sha256:sha256(data)}
  }
  if(cmd==='verify-resource')return verifyResource(w,need('resource'),bytes(need('file'),maxResourceBytes))
  if(cmd==='evidence')return evidence(w,need('manifest'))
  if(cmd==='export') {
    if(mode!=='json' && mode!=='full' && mode!=='light')throw new Usage('Use full, light or json')
    const output=mode==='json'?serialize(w):createPackage(w,mode)
    writeNew(need('out'),output)
    return {...summary,mode,sha256:sha256(output)}
  }
  throw new Usage('Unknown command')
}

function result(data:Record<string,unknown>) {
  const output={status:'PASS',...data,authorized:false}
  console.log(JSON.stringify(output))
  process.exitCode=exitCodes[output.status]??2
}

const args=process.argv.slice(2)
if(args.length===0 || ['--help','-h','help'].includes(args[0]))console.log(help)
else {
  try {result(await run(args))}
  catch(error) {
    if(error instanceof Rejected) result({status:error.code==='MISSING_MODULE'?'BLOCKED':'FAIL',code:error.code,message:error.message})
    else if(error instanceof Usage) result({status:'ERROR',code:'USAGE',message:error.message})
    else {
      const code=error instanceof Error && 'code' in error?String(error.code):'EXECUTION'
      const hints:Record<string,string>={ENOENT:'Input or built website missing.',EEXIST:'Output already exists. Choose a new path.',
        EACCES:'Check read and write permissions.',EPERM:'Access denied. Check the path and file locks.',
        EADDRINUSE:'Port occupied. Try --port 0.',ENOSPC:'Not enough storage for this operation.'}
      result({status:'ERROR',code,message:hints[code]??'Operation failed. Check the file, build and runtime.'})
    }
  }
}
