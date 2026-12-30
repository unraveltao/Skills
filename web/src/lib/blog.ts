import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderMarkdown } from './markdown';

const contentRoot = resolve(process.cwd(), 'src/content/blog');

const seriesPosts = [
  {
    slug: 'skill-candidate',
    title: 'A Task Worth Turning into an Agent Skill?',
    summary: 'Start with a recurring workflow, not a Markdown file. Learn how to tell whether a task is a good candidate for a reusable Skill.',
    order: 1,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '01-skill-candidate.md',
  },
  {
    slug: 'skill-behavior-spec',
    title: 'Turn a Candidate Task into a Behavior Specification',
    summary: 'Define when a Skill should activate, what it needs, how it should work, and what a good result looks like.',
    order: 2,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '02-skill-behavior-spec.md',
  },
  {
    slug: 'write-skill-md',
    title: 'From Behavior Specification to SKILL.md',
    summary: 'Turn the behavior you designed into concise, actionable instructions and add supporting files only when they help.',
    order: 3,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '03-write-skill-md.md',
  },
  {
    slug: 'design-skill-tests',
    title: 'Design Tests for an Agent Skill',
    summary: 'Build test cases for both activation and task execution, with observable expectations instead of exact-match answers.',
    order: 4,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '04-design-skill-tests.md',
  },
  {
    slug: 'improve-skill-from-failures',
    title: 'Improve a Skill by Learning from Test Failures',
    summary: 'Trace failures back to the specification, instructions, or environment, then make focused changes and rerun regression cases.',
    order: 5,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '05-improve-skill-from-failures.md',
  },
  {
    slug: 'release-maintain-skill',
    title: 'Release and Maintain a Skill',
    summary: 'Check a Skill before release, explain its limits, record changes, and use real feedback to guide the next iteration.',
    order: 6,
    seriesId: 'skill-authoring',
    seriesNumber: 1,
    seriesTitle: 'Skill Authoring Series',
    seriesDescription: 'Follow the process from first idea to a maintained Skill.',
    file: '06-release-maintain-skill.md',
  },
  {
    slug: 'workflow-checklist',
    title: 'When a Workflow Stops Being a Checklist',
    summary: 'Recognize the states, decisions, and branches hidden inside a multi-step task before you turn it into a Skill.',
    order: 1,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-01-workflow-checklist.md',
  },
  {
    slug: 'model-workflow',
    title: 'Model the Workflow Before Writing Instructions',
    summary: 'Turn a task map into an executable path with clear branches, stop conditions, and recovery paths.',
    order: 2,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-02-model-workflow.md',
  },
  {
    slug: 'inputs-context-clarification',
    title: 'Define Inputs, Context, and Clarification Rules',
    summary: 'Specify what a Skill needs to know, where it can learn it, and when to ask the user.',
    order: 3,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-03-inputs-context-clarification.md',
  },
  {
    slug: 'tool-use-permission-boundaries',
    title: 'Design Tool Use and Permission Boundaries',
    summary: 'Decide what each tool can prove, which actions need authorization, and what to do when a tool fails.',
    order: 4,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-04-tool-use-permission-boundaries.md',
  },
  {
    slug: 'structure-instructions-resources',
    title: 'Structure Instructions and Supporting Resources',
    summary: 'Keep decisions close to the workflow and give references and scripts clear jobs.',
    order: 5,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-05-structure-instructions-resources.md',
  },
  {
    slug: 'evaluate-realistic-scenarios',
    title: 'Evaluate the Skill Across Realistic Scenarios',
    summary: 'Create a behavior matrix that tests activation, branches, stop conditions, and recovery.',
    order: 6,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-06-evaluate-realistic-scenarios.md',
  },
  {
    slug: 'diagnose-failures',
    title: 'Diagnose Failures Without Overfitting',
    summary: 'Trace a failure to the layer that caused it and keep the regression focused on the underlying decision.',
    order: 7,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-07-diagnose-failures.md',
  },
  {
    slug: 'release-monitor-maintain',
    title: 'Raise the Quality Bar: Release, Monitor, and Maintain',
    summary: 'Decide when a Skill is ready to release, what evidence to keep, and how feedback should change the next version.',
    order: 8,
    seriesId: 'advanced-skill-design',
    seriesNumber: 2,
    seriesTitle: 'Advanced Skill Design',
    seriesDescription: 'Design reliable Skills for realistic, multi-step work.',
    file: 's2-08-release-monitor-maintain.md',
  },
];

export type BlogPost = (typeof seriesPosts)[number];

// Keep published series slugs stable. New standalone notes need just a file and an H1.
const registered=new Set(seriesPosts.map(p=>p.file));
const notes = readdirSync(contentRoot).filter(file=>file.endsWith('.md')&&!registered.has(file)).sort().map((file,index)=>{
  const slug=file.slice(0,-3);
  const markdown=readFileSync(join(contentRoot,file),'utf8');
  const title=markdown.match(/^#\s+([^\r\n]+)/)?.[1]?.trim();
  const summary=markdown.split(/\r?\n\s*\r?\n/)[1]?.trim().replace(/\s+/g,' ').slice(0,220);
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!title||!summary)throw Error('Expected a slug, H1 and opening paragraph in '+file);
  return {slug,file,title,summary,seriesId:'notes',seriesNumber:3,order:index+1,
    seriesTitle:'Notes',seriesDescription:'Field notes and experiments from the workbench.'};
});
export const posts: BlogPost[]=[...seriesPosts,...notes];
if(new Set(['hello-world',...posts.map(p=>p.slug)]).size!==posts.length+1)throw Error('Duplicate article slug');
export const blogSeries=Array.from(new Set(posts.map(p=>p.seriesId))).map(id=>{
  const members=posts.filter(p=>p.seriesId===id).sort((a,b)=>a.order-b.order);
  const first=members[0];
  return {id,number:first.seriesNumber,title:first.seriesTitle,description:first.seriesDescription,posts:members};
});

export function getBlogPost(slug: string, assetBase = '') {
  const post = posts.find((item) => item.slug === slug);
  if (!post) return undefined;

  const markdown = readFileSync(join(contentRoot, post.file), 'utf8');
  return { ...post, html: renderMarkdown(post.seriesId==='notes'?markdown.replace(/^#[^\n]*\n/,''):markdown, undefined, undefined, assetBase) };
}
