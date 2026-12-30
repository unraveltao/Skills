import { templates } from '../../lib/library'
import { serialize } from '../../compose/validate'
import type { APIRoute } from 'astro'

export function getStaticPaths() {
  return templates.map(({key,seed})=>({params:{key},props:{seed}}))
}

export const GET:APIRoute=({props})=>new Response(serialize(props.seed),{
  headers:{'Content-Type':'application/json'}
})
