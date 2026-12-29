/** JSON boundary shared by file imports, browser storage and CLI patches. */
export const maxBytes = 2 * 1024 * 1024
const unsafeKeys = new Set(['__proto__','constructor','prototype'])
export const utf8 = new TextEncoder()

export async function digestBytes(data:Uint8Array) {
  const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(data))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

export const digestText=(text:string)=>digestBytes(utf8.encode(text))

export class Rejected extends Error {
  code: string
  constructor(message: string, code = 'INVALID') {
    super(message)
    this.name = 'Rejected'
    this.code = code
  }
}

export function requireThat(ok: unknown, reason: string, code?: string): asserts ok {
  if (!ok) throw new Rejected(reason, code)
}

export function record(v: unknown, label: string): asserts v is Record<string, unknown> {
  requireThat(v !== null && typeof v === 'object' && !Array.isArray(v), label + ' must be an object')
  requireThat(Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null,
    label + ' has an unsafe prototype')
}

export function shape(v: unknown, keys: string, label: string, optional = ''): asserts v is Record<string, unknown> {
  record(v,label)
  const required = keys.split(' ').filter(Boolean)
  const allowed = new Set([...required,...optional.split(' ').filter(Boolean)])
  for (const k of Object.keys(v)) requireThat(allowed.has(k), 'Unexpected field in '+label+': '+k.slice(0,65))
  for (const k of required) requireThat(Object.hasOwn(v,k), 'Missing '+label+' field: '+k)
}

export function list(value: unknown, label:string, max=512): asserts value is unknown[] {
  requireThat(Array.isArray(value) && value.length <= max, label+' must be an array of at most '+max+' items')
}

export function str(value: unknown, label:string, max=2048, empty=false): asserts value is string {
  requireThat(typeof value==='string' && (empty || !!value.trim()) && value.length<=max &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Surrogate}/u.test(value), 'Invalid '+label)
}

export function identifier(value:unknown, label='ID'): asserts value is string {
  requireThat(typeof value==='string' && /^[a-z][a-z0-9-]{0,63}$/.test(value) && !unsafeKeys.has(value),'Invalid '+label)
}

export function integer(value:unknown, min:number, max:number, label:string): asserts value is number {
  requireThat(typeof value==='number' && Number.isSafeInteger(value) && value>=min && value<=max, 'Invalid '+label)
}

export function parseJSON(raw: string): unknown {
  requireThat(typeof raw==='string' && raw.length<=maxBytes && utf8.encode(raw).length<=maxBytes, 'JSON exceeds 2 MiB')
  const text = raw.replace(/^\uFEFF/,'')
  let parsed: unknown
  try { parsed=JSON.parse(text) } catch { throw new Rejected('Invalid JSON syntax') }
  // JSON.parse would silently retain the last spelling of a repeated property.
  // Scan only delimiters and complete string tokens, after syntax validation.
  const stack: Set<string>[]=[]
  for (const match of text.matchAll(/"(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|[{}\[\]]/g)) {
    const token=match[0]
    if (token==='{' || token==='[') {
      requireThat(stack.length<32,'JSON nesting exceeds 32')
      stack.push(new Set())
    } else if (token==='}' || token===']') stack.pop()
    else if (token.endsWith(':')) {
      const key:string=JSON.parse(token.slice(0,-1))
      requireThat(!unsafeKeys.has(key),'Unsafe JSON key')
      const fields=stack[stack.length-1]
      requireThat(!fields.has(key),'Duplicate JSON key: '+key.slice(0,65))
      fields.add(key)
    }
  }
  return parsed
}

export function canonical(value:unknown):string {
  return JSON.stringify(value,(_,v:unknown)=>{
    if (v && typeof v==='object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0))
    }
    return v
  },2)+'\n'
}

export function same(a:unknown,b:unknown) { return canonical(a)===canonical(b) }

export function decode(bytes:Uint8Array) {
  requireThat(bytes.length<=maxBytes, 'File exceeds 2 MiB')
  try {return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
  catch {throw new Rejected('Input must be UTF-8')}
}
