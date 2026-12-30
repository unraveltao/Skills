import { lstatSync, readFileSync, writeFileSync, openSync, closeSync, fsyncSync, renameSync, unlinkSync, realpathSync, statSync } from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'
import {basename,dirname,join,resolve} from 'node:path'
import {decode,importWorkflow,maxArchiveBytes,maxBytes,readPackage,Rejected,requireThat,serialize} from '../src/compose/index.ts'
import type {Workflow} from '../src/compose/index.ts'

export const sha256=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex')
export function bytes(path:string,limit=maxBytes) {
  const stat=lstatSync(path)
  requireThat(!stat.isSymbolicLink() && stat.isFile() && stat.size<=limit, 'Expected a regular, size-limited file')
  const raw=readFileSync(path)
  requireThat(raw.length<=limit,'File changed during read')
  return raw
}

export function workflowFile(file:string) {
  const data=bytes(file,maxArchiveBytes)
  return data[0]===0x50&&data[1]===0x4b?readPackage(data):importWorkflow(decode(data))
}

export function writeNew(file:string,data:string|Uint8Array) {
  writeFileSync(file,data,{flag:'wx',mode:0o600,flush:true})
}

export function matchesCode(error:unknown,name:string) {
  return error instanceof Error && 'code' in error && error.code===name
}

function asFile(path:string) {
  const file=resolve(path)
  return join(realpathSync(dirname(file)),basename(file))
}

/** Compare and publish while holding an exclusive sibling lock. Never break a foreign lock. */
export function update(file:string,transform:(w:Workflow)=>Workflow) {
  const target=asFile(file)
  const lock=target+'.uskill-lock'
  let guard:number
  try {guard=openSync(lock,'wx',0o600)}
  catch(e) {
    if(matchesCode(e,'EEXIST')) throw new Rejected('Concurrent writer. Read the current revision before retrying.','CONFLICT')
    throw e
  }
  const next=join(dirname(target),'.uskill-'+randomUUID()+'.tmp')
  let owned=false
  try {
    const raw=bytes(target)
    requireThat(statSync(target).nlink===1,'Refusing to replace a linked workflow')
    const input=importWorkflow(decode(raw))
    requireThat(!input.report,'Migrate first. Editing the old source would lose its provenance.')
    const candidate=transform(input.workflow)
    const data=serialize(candidate)
    const output=openSync(next,'wx',0o600)
    owned=true
    try {writeFileSync(output,data);fsyncSync(output)} finally {closeSync(output)}
    requireThat(bytes(target).equals(raw),'Workflow changed outside this editor','CONFLICT')
    renameSync(next,target)
    owned=false
    return {revision:candidate.revision,id:candidate.id,sha256:sha256(data)}
  } finally {
    closeSync(guard)
    try {if(owned) unlinkSync(next)} finally {unlinkSync(lock)}
  }
}
