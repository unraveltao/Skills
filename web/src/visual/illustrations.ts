import {ico} from './brand'
import {views} from './catalog'

export function mini(k:number){
 const color=views[k][3],pos=[[],[[33,61],[107,26],[107,61],[107,96],[182,61],[255,61]],[[32,61],[102,61],[177,30],[177,92],[249,61]],[[32,61],[105,61],[180,61],[254,61]]][k],edges=[[],[[0,1],[0,2],[0,3],[1,4],[2,4],[3,4],[4,5]],[[0,1],[1,2],[1,3],[2,4],[3,4]],[[0,1],[1,2],[2,3]]][k]
 return `<svg viewBox="0 0 287 122" fill="none" aria-hidden="true"><g stroke="#8e9aa9">${edges.map(([a,b])=>{let [x,y]=pos[a],[u,v]=pos[b];return '<path d="M'+x+' '+y+' C'+(x+54)+' '+y+' '+(u-54)+' '+v+' '+u+' '+v+'"/>'}).join('')}</g>${k==3?'<path stroke="'+color+'" stroke-dasharray="4 3" d="M180 75v9q0 12-12 12h-51q-12 0-12-12v-7"/><path stroke="'+color+'" d="M100 83l5-6 5 6"/>':''}${pos.map(([x,y],i)=>{let hi=[0,4,1,2][k]==i;return `<g transform="translate(${x},${y})"><rect x="-22" y="-12" width="44" height="26" rx="6" fill="#12284009"/><rect x="-22" y="-13" width="44" height="25" rx="6" fill="${hi?['','#eee9f7','#e4eeff','#dcf3ee'][k]:'white'}" stroke="${hi?color:'#c9cfd6'}"/><g transform="translate(-16 -6.5)" color="${hi?color:'#697689'}">${ico(hi?views[k][1]:['chat','layout','pen','doc','check','lock'][i],12)}</g><path stroke="${hi?color:'#abb6c3'}" stroke-width="1.5" d="M0-3h15M0 2h10"/></g>`}).join('')}</svg>`
}
export function picture(j:number){
 const block=(x:number,y:number,i:string,c='#63748c',t='white')=>`<g transform="translate(${x} ${y})"><rect x="-26" y="-14" width="52" height="31" rx="7" fill="#142e5610"/><rect x="-26" y="-16" width="52" height="31" rx="7" fill="${t}" stroke="${t==='white'?'#b9c3cf':c}"/><g transform="translate(-20 -8)" color="${c}">${ico(i,16)}</g><path stroke="${c}" opacity=".65" stroke-width="2" d="M2-4H18M2 3H12"/></g>`
 const wire='<g stroke="#8494a9" stroke-width="1.3">'
 const images=[
 wire+'<path d="M56 30C107 30 83 60 135 60M56 90C107 90 83 60 135 60H228"/></g>'+block(49,30,'chat','#94653e')+block(49,90,'spark','#7b66a7')+block(144,60,'flow','#456cad','#e8f0ff')+block(238,60,'doc')+'<path d="M154 69l18 7-9 3-3 9z" fill="#4369ae" stroke="white"/>',
 wire+'<path d="M59 60H226"/><path d="M143 14V106" stroke-dasharray="4 5" stroke="#b88b48"/></g>'+block(57,60,'check','#27786e')+block(230,60,'box')+'<g fill="#be8b45"><circle cx="143" cy="14" r="2.5"/><circle cx="143" cy="106" r="2.5"/></g><circle cx="143" cy="60" r="20" fill="#fff3db" stroke="#d3a966"/><g color="#a2631e" transform="translate(133 50)">'+ico('lock',20)+'</g>',
 wire+'<path d="M64 60H177M149 55l6 5-6 5" stroke-dasharray="4 4"/></g>'+block(61,60,'flow','#27786e','#e1f4ef')+'<g transform="translate(176 28)" stroke="#518780" fill="white"><rect x="13" y="0" width="49" height="58" rx="4" transform="rotate(10 36 30)"/><rect x="5" y="2" width="49" height="58" rx="4" transform="rotate(4 30 30)"/><rect x="-5" y="6" width="49" height="58" rx="4" fill="#ecf8f4"/><g color="#26736b" transform="translate(7 14)">'+ico('box',24)+'</g><path d="M6 46h27M6 53h17" stroke-width="2" opacity=".7"/></g>'
 ]
 return '<svg aria-hidden="true" viewBox="0 0 286 120" fill="none" stroke-linecap="round" stroke-linejoin="round">'+images[j]+'</svg>'
}
