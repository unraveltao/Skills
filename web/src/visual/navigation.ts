import { routes, type PageKey } from './catalog'

export const base=import.meta.env.BASE_URL.replace(/\/?$/, '/')

// Static navigation must work before the workspace module has downloaded.
// A native GET keeps button keyboard behavior and sends only the selected view.
export function pageButton(page:PageKey) {
  return {form:'workspaceNav',formaction:base+routes[page]}
}

export function viewButton(view:string|number) {
  return {form:'workspaceNav',formaction:base+'compose/editor/',name:'view',value:String(view)}
}

export const interactive={disabled:true,'data-interactive':''}

export function visit(key:string) {
  if(Object.hasOwn(routes,key))location.assign(base+routes[key as PageKey])
}

export function openEditor(view:string, id?:string) {
  const url=new URL(base+'compose/editor/',location.origin)
  if(id)url.searchParams.set('id',id)
  if(view!=='resume')url.searchParams.set('view',view)
  location.assign(url.href)
}

export function get<T extends HTMLElement=HTMLElement>(selector:string) {
  const element=document.querySelector<T>(selector)
  if(!element)throw new Error('Missing control '+selector)
  return element
}

export function explain(error:unknown) {
  return error instanceof Error ? error.message : String(error)
}
