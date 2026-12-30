import { get } from '../navigation'
import { type Point } from '../../compose'
import { type Session } from './session'
import { type Selection } from './chrome'
import { paint } from './graph'

interface Drag {
  pointer:number
  id?:string
  start:Point
  origin:Point
  next?:Point
}

export class Viewport {
  private canvas=get('#canvas')
  private dx=0
  private dy=0
  private zoom=1
  private scale=1
  private drag?:Drag
  private suppressClick=false
  private session:Session
  private state:Selection
  private save:(change:unknown)=>Promise<void>

  constructor(session:Session,state:Selection,save:(change:unknown)=>Promise<void>) {
    this.session=session
    this.state=state
    this.save=save
    const el=this.canvas
    el.addEventListener('pointerdown',event=>this.down(event))
    document.addEventListener('pointermove',event=>this.move(event))
    document.addEventListener('pointerup',event=>this.end(event,true))
    document.addEventListener('pointercancel',event=>this.end(event,false))
    el.addEventListener('wheel',e=>{
      e.preventDefault()
      const r=el.getBoundingClientRect()
      const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,prev=this.scale
      this.magnify(Math.exp(-e.deltaY*.0011))
      this.dx=x-(x-this.dx)*this.scale/prev
      this.dy=y-(y-this.dy)*this.scale/prev
      this.transform()
    },{passive:false})
    el.addEventListener('click',e=>{
      if(this.suppressClick&&e.detail){e.stopPropagation();this.suppressClick=false}
    })
    el.addEventListener('focusin',e=>{
      const button=e.target
      if(!(button instanceof HTMLButtonElement)||!button.matches(':focus-visible')||button.closest('#crumb'))return
      const box=button.getBoundingClientRect(),r=el.getBoundingClientRect()
      this.dx+=Math.max(r.left+12-box.left,0)+Math.min(r.right-12-box.right,0)
      this.dy+=Math.max(r.top+94-box.top,0)+Math.min(r.bottom-88-box.bottom,0)
      el.scrollLeft=el.scrollTop=0
      this.transform()
    })
  }

  draw() {
    paint(this.session.data,this.state)
    this.controls()
    this.transform()
  }

  fit() {
    this.dx=this.dy=0
    this.zoom=1
    this.draw()
  }

  magnify(factor:number) {
    this.zoom=Math.max(.32,Math.min(4,this.zoom*factor))
    this.transform()
  }

  exposeNode(id:string) {
    const box=this.canvas.getBoundingClientRect(),panel=get('#drawer').getBoundingClientRect()
    const {x,y}=this.session.data.layout[id]
    const cx=box.width/2+(x-846)*this.scale+this.dx
    const available=panel.left-box.left
    if(available>235){
      this.dx+=Math.max(112,Math.min(available-118,cx))-cx
      const cy=box.height/2+(y-330)*this.scale+this.dy
      this.dy+=Math.max(135,Math.min(box.height-135,cy))-cy
      this.transform()
    }
  }

  exposeTrial() {
    this.fit()
    if(innerWidth>800) {
      this.zoom=Math.min(1,(this.canvas.clientWidth-378)/(this.scale*1692))
      this.dx=-183
      this.transform()
    }
  }

  private transform() {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    const fit=w<760 ? Math.max(.24,Math.min(.86,(h-160)/660)*this.zoom)
      :Math.min((w-20)/1692,(h-143)/660,1.45)*this.zoom
    const s=this.scale=Math.max(.18,fit)
    get('#world').style.transform=`translate(${w/2-846*s+this.dx}px,${h/2-330*s+this.dy+(w<650?37:0)}px) scale(${s})`
    get('.pct').textContent=Math.round(s*100)+'%'
    this.canvas.style.backgroundPosition=this.dx+'px '+this.dy+'px'
  }

  controls() {
    const tool=this.state.tool
    for(const act of ['cursor','hand','note']) {
      const button=get('[data-a="'+act+'"]')
      button.classList.toggle('active',tool===act)
      button.setAttribute('aria-pressed',String(tool===act))
    }
    this.canvas.className=tool==='hand'?'pan':tool==='note'?'noteMode':''
    get<HTMLButtonElement>('[data-a=undo]').disabled=!this.session.canUndo
    get<HTMLButtonElement>('[data-a=redo]').disabled=!this.session.canRedo
  }

  private down(e:PointerEvent) {
    if(this.drag||this.session.pending||e.button!==0||!(e.target instanceof Element))return
    this.suppressClick=false
    if(e.target.closest('.pencil,.gate,#crumb,.bundle,.groupbox,.nest'))return
    const id=this.state.tool==='hand'?undefined:e.target.closest<HTMLElement>('.node')?.dataset.id
    if(this.state.tool==='note'&&id)return
    this.drag={pointer:e.pointerId,id,start:{x:e.clientX,y:e.clientY},
      origin:id?this.session.data.layout[id]:{x:this.dx,y:this.dy}}
  }

  private move(e:PointerEvent) {
    const drag=this.drag
    if(!drag||drag.pointer!==e.pointerId)return
    const x=e.clientX-drag.start.x,y=e.clientY-drag.start.y
    if(!drag.next && Math.hypot(x,y)<5)return
    if(!drag.next)this.canvas.setPointerCapture(e.pointerId)
    if(drag.id){
      drag.next=limit(drag.origin.x+x/this.scale,drag.origin.y+y/this.scale)
      paint(this.session.data,this.state,{...this.session.data.layout,[drag.id]:drag.next})
    }else{
      drag.next={x:drag.origin.x+x,y:drag.origin.y+y}
      this.dx=drag.next.x
      this.dy=drag.next.y
      this.transform()
    }
  }

  private end(e:PointerEvent,commit:boolean) {
    const drag=this.drag
    if(!drag||drag.pointer!==e.pointerId)return
    this.drag=undefined
    if(!drag.next)return
    this.suppressClick=true
    if(!commit){
      if(!drag.id){this.dx=drag.origin.x;this.dy=drag.origin.y}
      this.draw()
    }else if(drag.id){
      void this.save({op:'move',id:drag.id,...drag.next})
    }
  }
}

export const limit=(x:number,y:number)=>({
  x:Math.min(1599,Math.max(92,Math.round(x))),
  y:Math.min(615,Math.max(45,Math.round(y)))
})
