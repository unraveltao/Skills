import {decode,requireThat,utf8, maxBytes} from './data.ts'

// Same stored, UTF-8, fixed-date format as the public Web and canvas experiments.
// No arbitrary extraction. Only accept a small, canonical archive in this format.
export const maxArchiveBytes = 12 * 1024 * 1024
const local = 0x04034b50, central = 0x02014b50, end = 0x06054b50
const utf8Flag = 0x0800
const epoch = 33 // 1980-01-01 in DOS date format
const u16=(v:number)=>[v&255,(v>>>8)&255]
const u32=(v:number)=>[...u16(v),...u16(v>>>16)]
const table = Uint32Array.from({length:256},(_,i)=>{
  let c=i
  for(let bit=0;bit<8;bit++) c=(c>>>1)^((c&1)?0xedb88320:0)
  return c>>>0
})

function checksum(bytes:Uint8Array) {
  let crc=-1
  for(const byte of bytes) crc=(crc>>>8)^table[(crc^byte)&255]
  return ~crc>>>0
}

export function identical(a:Uint8Array,b:Uint8Array) {
  return a.length===b.length && a.every((v,i)=>b[i]===v)
}

function checkName(name:string) {
  requireThat(/^[a-z0-9-]+\/(?:references\/)?(?:[A-Za-z0-9-]+(?:\.(?:md|json))?)$/.test(name) &&
    name.length<=128,'Unsafe archive member')
}

export function zip(files:Record<string,string>) {
  const names=Object.keys(files).sort()
  requireThat(names.length>0 && names.length<=24,'Unexpected entry count')
  const blocks:Uint8Array[]=[]
  const directory:number[]=[]
  let offset=0
  for(const name of names) {
    checkName(name)
    const path=utf8.encode(name)
    const data=utf8.encode(files[name])
    requireThat(data.length<=maxBytes,'Member exceeds safe size')
    const common=[...u16(20),...u16(utf8Flag),0,0,0,0,...u16(epoch),...u32(checksum(data)),
      ...u32(data.length),...u32(data.length),...u16(path.length),0,0]
    const header=new Uint8Array([...u32(local),...common,...path])
    blocks.push(header,data)
    directory.push(...u32(central),...u16(20),...common,...new Array(10).fill(0),...u32(offset),...path)
    offset+=header.length+data.length
  }
  const footer=new Uint8Array([...directory,...u32(end),0,0,0,0,...u16(names.length),...u16(names.length),
    ...u32(directory.length),...u32(offset),0,0])
  requireThat(offset+footer.length<=maxArchiveBytes,'Archive exceeds safe size')
  const out=new Uint8Array(offset+footer.length)
  let pos=0
  for(const block of [...blocks,footer]) {out.set(block,pos);pos+=block.length}
  return out
}

export function readStored(bytes:Uint8Array):Record<string,string> {
  requireThat(bytes.length>=22 && bytes.length<=maxArchiveBytes,'Invalid package size')
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const files:Record<string,string>={}
  let at=0,count=0
  while(at+30<=data.byteLength && data.getUint32(at,true)===local) {
    const size=data.getUint32(at+18,true)
    const len=data.getUint16(at+26,true)
    const begin=at+30+len
    requireThat(++count<=24 && len<=128 && size<=maxBytes && begin+size<=bytes.length &&
      data.getUint16(at+6,true)===utf8Flag && data.getUint16(at+8,true)===0 &&
      data.getUint16(at+28,true)===0 && size===data.getUint32(at+22,true),'Unsupported ZIP member')
    const name=decode(bytes.subarray(at+30,begin))
    checkName(name)
    requireThat(!Object.hasOwn(files,name),'Duplicate ZIP entry')
    const raw=bytes.subarray(begin,begin+size)
    requireThat(checksum(raw)===data.getUint32(at+14,true),'ZIP checksum mismatch')
    files[name]=decode(raw)
    at=begin+size
  }
  requireThat(count>0 && identical(bytes,zip(files)),'ZIP directory or contents mismatch')
  return files
}
