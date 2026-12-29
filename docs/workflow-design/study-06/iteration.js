// This deterministic exercise consumes fixture observations, never project evidence.
const loopSeed={validators:{tests:'required',keyboard:'required',hierarchy:'advisory',contrast:'advisory'},gain:2,drop:3,rollback:'auto',target:92,limit:8,stall:2,stale:'pivot',scenario:'repair'};
const loopNodes=['node-build','node-lab','node-tests'];
const loopCases={
 repair:[[82,[],'Consistent spacing'],[91,['keyboard'],'Tab skips the search field'],[78,[],'Focus restored, layout regressed'],[87,[],'Rebuilt focus order'],[88,['hierarchy'],'Adjusted title weight'],[86,[],'Tried tighter spacing'],[93,[],'Simplified the navigation'],[94,[],'Reduced visual noise']],
 stall:[[82,[],'Improved task flow'],[83,[],'Minor spacing change'],[82,['hierarchy'],'Heading still competes'],[83,[],'Alternate layout'],[82,[],'No further improvement'],[80,[],'No gain'],[81,[],'No gain'],[82,[],'No gain']],
 review:[[85,['contrast'],'Low text contrast'],[88,['tests'],'Save action fails'],[77,[],'Large layout shift'],[90,[],'Restored layout'],[95,['contrast'],'Low contrast in disabled state'],[96,[],'Raised contrast'],[96,[],'No gain'],[96,[],'No gain']]
};
const loopNames={tests:'UI tests',keyboard:'Keyboard path',hierarchy:'Visual hierarchy',contrast:'Contrast'};
const loopDefaults=()=>({kind:'iteration.v1',ids:[...loopNodes],policy:structuredClone(loopSeed)});
function loopValid(c,v){
 if(!c||c.kind!=='iteration.v1'||!Array.isArray(c.ids)||c.ids.length<2||new Set(c.ids).size!==c.ids.length||c.ids.some(id=>!v.blocks.some(b=>b.id===id&&zone(b.x)===1)))return false;
 const reach=new Set([c.ids[0]]);
 for(const n of reach)for(const l of v.links){if(c.ids.includes(l.from)&&c.ids.includes(l.to)&&(l.from===n||l.to===n)){reach.add(l.from);reach.add(l.to)}}
 if(reach.size!==c.ids.length)return false;
 const p=c.policy;
 return p&&p.validators?.tests==='required'&&p.validators.keyboard==='required'&&p.validators.hierarchy==='advisory'&&['advisory','required'].includes(p.validators.contrast)&&['auto','ask'].includes(p.rollback)&&['pivot','stop','ask'].includes(p.stale)&&Object.hasOwn(loopCases,p.scenario)&&[['gain',1,10],['drop',1,20],['target',77,100],['limit',1,8],['stall',1,5]].every(([k,a,b])=>Number.isInteger(p[k])&&p[k]>=a&&p[k]<=b)
}
function loopStart(){return {best:76,rev:0,active:0,streak:0,pivots:0,rounds:[],stop:'',pause:''}}
function loopStep(s,p){
 if(s.pause||s.stop)return;
 const i=s.rounds.length+1,[score,failed,detail]=loopCases[p.scenario][i-1],base=s.rev,delta=score-s.best;
 const hard=failed.filter(k=>p.validators[k]==='required'),warn=failed.filter(k=>p.validators[k]==='advisory');
 let action='Hold',reason='Gain below '+p.gain+' pts. Keep R'+base+'.';
 if(hard.length){
  action='Repair';reason=hard.map(k=>loopNames[k]).join(', ')+' failed. Reject R'+i+' and repair from R'+base+'.';
 }else if(delta>=p.gain||score>=p.target){
  s.best=score;s.rev=i;s.active=i;s.streak=0;action='Save';reason='Checks passed. Save R'+i+' as the best checkpoint.';
 }else if(delta<=-p.drop){
  if(p.rollback==='ask'){s.pause='rollback';action='Ask owner';reason='Regression of '+(-delta)+' pts. Restore R'+base+' or end the trial?'}
  else{action='Rollback';s.active=base;reason='Down '+(-delta)+' pts. Discard R'+i+' and restore R'+base+' ('+s.best+').'}
 }else if(delta<=0)reason='No gain over R'+base+'. Keep the checkpoint.';
 if(hard.length)s.streak=0;else if(s.rev!==i)s.streak++;
 if(s.best>=p.target){s.stop='Target met';reason='Target met. Send R'+s.rev+' for review. Both approvals stay pending.'}
 else if(i>=p.limit){s.stop='Limit reached';s.pause='';reason+=' Round budget spent. Target unmet.'}
 else if(s.streak>=p.stall&&!s.pause){
  if(p.stale==='pivot'&&!s.pivots){s.pivots++;s.streak=0;reason+=' Switch strategy once.'}
  else if(p.stale==='stop'){s.stop='No progress';reason+=' Stopped below target.'}
  else{s.pause='stalled';reason+=' Owner decision needed.'}
 }
 const event=s.stop==='Target met'?'Review':s.pause?'Ask owner':!hard.length&&s.streak===0&&s.rev!==i&&!s.stop?'Pivot':action;
 s.rounds.push({i,score,detail,failed,hard,warn,base,delta,action,event,reason,best:s.best,rev:s.rev,active:s.active,streak:s.streak,pivots:s.pivots});
}
let sim=loopStart(),loopOpen=false,loopView='policy',loopTimer=null,loopPick=0,loopStamp='',loopSelect=false;
function loopReset(){clearTimeout(loopTimer);loopTimer=null;sim=loopStart();loopPick=0}
function loopSync(){
 if(insideSkill)return;
 if(graph.loop&&!graph.loop.ids.every(id=>block(id)))delete graph.loop;
 if(!graph.loop)loopOpen=false;
 const stamp=JSON.stringify([graph.loop,graph.blocks.map(({x,y,...n})=>n),graph.links,graph.notes,mods.map(m=>[m.id,m.active,m.kind,m.after]),gates]);
 if(stamp!==loopStamp){loopReset();loopStamp=stamp}
 if(!loopOpen||page!=='canvas'){clearTimeout(loopTimer);loopTimer=null}
}
function initIteration(){
 for(const id of loopNodes)block(id).y=183;
 block('node-compare').y=360;block('node-review').y=478;block('node-recovery').y=596;
 graph.notes.find(n=>n.id==='lab-tip').text='Keep the best one!';
 resetSelection();graph.loop=loopDefaults();loopOpen=innerWidth>740;
}
function loopBounds(ids){
 const items=ids.map(block),xx=items.map(b=>b.x),yy=items.map(b=>b.y);
 const left=Math.min(...xx)-111,top=Math.min(...yy)-104;
 return {left,top,w:Math.max(...xx)+111-left,h:Math.max(...yy)+97-top}
}
function loopFocus(){
 const c=$('canvas');if(!c||innerWidth<=740)return;
 const r=loopBounds(graph.loop?.ids||multi);
 base=Math.min(1.22,(c.clientWidth-24)/Math.max(980,r.w+160),(c.clientHeight-136)/Math.max(790,r.h+180));
 mid=r.left+r.w/2;mY=r.top+r.h/2+95;zoom=1;tx=ty=0;draw()
}
function loopFrame(){
 if(insideSkill||!graph.loop||loopSelect)return '';
 const {left,top,w,h}=loopBounds(graph.loop.ids);
 const good=loopValid(graph.loop,graph),n=sim.rounds.length,p=graph.loop.policy;
 const tag=!good?'Check links':sim.pause?'Owner needed':sim.stop||('Round '+n+' / '+p.limit);
 return '<div id="region" class="'+(loopOpen?'live':'')+'" style="left:'+left+'px;top:'+top+'px;width:'+w+'px;height:'+h+'px"><button data-do="loopShow" class="loopName">'+ic('repeat',18)+'Iteration 01</button><button class="loopBadge" data-do="loopShow">'+esc(tag)+ic('settings',15)+'</button><svg class="returnPath" viewBox="0 0 '+w+' 41" width="'+w+'" height="41" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-dasharray="5 5" d="M'+(w-110)+' 1 v8 q0 13-13 13 H124 q-13 0-13-13 V3"/><path d="M105 10l6-8 6 8"/></svg></div>';
}
function loopRoute(a,b,d){
 if(insideSkill||a.id!=='node-build'||a.y!==183||!['node-compare','node-review','node-recovery'].includes(b.id)||b.x!==1400||a.x!==930)return d;
 return 'M1017 183 C1047 183 1029 311 1090 311 H1232 C1286 311 1265 '+b.y+' 1307 '+b.y
}
function loopChart(){
 const s=sim,rows=[{i:0,score:76,best:76,hard:[]},...s.rounds],p=graph.loop.policy;
 const x=i=>23+i*380/p.limit,y=v=>98-(v-72)*3.1;
 const path=k=>rows.map((r,i)=>(i?'L':'M')+x(i)+' '+y(r[k])).join(' ');
 let svg='<svg viewBox="0 0 428 124" width="100%" aria-label="Scores by round">';
 svg+='<path d="M23 '+y(p.target)+'H404" stroke="#98b4a8" stroke-dasharray="4 5"/><text x="23" y="'+(y(p.target)-6)+'" fill="#39715d">Target '+p.target+'</text>';
 svg+='<path d="M23 98H404" stroke="#dcdfe5"/><path d="'+path('score')+'" stroke="#a0afc3" stroke-width="1.6" fill="none"/><path d="'+path('best')+'" stroke="#3368c7" stroke-width="2.6" fill="none"/>';
 for(let i=0;i<=p.limit;i++){let r=rows[i];svg+='<text x="'+x(i)+'" y="117" text-anchor="middle" fill="#667080">R'+i+'</text>';if(!r)continue;
 let c=r.hard.length?'#bf473a':r.action==='Rollback'?'#bf742a':r.best===r.score?'#3368c7':'#88929f';
 svg+='<circle cx="'+x(i)+'" cy="'+y(r.score)+'" r="5.4" fill="'+c+'" stroke="white" stroke-width="2"/>'}
 return svg+'</svg>'
}
function loopCard(){
 if(!loopOpen||!graph.loop||loopSelect||insideSkill)return '';
 const r=loopBounds(graph.loop.ids);
 if(r.top+r.h>325||graph.blocks.some(b=>b.x>740&&b.x<1382&&b.y>320&&b.y<676))return '';
 return '<button class="loopPlot" data-do="loopHistory"><span class="spread"><b>Best checkpoint</b><span>R'+sim.rev+' · '+sim.best+' pts</span></span>'+loopChart()+'<span class="legend"><i></i> Best <i></i> Candidate <i></i> Failed check</span></button>'
}
function loopPanel(){
 const {policy:p,ids}=graph.loop,s=sim,n=s.rounds.length,ok=loopValid(graph.loop,graph);
 const label=(title,body)=>'<label class="loopRow"><span>'+title+'</span>'+body+'</label>';
 const number=(name,title,min,max)=>label(title,'<input type="number" data-param="'+name+'" id="set-'+name+'" value="'+p[name]+'" min="'+min+'" max="'+max+'" step="1" required>');
 const select=(name,title,choices)=>label(title,'<select id="set-'+name+'" data-param="'+name+'">'+choices.map(([k,v])=>'<option value="'+k+'"'+((name==='contrast'?p.validators.contrast:p[name])===k?' selected':'')+'>'+v+'</option>').join('')+'</select>');
 const staticRule=(name,v)=>'<div class="loopRow"><span>'+name+'</span><small>'+ic('lock',13)+v+'</small></div>';
 const rule='<div class="loopGroup"><div class="spread"><h3>Validators</h3><small>UI Design</small></div>'+staticRule('UI tests','Required')+staticRule('Keyboard path','Required')+staticRule('Visual hierarchy','Advisory')+select('contrast','Contrast',[['advisory','Advisory'],['required','Required']])+'</div>';
 let policy=rule+'<div class="loopGroup"><h3>Checkpoint & rollback</h3>'+number('gain','Min. gain (pts)',1,10)+number('drop','Roll back at a loss of (pts)',1,20)+select('rollback','On regression',[['auto','Restore best'],['ask','Ask me first']])+'</div>'+
 '<div class="loopGroup"><h3>Stop conditions</h3>'+number('target','Target score',77,100)+number('limit','Round limit',1,8)+number('stall','No gain (valid rounds)',1,5)+select('stale','On a plateau',[['pivot','Pivot once'],['ask','Ask me'],['stop','End trial']])+'</div>'+
 '<div class="loopGroup">'+select('scenario','Sample data',[['repair','UI redesign'],['stall','Plateau'],['review','Low contrast']])+'<p>R0 starts at 76. Failed checks interrupt the plateau count. A rule change starts a fresh trial. The two owner approvals are separate.</p></div>';
 const picked=s.rounds[loopPick-1]||s.rounds.at(-1);
 let history='<div class="loopSummary"><div class="spread"><b>'+esc(s.stop||(s.pause?'Awaiting owner':n?'In progress':'Ready to simulate'))+'</b>'+btn('loopReport',ic('download',15)+' Log','link')+'</div><p>Best R'+s.rev+' · '+s.best+' pts &nbsp; / &nbsp; Target '+p.target+' · '+n+' of '+p.limit+' rounds</p></div>';
 if(!n)history+='<p class="space">Choose Step for one round, or Run for the full example.</p>';
 else history+='<div class="logList">'+s.rounds.map(r=>'<button data-do="loopPick:'+r.i+'" class="logRow '+(r.i===picked.i?'current':'')+'"><span>R'+r.i+'</span><b>'+r.score+'</b><span>'+(r.delta>0?'+':'')+r.delta+'</span><strong class="ev'+r.event.split(' ')[0]+'">'+esc(r.event)+'</strong></button>').join('')+'</div>';
 if(picked)history+='<div class="loopDetail"><div class="spread"><b>R'+picked.i+' · '+esc(picked.action)+'</b><small>vs R'+picked.base+'</small></div><p>'+esc(picked.detail)+'. '+esc(picked.reason)+'</p><p>'+esc(picked.hard.length?'Failed · '+picked.hard.map(k=>loopNames[k]).join(', '):'Required checks passed')+(picked.warn.length?' · Advisory: '+esc(picked.warn.map(k=>loopNames[k]).join(', ')):'')+'</p><small>Checkpoint after R'+picked.i+' · R'+picked.rev+' / '+picked.best+' pts</small></div>';
 history+='<p class="trialDisclaimer">Simulated observations only. No project checks, files or approvals changed.</p>';
 const done=!!s.stop,paused=!!s.pause,play=!!loopTimer;
 const controls=paused?btn('loopResume',s.pause==='rollback'?'Restore R'+s.rev:'Try another strategy','button hot')+btn('loopEnd','End trial','button'):play?btn('loopPause','Pause','button hot'):done?btn('loopAgain',ic('reset',15)+' Replay','button hot')+btn('loopReport',ic('download',15)+' Log','button'):btn('loopOne',ic('next',15)+'Step','button')+btn('loopRun',ic('play',15)+(n?'Continue':'Run trial'),'button hot');
 return '<aside class="inspector loopPanel"><div class="cap"><div class="spread"><span class="subhead">Simulation · '+ids.length+' nodes</span>'+btn('loopClose',ic('no'),'icon','Close iteration')+'</div><div class="titleWrap">'+ic('repeat',21,'#345fc5')+'<h2>Iteration 01</h2>'+btn('loopFrame','Redraw','link')+'</div>'+tabs([['loopPolicy','Policy'],['loopHistory','Rounds'+(n?' · '+n:'')]],loopView==='policy'?'loopPolicy':'loopHistory')+'</div><div class="inner">'+(ok?'':'<p class="loopErr">The selected nodes need a connected path. Reconnect them or redraw this region.</p>')+(loopView==='policy'?policy:history)+'</div><div class="base"><div class="spread">'+btn('loopReset',ic('reset',16)+' Reset','link')+'<div class="loopBtns">'+(ok?controls:'')+'</div></div></div></aside>'
}
function loopShow(view='policy'){
 resetSelection();loopSelect=false;loopOpen=true;loopView=view;render()
}
function loopAdvance(auto){
 if(!loopOpen||page!=='canvas')return;
 if(!graph.loop||!loopValid(graph.loop,graph))return;
 clearTimeout(loopTimer);loopTimer=null;
 loopStep(sim,graph.loop.policy);loopPick=sim.rounds.length;loopView='history';
 if(auto&&!sim.stop&&!sim.pause)loopTimer=setTimeout(()=>loopAdvance(true),840);
 render(false);const body=document.querySelector('.loopPanel .inner');if(body)body.scrollTop=0
}
function loopAction(k,x){
 if(!k.startsWith('loop'))return false;
 if(k==='loopMake'){
  const c={kind:'iteration.v1',ids:[...multi],policy:structuredClone(graph.loop?.policy||loopSeed)};
  if(!loopValid(c,graph)){tell('Select two or more connected nodes between the two approval gates.');return true}
  clearTimeout(tid);$('toast').hidden=true;remember();graph.loop=c;loopReset();recheck();loopShow();return true
 }
 if(!graph.loop)return true;
 if(k==='loopFrame'){
  clearTimeout(loopTimer);loopTimer=null;resetSelection();loopOpen=false;loopSelect=true;render();
  tell('Drag around Build, Unravel Lab and UI tests. Select Create iteration.');return true
 }
 if(k==='loopShow'||k==='loopPolicy'||k==='loopHistory'){clearTimeout(loopTimer);loopTimer=null;loopShow(k==='loopHistory'?'history':'policy');return true}
 if(k==='loopClose'){resetSelection();render();return true}
 if(k==='loopPick'){loopPick=+x;render(false);return true}
 if(k==='loopReset'){loopReset();loopView='policy';render();return true}
 if(k==='loopReport'){
  const output={simulationOnly:true,approved:false,controller:graph.loop,baseline:{rev:0,score:76},trial:sim};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}));a.download='UI-Design.trial.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return true
 }
 if(k==='loopPause'){clearTimeout(loopTimer);loopTimer=null;render(false);return true}
 if(k==='loopResume'||k==='loopEnd'){
  if(!sim.pause)return true;
  const r=sim.rounds.at(-1);r.ownerDecision=k==='loopEnd'?'stop':sim.pause==='rollback'?'restore':'pivot';
  if(k==='loopEnd')sim.stop='Owner stopped';else if(sim.pause==='stalled')sim.pivots++;
  r.reason+=' Owner chose '+r.ownerDecision+'.';sim.pause='';sim.streak=0;loopPick=r.i;loopView='history';render(false);return true
 }
 if(k==='loopAgain')loopReset();
 if(['loopOne','loopRun','loopAgain'].includes(k))loopAdvance(k!=='loopOne');
 return true
}
document.addEventListener('change',e=>{
 const el=e.target,k=el.dataset.param;if(!k||!graph.loop)return;
 const p=structuredClone(graph.loop.policy),v=el.type==='number'?el.valueAsNumber:el.value;
 if(k==='contrast')p.validators.contrast=v;else p[k]=v;
 if(!loopValid({...graph.loop,policy:p},graph)){tell('Choose a valid setting'+(el.min?' ('+el.min+'–'+el.max+')':'')+'.');if(el.type==='number')el.value=graph.loop.policy[k];else render(false);return}
 if(el.type==='number'&&v===graph.loop.policy[k])return;
 remember();graph.loop.policy=p;loopReset();recheck();if(el.type==='number')refreshNumericPolicy();else render(false)
})
paths.repeat='M4 10V8a3 3 0 0 1 3-3h13m-4-4 4 4-4 4M20 14v2a3 3 0 0 1-3 3H4m4-4-4 4 4 4';
