import fs from 'node:fs';
import '../study-05/build.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
let html=fs.readFileSync('sample/index.html','utf8');
const edits=[
  ["page==='canvas'?canvas():library();","page==='canvas'?canvas():library();attachSteppers();"],
  ["function resetSelection(){","function resetSelection(){loopOpen=false;loopSelect=false;"],
  ["function render(fitNow=true){","function render(fitNow=true){loopSync();"],
  ["canvas&&(sel>=0||selected)","canvas&&(sel>=0||selected||loopOpen)"],
  ["if(block(selected)?.component)labFocus(block(selected))","if(block(selected)?.component)labFocus(block(selected));else if(loopOpen||loopSelect)loopFocus()"],
  ["<div id=\"world\"><svg","<div id=\"world\">'+loopFrame()+'<svg"],
  ["s+=selectionBox()+ruleFlag()","s+=loopCard()+selectionBox()+ruleFlag()"],
  ["+(sel>=0?panel(sel):selected?inspector():'')","+(loopOpen?loopPanel():sel>=0?panel(sel):selected?inspector():'')"],
  ["d=curve(p,q),highlight","d=loopRoute(a,b,curve(p,q)),highlight"],
  ["highlight=selected===a.id","highlight=(loopOpen&&graph.loop.ids.includes(a.id)&&graph.loop.ids.includes(b.id))||selected===a.id"],
  ["+' selected</span>'+btn('pack'","+' selected</span>'+btn('loopMake',ic('repeat',16)+'Create iteration','make loopMake')+btn('pack'"],
  ["if(labAction(k,x))","if(loopAction(k,x))return;if(labAction(k,x))"],
  ["document.querySelector('.wires').innerHTML=pathsFor()","document.querySelector('.wires').innerHTML=pathsFor();if($('region'))$('region').outerHTML=loopFrame()"],
  ["if(k==='node'){saveLayout(original);topbar();draw()}","if(k==='node'){saveLayout(original);topbar();draw();if(loopOpen)render(false)}"],
  ["let pick=multi,open=selected||sel>=0;","let pick=multi,open=selected||sel>=0||loopOpen;"],
  ["if(k==='pack'){proposePack()","if(k==='pack'){if(graph.loop?.ids.some(id=>multi.includes(id))){tell('Keep iteration members on the main canvas.');return true}proposePack()"],
  ["(selected||pending||sel>=0||multi.length)","(selected||pending||sel>=0||multi.length||loopOpen)"],
  ["if(j.release)layout.release","if(j.loop){if(!loopValid(j.loop,layout))throw Error('Invalid iteration');layout.loop=j.loop}if(j.release)layout.release"],
  ["simulationOnly:true,nodes:graph.blocks","simulationOnly:true,loop:graph.loop,nodes:graph.blocks"],
  ["if(nodes.some(n=>n.skillFlow))","if(graph.loop&&!loopValid(graph.loop,graph))throw Error('Repair the iteration before export.');if(nodes.some(n=>n.skillFlow))"],
  ["approvalTransferred:false,nodes,edges","approvalTransferred:false,loop:graph.loop,nodes,edges"],
  ["'SKILL.md':skillEntry+","'SKILL.md':skillEntry+(flow.loop?'\\n## Iteration study\\nThe loop policy is a simulation-only proposal. The sample scores and checkpoint labels are never evidence. Do not run or approve any step from these fixtures.\\n':'')+"],
  ["labInit();render()","labInit();initIteration();render()"],
  ["<div id=\"bucket\">'+listPieces()","'+(graph.loop&&!insideSkill?'<div class=\"loopShortcut\">'+btn('loopShow',ic('repeat',16)+' Iteration 01 '+ic('next',14),'loopBar')+'</div>':'')+'<div id=\"bucket\">'+listPieces()"]
];
for(const [a,b] of edits){if(!html.includes(a))throw Error('Base canvas changed at '+a);html=html.replace(a,()=>b)}
html=html.replace('</style>',()=>read('iteration.css')+read('number.css')+'</style>').replace('labInit();initIteration();render()',()=>read('number.js')+'\n'+read('iteration.js')+'\nlabInit();initIteration();render()');
fs.writeFileSync('sample/index.html',html);
