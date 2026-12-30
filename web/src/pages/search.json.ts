import { getBlogPost,posts } from '../lib/blog'
import { pages,readDoc } from '../lib/docs'

export function GET() {
  const content=Object.fromEntries([
    ...posts.map(p=>['blog/'+p.slug+'/',getBlogPost(p.slug)!.html.replace(/<[^>]*>/g,' ')]),
    ...pages.map(p=>[p.slug==='introduction'?'docs/':'docs/'+p.slug+'/',readDoc(p)])
  ])
  return Response.json(content)
}
