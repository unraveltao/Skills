import { posts } from './blog'
import { pages } from './docs'
import { skills } from './catalog'
import { repositories, templates } from './library'

// All destinations are local. Only directory metadata is included on the first paint.
export const searchEntries=[
  ['Articles','books','Page','blog/','blog'],
  ['Docs','file','Page','docs/','documentation'],
  ...templates.map(t=>[t.title,'layers','Template','templates/'+t.slug+'/',t.description]),
  ...skills.map(s=>[s.name,'box','Unravel Skill','skills/'+s.slug+'/',[s.slug,s.summary,s.description,...s.tags].join(' ')]),
  ...repositories.map(r=>[r.name,'books','Repository','curated/#'+r.slug,r.sourceUrl+' '+r.description]),
  ['Hello Unravel Skills','book','Article','blog/hello-world/','welcome'],
  ...posts.map(p=>[p.title,'book','Article','blog/'+p.slug+'/',p.seriesTitle+' '+p.summary]),
  ...pages.map(p=>[p.title,'file','Docs',p.slug==='introduction'?'docs/':'docs/'+p.slug+'/',p.file])
]
