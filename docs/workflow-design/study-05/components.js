// Declarative component preview. Deliberately no runner or external API.
paths.flask='M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 14q3-2 5 0t5 0M10 17h.1M14 18h.1';
colors.flask='#19796f';
const labDefault=/*LAB_DATA*/;
const labTemplates=new Map();
function readComponent(d){
 const require=(ok,t)=>{if(!ok)throw Error(t)};
 const str=(s,n=48)=>typeof s==='string'&&!!s.trim()&&s.length<=n;
 const key=s=>str(s)&&/^[a-z][a-z0-9_]*$/i.test(s)&&!Object.hasOwn(Object.prototype,s);
 const shape=(o,names)=>require(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>names.split(' ').includes(k)),'Use supported fields only. No scripts or commands.');
 shape(d,'format id version title action icon description input output parameters');
 require(d.format==='composer.component/1'&&str(d.id)&&/^[a-z][a-z0-9._-]*$/.test(d.id)&&str(d.version,18)&&/^\d+\.\d+\.\d+$/.test(d.version),'Check the format, ID and version.');
 require(str(d.title,24)&&str(d.action,36)&&str(d.description,260)&&['flask','doc','screen','flow','key','diff','reset'].includes(d.icon),'Check title, description, action and icon.');
 for(const p of [d.input,d.output]){shape(p,'key type');require(key(p.key)&&str(p.type)&&/^[a-z][a-z0-9-]*$/.test(p.type),'Invalid port');}
 require(Array.isArray(d.parameters)&&d.parameters.length<=12,'Use up to 12 parameters.');
 const seen=new Set();
 for(const f of d.parameters){
  shape(f,'key label type default'+(f.type==='select'?' options':f.type==='integer'?' min max':''));
  require(key(f.key)&&!seen.has(f.key)&&str(f.label,36),'Parameter keys must be unique.');seen.add(f.key);
  if(f.type==='integer')require(Number.isSafeInteger(f.min)&&Number.isSafeInteger(f.max)&&f.min<=f.max,'Invalid number bounds');
  if(f.type==='select')require(Array.isArray(f.options)&&f.options.length>0&&f.options.length<=20&&f.options.every(s=>str(s))&&new Set(f.options).size===f.options.length,'Invalid options');
  require(labValid(f,f.default),'Unsupported type or default for '+f.key);
 }
 return d
}
function labValid(f,v){return f.type==='integer'?Number.isSafeInteger(v)&&v>=f.min&&v<=f.max:f.type==='select'?f.options.includes(v):f.type==='boolean'?typeof v==='boolean':f.type==='text'&&typeof v==='string'&&v.length<=90}
function labTemplate(d){return {title:d.title,kind:'tool',source:d.action,icon:d.icon,body:d.description,component:structuredClone(d),config:Object.fromEntries(d.parameters.map(f=>[f.key,f.default]))}}
function registerComponent(d){readComponent(d);labTemplates.set(d.id,labTemplate(d))}
const labPorts={'node-build':{output:{key:'artifact',type:'build-ref'}},'node-tests':{input:{key:'environment',type:'environment-id'}}};
function labPort(b,k){return b?.component?.[k]||labPorts[b?.id]?.[k]}
function labIssue(a,b,links){
 if(!a?.component&&!b?.component)return '';
 const p=labPort(a,'output'),q=labPort(b,'input');
 if(!p||!q||p.type!==q.type)return 'Cannot connect · '+(p?.type||'No typed output')+' → '+(q?.type||'No typed input');
 if(links.some(l=>l.to===b.id))return 'Disconnect the current input first.';
 return ''
}
function labEdge(l,nodes=graph.blocks){
 const a=nodes.find(n=>n.id===l.from),b=nodes.find(n=>n.id===l.to);
 if(!a?.component&&!b?.component)return l;
 return {id:l.id,from:l.from,to:l.to,binding:{output:labPort(a,'output').key,input:labPort(b,'input').key,type:labPort(a,'output').type}}
}
function labCheck(b){
 const d=readComponent(b.component);
 if(!b.config||Object.keys(b.config).length!==d.parameters.length||!d.parameters.every(f=>labValid(f,b.config[f.key])))throw Error('Invalid component values');
}
function labFocus(b){
 if(!b||insideSkill||!$('canvas')||innerWidth<=740)return;
 const w=$('canvas').clientWidth,h=$('canvas').clientHeight;
 base=Math.min(1.24,(w-38)/942,(h-148)/825);mid=1177;mY=243;tx=ty=0;zoom=1;
 if(Math.abs(b.x-mid)>320||Math.abs(b.y-mY)>320){mid=b.x;mY=b.y}
 draw()
}
function labPanel(b){
 const d=b.component;
 function field(f){
  const id='lab-'+f.key,v=b.config[f.key],at=' id="'+id+'" data-par="'+f.key+'"';
  const c=f.type==='select'?'<select'+at+'>'+f.options.map(o=>'<option'+(v===o?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select>':
    f.type==='boolean'?'<input'+at+' type="checkbox" role="switch"'+(v?' checked':'')+'>':
    '<input'+at+(f.type==='integer'?' type="number" required min="'+f.min+'" max="'+f.max+'" step="1"':' maxlength="90"')+' value="'+esc(v)+'">';
  return '<label class="labfield" for="'+id+'"><span>'+esc(f.label)+'</span>'+c+'</label>'
 }
 function port(k,isIn){
  const l=(isIn?inList(b.id):outList(b.id))[0],other=l&&block(isIn?l.from:l.to);
  return '<div class="labport"><div class="labhint">'+ic(isIn?'import':'download',14)+' '+(isIn?'Input':'Output')+'<code>'+esc(d[k].type)+'</code></div>'+
   (other?'<div class="labref">'+emblem(other.icon,17)+'<span>'+esc(other.title)+'<b>.'+esc(labPort(other,isIn?'output':'input').key)+'</b></span>'+btn('unlink:'+l.id,ic('no',15),'icon','Disconnect '+esc(other.title))+'</div>':
   btn('labWire:'+k,ic('plus',14)+(isIn?'Choose source':'Choose destination'),'link labref'))+'</div>'
 }
 return '<div class="labbox"><div class="spread"><strong>'+esc(d.action)+'</strong>'+btn('labDef','Definition','link')+'</div><p class="labdraft">Design only · No environment will start.</p>'+port('input',true)+'<h3>Parameters</h3>'+d.parameters.map(field).join('')+'<div id="labError" role="alert"></div>'+port('output',false)+'<div class="labfoot">'+btn('labData',ic('doc',14)+' Preview data','link')+btn('labRewire','Reconnect','link')+'</div></div>'
}
function labData(b){
 return {component:b.component.id,version:b.component.version,execution:'design-only',settings:b.config,bindings:[...inList(b.id),...outList(b.id)].map(l=>labEdge(l)),notes:notesFor(b.id)}
}
function labDialog(d){
 dialog('Import component','<p class="desc mt">Load a JSON file or edit this definition. The form is generated from parameters. Existing nodes keep their own version.</p><input id="labFile" type="file" accept=".json,application/json" hidden><div class="labfoot">'+btn('labFile',ic('folder',15)+' Open JSON','button')+btn('labSave',ic('download',15)+' Save JSON','button')+'</div><textarea spellcheck="false" id="labText" aria-label="Component definition">'+esc(JSON.stringify(d,null,2))+'</textarea><p id="labStatus" role="status"></p>'+btn('labImport','Import to library','button hot wide'));
 $('labFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  if(f.size>20000)return $('labStatus').textContent='File exceeds 20 KB.';
  try{$('labText').value=await f.text();labSummary()}catch{$('labStatus').textContent='Could not read file.'}
 };
 $('labText').oninput=labSummary;labSummary()
}
function labSummary(){
 try{const d=readComponent(JSON.parse($('labText').value));$('labStatus').textContent=d.title+' · '+d.parameters.length+' controls · '+d.input.type+' → '+d.output.type;return d}
 catch(e){$('labStatus').textContent=e.message.slice(0,125)}
}
function labAction(k,x){
 const b=block(selected);
 if(k==='labOpen'||k==='labDef'){labDialog(k==='labDef'?b.component:labDefault);return true}
 if(k==='labFile'){$('labFile').click();return true}
 if(k==='labSave'||k==='labImport'){
  const d=labSummary();if(!d)return true;
  if(k==='labSave'){
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download=d.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return true
  }
  registerComponent(d);$('box').close();sidebar=true;sideMode='parts';query='';resetSelection();render();$('bucket').scrollTop=0;
  tell(d.title+' imported. Click or drag it from the library.');return true
 }
 if(k==='labData'){dialog('Data preview','<p class="desc">Port references only. Values are supplied at runtime.</p><pre>'+esc(JSON.stringify(labData(b),null,2))+'</pre>');return true}
 if(k==='labWire'){
  const isIn=x==='input',opts=graph.blocks.filter(o=>o.id!==b.id&&!linkIssue(isIn?o.id:b.id,isIn?b.id:o.id));
  dialog(isIn?'Choose source':'Choose destination','<p class="desc">Compatible ports in this stage</p>'+(opts.map(o=>btn('labBind:'+o.id,emblem(o.icon,18)+esc(o.title)+' · '+esc(labPort(o,isIn?'output':'input').key),'button wide mt')).join('')||'<p>No compatible ports available.</p>'));
  $('dlg').dataset.direction=x;return true
 }
 if(k==='labBind'){$('box').close();if($('dlg').dataset.direction==='input')link(x,b.id);else link(b.id,x);return true}
 if(k==='labRewire'){
  remember();graph.links=graph.links.filter(l=>l.to!==b.id&&l.from!==b.id);recheck();render(false);
  tell('Build output → Lab input. Then Lab output → UI tests input.');return true
 }
 return false
}
document.addEventListener('change',e=>{
 const t=e.target,k=t.dataset.par,b=block(selected);if(!k||!b?.component)return;
 const f=b.component.parameters.find(f=>f.key===k);if(!f)return;
 const v=f.type==='boolean'?t.checked:f.type==='integer'?t.valueAsNumber:t.value;
 if(!labValid(f,v)){t.value=b.config[k];$('labError').textContent=f.label+' must be '+f.min+'–'+f.max+'. Previous value kept.';return}
 $('labError').textContent='';if(b.config[k]!==v){remember();b.config[k]=v;recheck();topbar()}
});
function labInit(){
 registerComponent(labDefault);
 graph.blocks.push({...labTemplate(labDefault),id:'node-lab',x:1167,y:125});
 graph.links=graph.links.filter(l=>l.from!=='node-build'||l.to!=='node-tests');
 graph.links.push({id:'source-lab',from:'node-build',to:'node-lab'},{id:'lab-test',from:'node-lab',to:'node-tests'});
 graph.notes.push({id:'lab-tip',targetId:'node-lab',type:'comment',text:'Start fresh with\nevery build.'});
 for(const [id,y] of [['node-tests',125],['node-compare',275],['node-review',425],['node-recovery',575]])Object.assign(block(id),{x:1400,y});
 block('node-release').x=1760;
 if(innerWidth>740)selected='node-lab';
}