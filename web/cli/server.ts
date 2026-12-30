import { handleSync } from './library-sync.ts'
import { endpoint } from '../src/visual/library-data.ts'
import {createServer} from 'node:http'
import {createReadStream,realpathSync,statSync} from 'node:fs'
import {extname,join,sep} from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const mime:Record<string,string>={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp',
  '.woff2':'font/woff2','.json':'application/json','.txt':'text/plain; charset=utf-8','.ico':'image/x-icon'
}

/** Serve the static build and an explicitly enabled local draft endpoint. Never expose the working directory, CLI input or history. */
export async function preview(port:number,home:boolean,noBrowser:boolean,librarySync=false) {
  const root=realpathSync(fileURLToPath(new URL('../dist/',import.meta.url)))
  const route=home?'':'compose/editor/'
  if(!statSync(join(root,route,'index.html')).isFile()) throw Error('Build the web preview first')
  let host=''
  const server=createServer((req,res)=>{
    const stop=(code:number)=>{res.writeHead(code);res.end()}
    if(req.headers.host!==host) return stop(403)
    if(librarySync&&req.url===endpoint)return void handleSync(req,res,host)
    if(req.method!=='GET' && req.method!=='HEAD')return stop(405)
    try {
      const url=decodeURIComponent((req.url??'').split('?')[0])
      if(!url.startsWith('/Skills/') || url.includes('\\') || url.includes(':') ||
        url.split('/').some(part=>part.startsWith('.'))) return stop(404)
      const file=realpathSync(join(root,url.slice('/Skills/'.length),url.endsWith('/')?'index.html':''))
      if(!file.startsWith(root+sep) || !statSync(file).isFile() || !mime[extname(file)]) return stop(404)
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('X-Frame-Options','DENY')
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Content-Type',mime[extname(file)])
      if(req.method==='HEAD')return res.end()
      createReadStream(file).on('error',()=>res.destroy()).pipe(res)
    } catch {stop(404)}
  })
  await new Promise<void>((ok,fail)=>{
    server.once('error',fail)
    server.listen(port,'127.0.0.1',()=>ok())
  })
  const address=server.address()
  if(!address || typeof address==='string') throw Error('No preview address')
  host='127.0.0.1:'+address.port
  const url='http://'+host+'/Skills/'+route
  const stop=()=>{server.close();server.closeAllConnections()}
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  if(!noBrowser && process.platform==='win32') {
    const child=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore',shell:false})
    child.once('error',()=>console.error('Could not start the browser. Open the printed local URL.'))
    child.unref()
  }
  return {url,scope:'loopback only',stop:'Ctrl+C',librarySync}
}
