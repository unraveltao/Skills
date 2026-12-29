// The number field remains a native spinbutton for keyboard and assistive technology.
function attachSteppers(){
 for(const input of document.querySelectorAll('.inspector input[type=number]')){
  const row=input.closest('label.loopRow,label.labfield');
  if(!row||!input.id)continue;
  const group=document.createElement('div'),title=document.createElement('label'),stepper=document.createElement('div');
  group.className=row.className;
  title.htmlFor=input.id;
  title.textContent=row.querySelector('span').textContent;
  stepper.className='numStep';
  input.inputMode='numeric';
  const buttons=[-1,1].map(dir=>{
   const button=document.createElement('button');
   button.type='button';
   button.className=dir<0?'decrease':'increase';
   button.setAttribute('aria-label',(dir<0?'Decrease ':'Increase ')+title.textContent);
   button.setAttribute('aria-controls',input.id);
   button.innerHTML='<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 8h10'+(dir>0?' M8 3v10':'')+'"/></svg>';
   // Preserve partially typed values until the same control commits its step.
   button.onmousedown=e=>e.preventDefault();
   button.onclick=()=>{
    const old=input.value;
    if(!input.validity.valid)input.value=input.defaultValue;
    if(dir<0)input.stepDown();else input.stepUp();
    if(input.value!==old){
     input.dispatchEvent(new Event('input',{bubbles:true}));
     input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    sync();
    if(button.disabled||document.activeElement!==button)input.focus({preventScroll:true});
   };
   return button
  });
  const sync=()=>{
   const value=input.valueAsNumber;
   buttons[0].disabled=Number.isFinite(value)&&value<=Number(input.min);
   buttons[1].disabled=Number.isFinite(value)&&value>=Number(input.max);
  };
  input.addEventListener('input',sync);
  input.addEventListener('change',()=>queueMicrotask(()=>{if(input.isConnected&&input.validity.valid)input.defaultValue=input.value;sync()}));
  input.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();buttons[e.key==='ArrowUp'?1:0].click();return
   }
   if(e.key==='Enter'){e.preventDefault();input.blur()}
  });
  input.addEventListener('blur',()=>{
   const model=input.dataset.param?graph.loop?.policy?.[input.dataset.param]:block(selected)?.config?.[input.dataset.par];
   if(model!==undefined&&input.valueAsNumber!==model)input.dispatchEvent(new Event('change',{bubbles:true}))
  });
  stepper.append(buttons[0],input,buttons[1]);group.append(title,stepper);row.replaceWith(group);sync()
 }
}
function refreshNumericPolicy(){
 loopSync();topbar();
 const chart=document.querySelector('.loopPlot');if(chart)chart.outerHTML=loopCard();
 if($('region'))$('region').outerHTML=loopFrame();
 const rounds=document.querySelector('[data-do="loopHistory"].on, .loopPanel [data-do="loopHistory"]');
 if(rounds)rounds.textContent='Rounds';
}