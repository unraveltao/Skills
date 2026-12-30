import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Astro commands run with web/ as the working directory; skills/ is its sibling.
const root = resolve(process.cwd(), '../skills');
if (!existsSync(root)) {
  throw new Error(`Skills directory not found at ${root}; run Astro from the web/ directory.`);
}
export type Category = 'development' | 'learning' | 'planning' | 'utilities';
export interface Skill {
  slug: string;
  name: string;
  description: string;
  summary?: string;
  category: Category;
  tags: string[];
  readme: string | null;
  sourceUrl: string;
  readmeUrl: string | null;
}

export const categoryNames: Record<Category, string> = {
  development: 'Development', learning: 'Learning',
  planning: 'Planning', utilities: 'Utilities'
};
const field = (content: string, key: string): string | undefined => {
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return frontmatter?.[1].match(new RegExp('^' + key + ':\\s*(.+)$', 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
};
export function readSkills(root:string):Skill[] {
  return readdirSync(root, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(root, d.name, 'SKILL.md')))
    .map(d => {
      const slug = d.name;
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error('Invalid Skill directory '+slug);
      const metadata = join(root,slug,'catalog.json');
      const info = existsSync(metadata) ? JSON.parse(readFileSync(metadata,'utf8')) : {};
      if (!info || typeof info!=='object' || Array.isArray(info) ||
          Object.keys(info).some(key=>!['name','category','tags','summary'].includes(key)) ||
          ('summary' in info && (typeof info.summary!=='string'||!info.summary.trim())) ||
          ('name' in info && (typeof info.name!=='string'||!info.name.trim())) ||
          ('category' in info && (typeof info.category!=='string'||!Object.hasOwn(categoryNames, info.category))) ||
          ('tags' in info && (!Array.isArray(info.tags) || info.tags.some((tag:unknown)=>typeof tag!=='string'||!tag.trim()))))
        throw Error('Invalid catalog metadata for '+slug);
      const content = readFileSync(join(root, slug, 'SKILL.md'), 'utf8');
      const readmePath = join(root, slug, 'README.md');
      const hasReadme = existsSync(readmePath);
      return {
        slug,
        name: info.name ?? field(content, 'name') ?? slug,
        summary: info.summary,
        description: field(content, 'description') ?? 'See SKILL.md for usage details.',
        category: info.category ?? 'utilities',
        tags: info.tags ?? [],
        readme: hasReadme ? readFileSync(readmePath, 'utf8') : null,
        sourceUrl: `https://github.com/unraveltao/Skills/blob/main/skills/${encodeURIComponent(slug)}/SKILL.md`,
        readmeUrl: hasReadme ? `https://github.com/unraveltao/Skills/blob/main/skills/${encodeURIComponent(slug)}/README.md` : null
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
}

export const skills=readSkills(root);
export const installCommand = 'npx skills add unraveltao/Skills';
