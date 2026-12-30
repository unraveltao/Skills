import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.cwd(), '../docs');
if (!existsSync(root)) {
  throw new Error(`Docs directory not found at ${root}; run Astro from the web/ directory.`);
}
export interface DocPage { slug: string; title: string; file: string; }
export interface DocSection { title: string; pages: DocPage[]; }
export const sections: DocSection[] = [
  { title: 'Getting Started', pages: [
    {slug:'introduction',title:'Introduction',file:'introduction.md'},
    {slug:'getting-started/installation',title:'Installation',file:'getting-started/installation.md'},
    {slug:'getting-started/faq',title:'FAQ',file:'getting-started/faq.md'}
  ]},
  { title: 'Guides', pages: [
    {slug:'guides/using-skills',title:'Using Skills',file:'guides/using-skills.md'},
    {slug:'guides/library',title:'Save to Library',file:'guides/library.md'},
    {slug:'guides/compose',title:'Build and Export a Workflow',file:'guides/compose.md'},
    {slug:'guides/create-readme',title:'Create a README',file:'guides/create-readme.md'}
  ]},
  { title: 'Concepts', pages: [{slug:'concepts/architecture',title:'Architecture',file:'concepts/architecture.md'}]},
  { title: 'Reference', pages: [
    {slug:'reference/skill-structure',title:'Skill Structure',file:'reference/skill-structure.md'},
    {slug:'compose/cli',title:'Workflow CLI',file:'compose/cli.md'},
    {slug:'compose/review',title:'Read-only Skill Review',file:'compose/review.md'},
    {slug:'compose/protocol',title:'Workflow Protocol',file:'compose/protocol.md'},
    {slug:'reference/for-agents',title:'For Agents',file:'reference/for-agents.md'}
  ]},
  { title: 'Development', pages: [
    {slug:'development/contributing',title:'Contributing',file:'development/contributing.md'},
    {slug:'development/documentation-standards',title:'Documentation Standards',file:'development/documentation-standards.md'},
    {slug:'development/skill-readiness',title:'Skill Readiness',file:'development/skill-readiness.md'},
    {slug:'development/skill-readme-template',title:'Skill README Template',file:'development/skill-readme-template.md'},
    {slug:'development/skill-validation-matrix',title:'Skill Validation Matrix',file:'development/skill-validation-matrix.md'},
    {slug:'development/repo-structure-plan',title:'Repository Structure Plan',file:'development/repo-structure-plan.md'},
    {slug:'development/ai-assisted-contributions',title:'AI-Assisted Contributions',file:'development/ai-assisted-contributions.md'}
  ]}
];
export const pages: DocPage[] = sections.flatMap(section => section.pages);
export function docPath(page: DocPage) {
  return page.slug === 'introduction' ? 'docs/' : 'docs/' + page.slug + '/';
}

// Pin preview source links to the build so a new guide is readable before merge.
const revision = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '';
const ref = /^[0-9a-f]{40}$/.test(revision) ? revision : 'main';
const sourceRoot = 'https://github.com/unraveltao/Skills/blob/' + ref + '/docs/';

export function docSource(file: string) {
  return sourceRoot + file;
}

export function docLink(file: string, path: string, siteBase: string) {
  const target = new URL('./' + path, docSource(file));
  const page = pages.find(p => docSource(p.file) === target.origin + target.pathname);
  return page ? siteBase + docPath(page) + target.search + target.hash : target.href;
}

export function readDoc(page:DocPage):string { return readFileSync(join(root,page.file),'utf8'); }
export function getDoc(slug:string):DocPage|undefined {return pages.find(p=>p.slug===slug);}
export function headingsFromDoc(markdown:string) {
  return Array.from(markdown.matchAll(/^## (.+)$/gm),match=>({
    title:match[1].replace(/\[(.*?)\]\(.*?\)/g,'$1').replace(/[\x60*]/g,''),
    id:match[1].toLowerCase().replace(/[^\w -]/g,'').trim().replace(/\s+/g,'-')
  }));
}
