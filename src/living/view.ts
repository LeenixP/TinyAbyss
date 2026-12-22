import * as T from 'three'
import { createCast } from './cast'
import { createScenery } from './scenery'
import type { World } from './adventure'
import {aimAt,aimStroke,centerOf,fordNames,impactRadius,invalidTarget,powers,strokePower,strikes,type Power} from './divine'
import {tints} from './powers-ui'
import { fordSite,height,knownCell,WORLD,KNOWN_W, type Land, type Point } from './map'
import type { Loaded } from './save'

const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(x,max))
const offset=new T.Vector3(.36,1.18,1).normalize().multiplyScalar(68)
const dayGold=new T.Color(0xffedd2),nightBlue=new T.Color(0xb1caff)
const sky=new T.Color(0xfff9e6),moon=new T.Color(0xadc8fc),stormTint=new T.Color(0xff9a5c)
const duskSun=new T.Color(0xff9d5c),duskSky=new T.Color(0xffc9a8)
type Mode='follow'|'home'|'free'|'atlas'|'watch'
export class View {
  readonly renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  private scene=new T.Scene()
  private cam=new T.OrthographicCamera(-1,1,1,-1,.1,160)
  private sun=new T.DirectionalLight(0xffedd2,2.25)
  private hemi=new T.HemisphereLight(0xfff9e6,0xc3b9ce,1.62)
  private ink:CanvasRenderingContext2D
  private scenery:ReturnType<typeof createScenery>
  private cast:ReturnType<typeof createCast>
  private center=new T.Vector3()
  private dest=new T.Vector3()
  private pos=new T.Vector3()
  private width=14
  private zoom=14
  private pixels=0
  private W=0
  private H=0
  private labels:{x:number,y:number,id:number}[]=[]
  private showHero=0
  private night=-1
  // 神力引起的天光与震动：storm 压暗并染暖，flash 瞬间提亮，jolt 驱动镜头震动。
  readonly mood={storm:{value:0},flash:{value:0}}
  private jolt=0
  private lowMode=false
  calm=false
  readonly shake=(amount:number)=>{if(!this.calm&&!this.lowMode)this.jolt=Math.min(1,this.jolt+amount)}
  private framedPlots=-1
  watchId=0
  mode:Mode='follow'
  aiming:Power|null=null
  brushRadius=1.5
  brushStrength=2
  draft:Point[]=[]
  cursor:{x:number,y:number}|null=null
  aimMessage=''
  aimInvalid=false
  constructor(private land:Land,hero:Point){
    const root=document.querySelector('#field')!
    root.prepend(this.renderer.domElement)
    this.ink=document.querySelector<HTMLCanvasElement>('#overlay')!.getContext('2d')!
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.sun.castShadow=true
    this.sun.shadow.mapSize.set(2048,2048)
    this.sun.shadow.normalBias=.028
    this.sun.shadow.bias=-.00035
    const rim=new T.DirectionalLight(0xa8e5ff,.6)
    rim.position.set(2,4,-7)
    this.scene.add(this.sun,this.sun.target,this.hemi,rim)
    this.scenery=createScenery(this.scene,land,this.mood,this.shake,()=>this.calm)
    this.cast=createCast(this.scene,land)
    this.center.set(hero.x,height(land,hero.x,hero.z)+.44,hero.z)
    this.dest.copy(this.center)
  }
  replace(land:Land,hero:Point){
    this.scenery.dispose()
    this.cast.dispose()
    this.land=land
    this.scenery=createScenery(this.scene,land,this.mood,this.shake,()=>this.calm)
    this.cast=createCast(this.scene,land)
    this.focus('follow')
    this.center.set(hero.x,height(land,hero.x,hero.z)+.44,hero.z)
    this.dest.copy(this.center)
    this.labels=[]
    this.draft=[]
  }
  clearDraft(){this.draft=[]}
  /** 镜头当前对准的地面点，供环境音按位置调整。 */
  get aimed(){return this.dest}
  focus(mode:Mode){
    if(this.mode==='atlas'||this.mode==='home'||mode==='home'||this.zoom>26)this.zoom=14
    this.framedPlots=-1
    this.mode=mode
    if(mode==='follow')this.showHero=1
  }
  watch(id:number){
    this.watchId=id
    this.zoom=10
    this.mode='watch'
  }
  inspect(site:number){
    this.lookAt(this.land.sites[site])
  }
  lookAt(p:Point,zoom=12){
    this.mode='free'
    this.zoom=zoom
    this.dest.set(p.x,height(this.land,p.x,p.z)+.6,p.z)
  }
  // 用镜头的水平和竖直方向包住驿站、地块及屋顶，给上下栏留空。仅在扩地或主动定位时重取景。
  private frameVillage(w:World){
    this.framedPlots=w.village.plots.length
    const home=this.land.sites[0]
    if(!this.framedPlots){
      this.dest.set(home.x,height(this.land,home.x,home.z)+.44,home.z)
      return
    }
    const right=new T.Vector3(offset.z,0,-offset.x).normalize()
    const up=new T.Vector3().crossVectors(offset,right).normalize()
    const bounds=new T.Box2()
    const lodge={x:home.x,z:home.z-1.5}
    for(const p of [lodge,...w.village.plots]){
      const v=new T.Vector3(p.x,height(this.land,p.x,p.z),p.z)
      const x=v.dot(right),y=v.dot(up),radius=p===lodge?3:1.75
      bounds.expandByPoint(new T.Vector2(x-radius,y-radius))
      bounds.expandByPoint(new T.Vector2(x+radius,y+3))
    }
    const span=bounds.getSize(new T.Vector2()),pos=bounds.getCenter(new T.Vector2())
    const width=Math.max(14,span.x/.81,span.y/.59*this.W/this.H)
    this.zoom=width/this.aspectFactor
    this.dest.set(home.x,.6,home.z)
    this.dest.addScaledVector(right,pos.x-this.dest.dot(right)+width*.04)
    this.dest.addScaledVector(up,pos.y-this.dest.dot(up)-width*.045*this.H/this.W)
  }
  private get aspectFactor(){return Math.max(1,this.W/this.H*.83)}
  wheel(delta:number){
    if(this.mode==='atlas'){this.mode='free';this.zoom=this.width/this.aspectFactor}
    this.zoom=clamp(this.zoom*Math.exp(clamp(delta,-180,180)*.002),7,118)
  }
  drag(dx:number,dy:number){
    this.mode='free'
    this.zoom=this.width/this.aspectFactor
    const a=this.unproject(0,0,0),b=this.unproject(dx,dy,0)
    this.dest.copy(this.center)
    this.dest.x=clamp(this.dest.x+a.x-b.x,WORLD.minX,WORLD.maxX)
    this.dest.z=clamp(this.dest.z+a.z-b.z,WORLD.minZ,WORLD.maxZ)
    this.center.copy(this.dest)
  }
  private unproject(x:number,y:number,h:number){
    const p=new T.Vector3(x*2/this.W-1,1-y*2/this.H,0).unproject(this.cam)
    return p.addScaledVector(offset,(h-p.y)/offset.y)
  }
  private project(p:Point,rise=0){
    const v=this.pos.set(p.x,height(this.land,p.x,p.z)+rise,p.z).project(this.cam)
    return {x:(v.x+1)*this.W*.5,y:(1-v.y)*this.H*.5}
  }
  // 仅显式选择神力后取地面交点。普通拾取始终只返回观察对象。
  groundPoint(x:number,y:number){
    const l=this.land
    let ray=this.unproject(x,y,.46)
    for(let i=0;i<3;i++)ray=this.unproject(x,y,Math.max(.1,height(l,ray.x,ray.z)))
    return {x:ray.x,z:ray.z}
  }
  screenPoint(p:Point,rise=.2){return this.project(p,rise)}
  spellTarget(x:number,y:number,w:World,k:Power){
    const l=this.land
    let cursor=this.groundPoint(x,y)
    const wide=this.width>34
    if(k==='heal'||k==='bless'||k==='bolt'){
      let nearest=Math.max(11,this.W/this.width*.8)
      for(const a of [w.hero,...w.actors]){
        if(!a.hp||k==='bless'&&a.id||k==='heal'&&a.id&&a.kind!=='deer'||
          k==='bolt'&&(!a.id||a.kind==='deer'))continue
        const mark=this.project(a,wide?0:.78)
        const d=Math.hypot(mark.x-x,mark.y-y)
        if(d<nearest){cursor={x:a.x,z:a.z};nearest=d}
      }
    }
    if(strokePower(k)){
      const action=aimStroke(k,[cursor],this.brushRadius,this.brushStrength)
      return {action,point:centerOf(w,l,action),problem:invalidTarget(w,l,action)}
    }
    const action=aimAt(w,l,k,cursor,this.brushRadius)
    return {action,point:centerOf(w,l,action),problem:invalidTarget(w,l,action,cursor)}
  }
  private drawAim(w:World,k:Power){
    const g=this.ink,l=this.land
    const {x,y}=this.cursor??{x:this.W*.5,y:this.H*.5}
    const stroke=strokePower(k)
    let {action,point,problem}=this.spellTarget(x,y,w,k)
    if(stroke&&this.draft.length){
      const draft=aimStroke(k,this.draft,this.brushRadius,this.brushStrength)
      action=draft;point=centerOf(w,l,draft);problem=invalidTarget(w,l,draft)
    }
    const color=problem?'#ff8977':tints[k]
    this.aimMessage=stroke?(problem||(this.draft.length?'松开左键施放 · 可继续拖动':'按住左键拖动绘制 · 松手施放')):problem
    this.aimInvalid=!!problem
    g.save()
    const circle=(p:Point,r:number,fill:boolean)=>{
      g.beginPath()
      for(let i=0;i<=48;i++){
        const a=Math.PI*2*i/48
        const v=this.project({x:p.x+r*Math.cos(a),z:p.z+r*Math.sin(a)},.14)
        if(i)g.lineTo(v.x,v.y);else g.moveTo(v.x,v.y)
      }
      g.closePath()
      g.fillStyle=color+'26'
      if(fill)g.fill()
      g.strokeStyle=color;g.stroke()
    }
    if(k==='ford'||k==='sink'){
      const id='id' in action?action.id:-1
      for(let i=0;i<3;i++){
        const p=fordSite(l,i),s=this.project(p,.4)
        const ok=!invalidTarget(w,l,{kind:k,id:i})
        const active=i===id&&!problem
        g.strokeStyle=active?'#fff4ae':ok?tints[k]:'#bbb9ac'
        g.fillStyle=active?'#276958f5':'#13242bf5'
        g.lineWidth=active?3:1.3
        g.beginPath();g.roundRect(s.x-18,s.y-12,36,24,7);g.fill();g.stroke()
        g.fillStyle=ok?'#fff6cd':'#a0b3bc'
        g.fillText(fordNames[i],s.x,s.y)
        if(active)this.aimMessage=fordNames[i]+' · 点击施放'
      }
    }else if(stroke&&'points' in action){
      const pts=action.points.length?action.points:[point]
      const footprint=this.draft.length?this.draft[this.draft.length-1]:pts[0]
      g.lineCap='round';g.lineJoin='round';g.shadowColor='#1c211f';g.shadowBlur=3
      if(pts.length>1){
        const screen=pts.map(p=>this.project(p,.15))
        g.strokeStyle=color+'52';g.lineWidth=Math.max(6,action.radius*2*this.W/this.width)
        g.beginPath();g.moveTo(screen[0].x,screen[0].y);for(let i=1;i<screen.length;i++)g.lineTo(screen[i].x,screen[i].y);g.stroke()
        g.strokeStyle=color;g.lineWidth=2
        g.beginPath();g.moveTo(screen[0].x,screen[0].y);for(let i=1;i<screen.length;i++)g.lineTo(screen[i].x,screen[i].y);g.stroke()
      }
      g.lineWidth=2
      circle(footprint,action.radius,true)
      for(const p of pts.slice(0,-1)){
        const v=this.project(p,.16);g.beginPath();g.arc(v.x,v.y,3,0,Math.PI*2);g.fillStyle=color;g.fill()
      }
      const mark=this.project(footprint,.15)
      g.beginPath();g.arc(mark.x,mark.y,5,0,Math.PI*2)
      g.fillStyle=color;g.fill();g.strokeStyle='#22302b';g.stroke()
    }else{
      g.lineWidth=2;g.shadowColor='#1c211f';g.shadowBlur=3
      circle(point,'radius' in action?action.radius:powers[k].radius,true)
      if(k==='restore')for(const e of l.earth)circle(e,e.radius,false)
      if(k==='forest'||k==='vein')for(const s of l.sites){
        if(s.kind!==(k==='forest'?'wood':'ore'))continue
        const v=this.project(s,1.4)
        g.strokeStyle=tints[k];g.lineWidth=2
        g.beginPath();g.arc(v.x,v.y,12,0,Math.PI*2);g.stroke()
      }
      if(k==='rain'){
        g.setLineDash([4,4]);g.lineWidth=1;g.globalAlpha=.65
        for(const p of strikes({...point,start:0}))circle(p,impactRadius,false)
      }
      const mark=this.project(point,.15)
      g.setLineDash([]);g.globalAlpha=1
      g.beginPath();g.arc(mark.x,mark.y,5,0,Math.PI*2)
      g.fillStyle=color;g.fill();g.strokeStyle='#22302b';g.stroke()
    }
    g.restore()
  }
  pick(x:number,y:number,w:World){
    const ui=clamp(this.W/520,1,1.8)
    // 生灵和标注只返回观察对象。地面没有可传给模拟层的坐标。
    let d=Infinity,site=-1,target=-1
    const scale=this.W/this.width
    const hero=this.project(w.hero,this.width>34?0:.72)
    const arrow=this.project(w.hero,2.12)
    if(Math.hypot(x-hero.x,y-hero.y)<Math.max(11,scale*.86)||
      this.width<=34&&Math.hypot(x-arrow.x,y-arrow.y)<12*ui)return {target:0,site}
    const merchant=w.society.merchant,npc=w.village.npc
    for(const a of [merchant,npc,...w.actors]){
      if('hp' in a&&!a.hp)continue
      const p=this.project(a,.77),t=Math.hypot(p.x-x,p.y-y)
      if(t<Math.max(10,.77*scale)&&t<d){d=t;target=a.id}
    }
    if(target>=0)return {target,site}
    for(const a of [merchant,npc]){
      const mark=this.project(a,this.width>34?.8:2.2)
      if(Math.hypot(mark.x-x,mark.y-y)<11*ui)return {target:a.id,site}
    }
    if(this.width<=34)for(const plot of w.village.plots){
      const p=this.project(plot,plot.kind==='field'||!plot.stage?.25:1)
      if(Math.hypot(x-p.x,y-p.y)<scale*1.3)return {target,site:0}
    }
    for(const m of this.labels){
      const t=Math.hypot(x-m.x,y-m.y)
      if(t<16*ui&&t<d){d=t;site=m.id}
    }
    if(site<0){
      for(const s of this.land.sites){
        const p=this.project(s.id<3?{x:s.x,z:s.z-2}:s,s.id<3?1.45:.5)
        const t=Math.hypot(p.x-x,p.y-y)
        if(t<Math.max(11,this.W/this.width*(s.id<3?1.9:1.05))&&t<d){site=s.id;d=t}
      }
    }
    if(site>=0)return {target,site}
  }
  render({w,known}:Loaded,delta:number,low:boolean){
    const W=innerWidth,H=innerHeight
    const px=low?Math.min(1,940/W):Math.min(1.75,Math.max(1,1500/W),Math.max(1.25,devicePixelRatio))
    if(this.W!==W||this.H!==H||this.pixels!==px){
      this.W=W;this.H=H;this.pixels=px
      this.renderer.setPixelRatio(px)
      this.renderer.setSize(W,H,false)
      this.ink.canvas.width=W*2
      this.ink.canvas.height=H*2
      this.ink.setTransform(2,0,0,2,0,0)
    }
    const scale=1-Math.exp(-delta*9)
    const overview=this.mode==='atlas'
    const spanX=WORLD.maxX-WORLD.minX+8,spanZ=WORLD.maxZ-WORLD.minZ+8
    const frame=Math.max(spanX,spanZ*W/Math.max(180,H-154))*1.02
    this.width+=((overview?frame:this.zoom*this.aspectFactor)-this.width)*scale
    const watched=this.mode!=='watch'?null:this.watchId===w.society.merchant.id?w.society.merchant:
      this.watchId===w.village.npc.id?w.village.npc:w.actors[this.watchId-1]
    if(watched&&'hp' in watched&&!watched.hp&&w.time-watched.since>1.5)this.mode='free'
    const target=this.mode==='follow'?w.hero:watched
    if(target)this.dest.set(target.x,height(this.land,target.x,target.z)+.44,target.z)
    if(this.mode==='home'&&this.framedPlots!==w.village.plots.length)this.frameVillage(w)
    if(overview)this.dest.set(0,0,0)
    this.center.lerp(this.dest,scale)
    this.lowMode=low
    // 镜头震动只在显示层叠加偏移，随时间衰减，不写回任何模拟坐标。
    if(this.jolt>.002){
      this.center.x+=Math.sin(w.time*83)*this.jolt*.2
      this.center.z+=Math.cos(w.time*97)*this.jolt*.2
      this.jolt*=Math.exp(-delta*6.5)
    }else this.jolt=0
    const ww=this.width/2,hh=ww*H/W,cam=this.cam
    Object.assign(cam,{left:-ww,right:ww,top:hh,bottom:-hh})
    cam.position.copy(this.center).add(offset)
    cam.lookAt(this.center)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.showHero=Math.max(0,this.showHero-delta)
    const day=Math.sin(w.time*Math.PI/75+.27),d=clamp(day*1.38+.57,0,1)
    this.hemi.color.copy(moon).lerp(sky,d)
    this.hemi.intensity=1.14+d*.48
    this.sun.color.copy(nightBlue).lerp(dayGold,d)
    this.sun.intensity=.92+d*1.33
    // 晨昏：太阳接近地平线时染暖并略微压低；夜里保持偏冷的月光。
    const warm=Math.exp(-day*day/.05)
    this.sun.color.lerp(duskSun,warm*.55)
    this.hemi.color.lerp(duskSky,warm*.35)
    this.sun.intensity*=1-.18*warm
    const storm=this.mood.storm.value,flash=this.mood.flash.value
    this.hemi.intensity*=1-.36*storm
    this.sun.intensity*=1-.3*storm
    this.sun.color.lerp(stormTint,storm*.5)
    this.hemi.intensity+=flash*1.15
    this.sun.intensity+=flash*.7
    this.sun.position.set(-9+day*2,14,7).add(this.center)
    this.sun.target.position.copy(this.center)
    const radius=Math.max(12,Math.ceil(Math.hypot(ww,hh)*1.27))
    const c=this.sun.shadow.camera
    Object.assign(c,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:72})
    c.updateProjectionMatrix()
    this.renderer.shadowMap.enabled=!low
    this.scenery.update(w,low)
    this.cast.update(w,low,this.mode==='watch'?this.watchId:-1)
    // 页面背景随昼夜变暗，只影响世界之外的留白，不盖住场景。
    const night=Math.round((1-d)*10)/10
    if(night!==this.night){this.night=night;document.body.style.setProperty('--night',String(night*.74))}
    this.renderer.render(this.scene,cam)
    if(document.body.classList.contains('cinema'))return
    this.annotate(w,known,overview||this.width>34)
  }
  private annotate(w:World,known:number[],wide:boolean){
    const g=this.ink
    g.clearRect(0,0,this.W,this.H)
    this.labels=[]
    // 标注随窗口宽度等比放大，大窗口下仍清晰可点。
    const ui=clamp(this.W/520,1,1.8)
    const dot=(x:number,y:number,r:number,fill:string,stroke='')=>{
      g.beginPath();g.arc(x,y,r,0,2*Math.PI)
      g.fillStyle=fill;g.fill()
      if(stroke){g.lineWidth=1.5;g.strokeStyle=stroke;g.stroke()}
    }
    const hero=this.project(w.hero)
    if(wide){
      g.fillStyle='rgba(11,32,47,.39)'
      g.beginPath()
      for(let i=0;i<known.length;i++){
        if(known[i])continue
        const x=WORLD.minX+(i%KNOWN_W)*2,z=WORLD.minZ+Math.floor(i/KNOWN_W)*2
        for(const [dx,dz] of [[0,0],[2,0],[2,2],[0,2]]){
          const p=this.project({x:x+dx,z:z+dz},.3)
          if(dx===0&&dz===0)g.moveTo(p.x,p.y)
          else g.lineTo(p.x,p.y)
        }
        g.closePath()
      }
      g.fill()
    }
    if(w.goal&&wide){
      g.strokeStyle='#fff3ad';g.lineWidth=2
      g.setLineDash([3,5]);g.beginPath();g.moveTo(hero.x,hero.y)
      for(const v of w.hero.route){const p=this.project(v);g.lineTo(p.x,p.y)}
      g.stroke();g.setLineDash([])
      const p=this.project(w.goal)
      dot(p.x,p.y,8,'#ffbe3750','#ffefa1')
    }
    if(wide){
      g.textAlign='center';g.textBaseline='middle';g.font='600 '+10*ui+'px "Microsoft YaHei",sans-serif'
      for(const r of this.land.regions){
        if(r.kind==='valley')continue
        const cell=knownCell(r.x,r.z)
        if(cell<0||!known[cell])continue
        const p=this.project(r,2.1),label=r.name
        const wlabel=Math.ceil(g.measureText(label).width)+10*ui
        g.fillStyle='rgba(8,24,31,.64)';g.fillRect(p.x-wlabel/2,p.y-8*ui,wlabel,16*ui)
        g.fillStyle='#eaf4de';g.fillText(label,p.x,p.y+.5)
      }
    }
    g.textAlign='center';g.textBaseline='middle'
    g.font='bold '+11*ui+'px "Microsoft YaHei",sans-serif'
    for(const s of this.land.sites){
      const o=w.sites[s.id],highlight=s.id===w.site
      if(!wide && (!highlight||s.id===0||w.hero.action==='gather'||w.hero.target>=0))continue
      const p=this.project(s,s.id<3?2.7:1.4)
      if(Math.hypot(p.x-hero.x,p.y-hero.y)<21&&!wide)continue
      this.labels.push({...p,id:s.id})
      if(!o.seen){
        // 未发现的地标只留一个暗点，避免满图问号盖住地图。
        dot(p.x,p.y,3.6*ui,'#16323ab0','#9fb4b0')
        continue
      }
      const tint=highlight?'#ffe38e':s.id===1?'#ffb19e':'#aff3cb'
      dot(p.x,p.y,10*ui,o.readyAt>w.time?'#52636aaf':'#142d34eb',tint)
      g.fillStyle=tint
      g.fillText({wood:'木',herb:'草',ore:'矿',home:'家',camp:'营',ruin:'遗'}[s.kind],p.x,p.y+.5)
    }
    if(!wide)for(const a of w.actors){
      if(!a.hp||a.hp===a.maxHp)continue
      const p=this.project(a,a.kind==='wolf'?1.45:1.9)
      g.fillStyle='#242426dd';g.fillRect(p.x-12*ui,p.y-2*ui,24*ui,5*ui)
      g.fillStyle='#ff8b67';g.fillRect(p.x-11*ui,p.y-ui,22*ui*a.hp/a.maxHp,3*ui)
    }
    const merchant=this.project(w.society.merchant,wide?.8:2.2)
    if(Math.hypot(merchant.x-hero.x,merchant.y-hero.y)>17){
      const alarm=w.society.phase==='ambush'
      dot(merchant.x,merchant.y,10*ui,alarm?'#872d2b':'#293548',alarm?'#ff9772':'#b7eaff')
      g.fillStyle=alarm?'#fff1c2':'#b7eaff'
      g.fillText(alarm?'!':'商',merchant.x,merchant.y+.5)
    }
    const farmer=this.project(w.village.npc,wide?.8:2.2)
    if(Math.hypot(farmer.x-hero.x,farmer.y-hero.y)>17&&Math.hypot(farmer.x-merchant.x,farmer.y-merchant.y)>20){
      dot(farmer.x,farmer.y,10*ui,'#193835','#c4edb5')
      g.fillStyle='#d8f8bf'
      g.fillText('禾',farmer.x,farmer.y+.5)
    }
    const p=this.project(w.hero,2.12)
    if(wide)dot(hero.x,hero.y,5.3*ui,'#fff3a5','#1c3036')
    else if(w.village.motion==='sleep'){
      const roof=this.project({x:w.hero.x,z:w.hero.z-1.8},3.75)
      dot(roof.x,roof.y,12,'#182c44e6','#f9d687')
      g.fillStyle='#ffedb3'
      g.fillText('Zᶻ',roof.x,roof.y+Math.sin(w.time*3)*1.6)
    }else{
      const y=p.y+Math.sin(w.time*3)*1.8
      g.beginPath();g.moveTo(p.x-5,y-6);g.lineTo(p.x,y+1);g.lineTo(p.x+5,y-6);g.lineTo(p.x,y-4)
      g.closePath();g.strokeStyle='#54432b';g.lineWidth=2;g.stroke();g.fillStyle='#ffeb88';g.fill()
    }
    if(this.aiming)this.drawAim(w,this.aiming)
    if(this.showHero)dot(hero.x,hero.y,12+26*(1-this.showHero),'#fff1a011','#fff1a0')
  }
}
