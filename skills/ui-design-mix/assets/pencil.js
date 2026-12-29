/* Pencil v1. Adapted from UI Design V7. Plain DOM, no external requests. */
(()=>{
const css=document.createElement('style');
css.textContent=`
.ink-note{appearance:none;position:absolute;z-index:4;inset:auto auto calc(100% + 10px) 50%;width:202px;padding:0;margin:0;display:block;height:auto;min-height:0;overflow:visible;box-sizing:border-box;background:transparent;border:0;box-shadow:none;text-align:center;transform:translateX(-50%) rotate(-4deg);transform-origin:center bottom;cursor:text;color:var(--ink-pencil,#365fad);font:500 var(--ink-size,23px)/1.03 "Caveat","Segoe Print","Kaiti SC",KaiTi,cursive;letter-spacing:normal;text-transform:none;white-space:pre-wrap;overflow-wrap:anywhere}
.ink-note:hover{background:transparent;color:#123f97}
.ink-note:focus-visible{outline:2px dashed currentColor;outline-offset:5px;border-radius:4px}
.ink-note span{font:inherit;color:inherit;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;white-space:pre-wrap}
.ink-note svg{display:block!important;width:76px!important;height:60px!important;margin:3px auto 0;transform:rotate(4deg);fill:none;stroke:currentColor;stroke-width:2.1;pointer-events:none}
.ink-edit{box-sizing:border-box;width:min(330px,94vw);margin:auto;padding:18px;background:#fff;color:#232730;border:1px solid #d4d7de;border-radius:12px;box-shadow:0 14px 50px #23273020;font:14px/1.4 system-ui}
.ink-edit::backdrop{background:#272c372b}
.ink-edit textarea{box-sizing:border-box;width:100%;padding:10px;margin:10px 0;min-height:96px;resize:vertical;display:block;border:1px solid #bbbfc6;border-radius:6px;font:16px/1.5 system-ui}
.ink-edit menu{margin:0;padding:0;display:flex;justify-content:flex-end;gap:10px}
.ink-edit button{display:inline-block;position:static;border:1px solid #dddfe4;background:white;color:#30343b;font:14px system-ui;border-radius:6px;padding:8px 12px;cursor:pointer}
.ink-edit button:last-child{background:#24272d;color:white}
`;
document.head.append(css);
const curve='M34 6C17 39 26 61 56 74M43 74Q55 76 60 76Q57 68 52 61';
function mount(host,record,onEdit=()=>{}){
 if(!host||!record?.targetId||!record.id||typeof record.text!=='string')throw Error('Ink needs a positioned host and a stable note');
 if(host.dataset.nodeId!==record.targetId)throw Error('Wrong note target');
 host.querySelector(':scope > .ink-note')?.remove();
 const el=document.createElement('button');el.type='button';el.className='ink-note';el.dataset.targetId=record.targetId;el.dataset.noteId=record.id;
 el.innerHTML='<span></span><svg aria-hidden="true" viewBox="0 0 100 87" stroke-linecap="round" stroke-linejoin="round"><path d="'+curve+'"/></svg>';
 function paint(){el.firstChild.textContent=record.text;el.title=record.text;el.setAttribute('aria-label','Edit note for '+record.targetId+': '+record.text)}
 paint();host.append(el);
 el.onpointerdown=e=>e.stopPropagation();
 el.onclick=e=>{
  e.stopPropagation();
  const d=document.createElement('dialog');d.className='ink-edit';
  d.innerHTML='<form><label>Note for <b></b><textarea maxlength="96" required></textarea></label><menu><button type="button">Cancel</button><button type="submit">Save note</button></menu></form>';
  d.querySelector('b').textContent=record.targetId;
  const input=d.querySelector('textarea'); input.value=record.text;
  d.querySelector('button').onclick=()=>d.close();
  d.querySelector('form').onsubmit=ev=>{ev.preventDefault();const s=input.value.trim();if(!s){input.focus();return}record.text=s;paint();d.close();onEdit({...record})};
  d.onclose=()=>{d.remove();if(el.isConnected)el.focus()};
  document.body.append(d);d.showModal();input.focus();
 };
 return el
}
window.PencilNote=Object.freeze({mount});
})();