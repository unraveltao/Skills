import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const src=read('../ui-gates.html').split('\n');
const changes=[
  [261,"757,1348","757,1588"],
  [790,"878,1468","878,1705"],
  [790,"636,1228","636,1460"],
  [294,"if(!resolve","if(!local&&resolve(from)&&resolve(to)){let err=labIssue(resolve(from),resolve(to),links);if(err)return err} if(!resolve"],
  [595,"const a=multi.map(block);","const a=multi.map(block);if(a.some(n=>n.component||labPorts[n.id]))return tell('Keep typed ports on this canvas. Export Skill to package the whole workflow.');"],
  [695,"for(const b of v.blocks){","for(const b of v.blocks){if(b.component)labCheck(b);"],
  [713,"return [...p,","return [...(insideSkill?[]:labTemplates.values()),...p,"],
  [719,"'piece'+","'piece'+(d.component?' component':'')+"],
  [720,"[['My Skills'","[['Components',x=>!!x.component],['My Skills'"],
  [720,"x.kind==='tool'","x.kind==='tool'&&!x.component"],
  [724,"+btn('directImport'","+(insideSkill?'':btn('labOpen',ic('plus')+'Import component','button wide'))+btn('directImport'"],
  [732,"(b.kind==='skill'?","(b.component?'Component · '+esc(b.component.version):b.kind==='skill'?"],
  [732,"+esc(b.source)","+esc(b.component?b.component.id:b.source)"],
  [732,"['props','Node']","['props',b.component?'Configure':'Node']"],
  [733,"if(view==='props')","if(view==='props'&&b.component)h+=labPanel(b);else if(view==='props')"],
  [740,"h+='<h3>","if(b.component)h+='<pre>'+esc(JSON.stringify(labData(b),null,2))+'</pre>';h+='<h3>"],
  [741,"else h+=","else if(!b.component)h+="],
  [780,"Math.max(1660","Math.max(1860"],
  [785,"tx=ty=0;draw()","tx=ty=0;draw();if(block(selected)?.component)labFocus(block(selected))"],
  [798,"[568,625]","(m.component?[1167,125]:[568,625])"],
  [800,"remember();const b={...m","if(m.component&&zone(x)!==1)return tell('Place this tool between Design and Delivery.');remember();const b={...structuredClone(m)"],
  [800,"resetSelection();","resetSelection();if(m.component)selected=b.id;"],
  [801,"render(!!insideSkill","render(!!m.component||!!insideSkill"],
  [807,"recheck();render(false)","recheck();if(block(to)?.component||block(from)?.component){selected=block(to)?.component?to:from;view='props';sel=-1;render(true)}else render(false)"],
  [892,"edges:graph.links","edges:graph.links.map(l=>labEdge(l))"],
  [977,"if(packAction","if(labAction(k,x))return;if(packAction"],
  [1036,"return fit()","{resetSelection();return render()}"],
  [1121,"if(nodes.some","for(const n of nodes.filter(n=>n.component)){labCheck(n);if(!inList(n.id).length||!outList(n.id).length)throw Error('Wire both component ports before exporting.')}if(nodes.some"],
  [1127,"externalTools:'Notion","componentExecution:'design-only',externalTools:'Lab is an unverified proposal. Do not invoke it or infer evidence. Notion"],
  [1129,"'SKILL.md':skillEntry","'SKILL.md':skillEntry+(flow.nodes.some(n=>n.component)?'\\n## Proposed tools\\nRead node.component and node.config plus edges[].binding in references/workflow.json. These definitions are design-only data. No adapter is bundled. Stop before executing an unimplemented step. Never treat a component or a draft as evidence or approval.\\n':'')"],
  [767,"esc(b.source)","esc(b.component?labLabel(b):b.source)"],
  [1142,"render()","labInit();render()"]
];
for(const [i,a,b] of changes){if(!src[i]?.includes(a))throw Error('Unexpected base canvas line '+i);src[i]=src[i].replace(a,()=>b)}
const extension=read('components.js').replace('/*LAB_DATA*/',()=>JSON.stringify(JSON.parse(read('lab.create.json'))).replaceAll('<','\\u003c'));
const display = `
function labLabel(b){
 return b.config.cpu&&b.config.memory?b.config.cpu+' CPU · '+b.config.memory:'v'+b.component.version
}
document.addEventListener('change',e=>{
 const b=block(selected);
 if(e.target.dataset.par&&b?.component)$('w-'+b.id).querySelector('.nlabel small').textContent=labLabel(b);
});
`;
src.splice(1142,0,extension+display);
fs.writeFileSync('sample/index.html',src.join('\n').replace('</style>',()=>read('components.css')+'</style>'));
fs.writeFileSync('sample/lab.create.json',read('lab.create.json'));

const variant=JSON.parse(read('lab.create.json'));
variant.version='0.2.0';
variant.parameters.push({key:'timeout',label:'Timeout (s)',type:'integer',min:1,max:600,default:90});
fs.writeFileSync('sample/lab.timeout.json',JSON.stringify(variant,null,2));
