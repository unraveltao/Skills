export const skills=[['ask','Grill Me','chat','Clarify the brief and define acceptance criteria.','#99593c'],['prefs','Style profile','diff','Capture visual references and the details to preserve.','#76579d'],['deps','Skill Resolver','box','Check dependencies and review missing tools.','#3e66a1'],['guard','UI/UX Pro Max','layout','Set accessibility and readability requirements.','#4265a2'],['a','Frontend Design','spark','Explore an independent visual direction.','#7751a9'],['blind','Compare','eye','Review alternatives without seeing their sources.','#426a90'],['spec','DESIGN.md','doc','Document the selected visual and interaction rules.','#465363']] as const
export const views=[['Overview','flow',9,'#3e6098'],['Blind review','spark',9,'#7655a0'],['Build & test','grid',11,'#3865a3'],['Iteration rules','loop',12,'#157871']] as const
export const pages={home:['Home','home'],compose:['Compose','flow'],design:['UI Design','layout'],templates:['Templates','layers'],library:['Library','books'],guide:['Quick start','book'],cli:['CLI','cli']}
export const stages=[
 ['Combine skills','flow','#4569a5','Start with a template. Inspect each skill and see how its output feeds the next step.'],
 ['Review decisions','lock','#a26823','Check where your agent must pause for approval. Simulate a failed check before you run it.'],
 ['Export a Skill','box','#25746d','Download a ZIP with instructions and references for your agent. Keep the workflow file for edits.']
] as const
export const files=[
 ['file','SKILL.md','The instructions your agent reads first.','Describes the task, the order of work and the decisions that need your approval.'],
 ['books','references/','Step details and required tools.','The flow guide lists each step and its expected result. The dependency guide lists the tools and skills to set up separately.'],
 ['code','workflow.json','An editable copy of your workflow.','Reopen it in Compose to restore node positions, notes and iteration limits. The file carries no approval records.']
] as const
export type PageKey=keyof typeof pages
export const routes: Record<PageKey,string> = {home:'',compose:'compose/',design:'templates/ui-design/',templates:'templates/',library:'library/',guide:'quick-start/',cli:'cli/'}
export const repo='https://github.com/unraveltao/Skills'
