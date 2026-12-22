import * as T from 'three'
import { bloomMap, halo } from '../engine/scene/atmosphere'
import { Masonry, type XYZ } from '../engine/scene/masonry'
import type { World } from './adventure'
import { blessed, blessingDuration, impactRadius, powers, strikes } from './divine'
import { height, type Land, type Point } from './map'

const {sin,cos,PI}=Math
const turn=2*PI
const sat=(v:number)=>Math.max(0,Math.min(v,1))
const [white,gold,amber,red,flame,coal,ash,ice,blue,leaf,mint,rose]=[
  0xfffee1,0xffdf67,0xff9e22,0xd93618,0xff6311,0x47212a,0x685259,0xd4ffff,0x5661f8,0x3c964d,0x64ffb6,0xff9b8a
].map(hex=>new T.Color(hex))

// 同一批顶点画贴地纹、光带和碎片。缓冲随场景回收，空闲时不上传。
function brush(root:T.Group,land:Land){
  const geo=new T.BufferGeometry()
  const buffer=(n:number)=>new T.BufferAttribute(new Float32Array(8192*n),n).setUsage(T.DynamicDrawUsage)
  const pos=buffer(3),rgb=buffer(4)
  const idx=new T.BufferAttribute(new Uint16Array(8192*4),1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos).setAttribute('color',rgb).setIndex(idx)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false
  }))
  mesh.material.forceSinglePass=true
  mesh.frustumCulled=false
  mesh.renderOrder=4
  root.add(mesh)
  let n=0,k=0
  function vertex(x:number,y:number,z:number,c:T.Color,a:number){
    pos.setXYZ(n,x,y,z)
    rgb.setXYZW(n++,c.r,c.g,c.b,a)
  }
  function triangle(a:number,b:number,c:number){
    idx.setX(k++,a);idx.setX(k++,b);idx.setX(k++,c)
  }
  function strip(){
    triangle(n-4,n-3,n-2)
    triangle(n-2,n-3,n-1)
  }
  function chip(x:number,y:number,z:number,r:number,h:number,c:T.Color,a:number,tip=c){
    const base=n
    vertex(x,y+h,z,tip,a);vertex(x,y-h,z,c,a)
    vertex(x-r,y,z,c,a);vertex(x,y,z-r,c,a)
    vertex(x+r,y,z,tip,a);vertex(x,y,z+r,c,a)
    for(let i=0;i<4;i++){
      const b=base+2+i,d=base+2+(i+1)%4
      triangle(base,b,d);triangle(base+1,d,b)
    }
  }
  function ribbon(x:number,y:number,z:number,dx:number,dy:number,dz:number,
    width:number,end:number,c:T.Color,a:number,tip=c,fade=a){
    // 光带宽边垂直于镜头和轨迹，沿真实世界坐标绘制长尾与电弧。
    const u=dy-dz*1.18,v=dz*.36-dx,w=dx*1.18-dy*.36
    const scale=1/(Math.hypot(u,v,w)||1),r=width*scale,t=end*scale
    vertex(x-u*r,y-v*r,z-w*r,c,a);vertex(x+u*r,y+v*r,z+w*r,c,a)
    vertex(x+dx-u*t,y+dy-v*t,z+dz-w*t,tip,fade);vertex(x+dx+u*t,y+dy+v*t,z+dz+w*t,tip,fade)
    strip()
  }
  function floor(x:number,z:number){return Math.max(0,height(land,x,z))+.082}
  function ring(x:number,z:number,r:number,width:number,c:T.Color,alpha:number,steps=36){
    for(let j=0;j<=steps;j++){
      const a=turn*j/steps
      for(let i=0;i<2;i++){
        const u=x+cos(a)*(r-i*width),v=z+sin(a)*(r-i*width)
        vertex(u,floor(u,v),v,c,alpha)
      }
      if(j)strip()
    }
  }
  function finish(){
    mesh.visible=!!n
    if(!n)return
    geo.setDrawRange(0,k)
    for(const attr of [pos,rgb,idx]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,attr===idx?k:n*attr.itemSize)
      attr.needsUpdate=true
    }
    n=k=0
  }
  return {chip,ribbon,floor,ring,finish}
}
const hue=(h:number)=>new T.Color(h)
const stoneC=hue(0x8f918b),rockDarkC=hue(0x62666d),dustC=hue(0x9a8f80),dustTip=hue(0xd8cfc2)
const wetC=hue(0x24424a),soot=hue(0x2a1c20),crack=hue(0x2a2024)
type Brush=ReturnType<typeof brush>
type Origin=Point&{start:number}

function meteor(root:T.Group,b:Brush,i:number){
  // 破裂玄武岩外壳，底下透出熔芯。翻滚与下坠均从落点时间反算。
  const stone=new Masonry(i+63),shape=new T.IcosahedronGeometry(.57)
  const vertices=shape.getAttribute('position')
  for(let j=0;j<vertices.count;j+=3){
    const [a,c,d]=[j,j+1,j+2].map(n=>new T.Vector3().fromBufferAttribute(vertices,n))
    const mid=a.clone().add(c).add(d).multiplyScalar(1/3)
    const scale=1.09+.08*stone.random()
    const rock=(p:T.Vector3):XYZ=>p.lerp(mid,.16).multiplyScalar(scale).toArray()
    stone.tri(a.toArray(),c.toArray(),d.toArray(),j%2?0xff7924:0xffe253)
    stone.tri(rock(a),rock(c),rock(d),mid.y>.22?0x973323:stone.vary(0x4c2429,.4))
  }
  shape.dispose()
  const head=stone.mesh(true),light=halo(0xff7622,3,.8)
  root.add(head,light)
  return (p:Point|undefined,t:number,low:boolean)=>{
    head.visible=light.visible=false
    if(!p||t< -1.05||t>=1.45)return
    const {x,z}=p,y=b.floor(x,z)
    light.visible=true
    if(t<0){
      const k=sat(1+t)
      b.ring(x,z,impactRadius,.06,red,.23+.55*k)
      b.ring(x,z,.25-.98*t,.07,white,k)
      b.chip(x,y+.12,z,.13,.17,amber,k,white)
      const dx=5.6+i*.13,dz=2.8-sin(i)*.42
      const u=x+dx*t,v=y+.24-(11+4*t)*t,w=z+dz*t
      const dy=11+8*t
      head.visible=true
      head.position.set(u,v,w)
      head.rotation.set(t*6,i+t*11,t*4)
      light.position.copy(head.position)
      light.scale.setScalar(3);light.material.opacity=.72
      b.ribbon(u,v,w,-dx*.58,dy*.58,-dz*.58,.7,.012,flame,1,red,.06)
      b.ribbon(u,v,w,-dx*.41,dy*.41,-dz*.41,.39,.012,white,1,amber,.15)
      for(let j=0;j<(low?4:11);j++){
        const s=(j*.618+t*2+3)%1,l=s*.45,r=.58+s*.36,a=3.78*j+i
        b.ribbon(u-l*dx+r*cos(a),v+l*dy,w-l*dz+r*sin(a),-dx*.14,dy*.14,-dz*.14,
          .133*(1-s),0,j%2?white:amber,1-s,flame,0)
      }
    }else{
      const flash=sat(1-t/.48)
      light.position.set(x,y+.26,z)
      light.scale.setScalar(2+flash*4);light.material.opacity=.12+flash*.87
      b.ring(x,z,.79,.77,coal,.64*sat(1.45-t))
      b.ring(x,z,.68,.07,flame,.9*sat(1.3-t))
      if(flash){
        const r=impactRadius*(1-flash*flash)
        b.ring(x,z,r+.06,.08+flash*.24,amber,flash)
        b.ring(x,z,r+.08,.074,white,flash)
        b.chip(x,y+.34,z,1.18*flash,1.48*flash,flame,flash,white)
      }
      for(let j=0;j<(low?7:18);j++){
        const a=j*2.4+i,u=t/(.55+.42*(j%4)/3)
        if(u>=1)continue
        const r=.28+u*(.84+.92*sin(j)**2),px=x+r*cos(a),pz=z+r*sin(a)
        const py=y+(b.floor(px,pz)-y)*u+u*(1-u)*(4+2*sin(a*3))
        const s=(.048+.105*(j%3)/2)*(1-u*.64)
        b.chip(px,py,pz,s,s*1.6,j%2?coal:amber,sat(3-3*u),j%2?flame:white)
      }
    }
  }
}

function fires(b:Brush,p:Origin,t:number,low:boolean){
  const {x,z}=p,y=b.floor(x,z),a=sat(t*4)*sat(16-t)
  for(let i=0;i<(low?3:6);i++){
    const d=i*2.4+x,r=i*.089,h=(1.07+.34*sin(d*2+t*9))*(1-r)*a
    const u=x+r*cos(d),v=z+r*sin(d)
    b.ribbon(u,y,v,.22*sin(d+t*6),h,.02,.23*a,0,flame,1,red,.85)
    b.chip(u,y+h*.21,v,h*.13,h*.28,amber,.84,white)
    if(low)continue
    const f=(t*.65+i*.38)%1
    b.chip(u+f*.38,y+.35+f*1.45,v,.06*(1-f),.08,amber,(1-f)*a,white)
    if(i<3)b.chip(u+f*.56,y+.65+f*1.95,v,.23+f*.21,.24+f*.23,ash,.27*a*(1-f))
  }
}

function lightning(b:Brush,p:Origin,t:number,low:boolean){
  const {x,z}=p,y=b.floor(x,z),f=t-.28
  b.ring(x,z,powers.bolt.radius,.068,ice,sat(1-t))
  const flash=f<0?0:sat(1-f*1.6)*(.78+.22*cos(f*41))
  if(!flash){
    if(f<0)b.ring(x,z,-4*f,.07,blue,.94)
    return
  }
  const frame=Math.floor(18*f)
  let u=x,v=z
  for(let j=0;j<13;j++){
    const k=j+frame*3,h=y+j*.88,l=x-.25*j+.68*sin(k*58),m=z+.57*cos(k*49)
    b.ribbon(u,h,v,l-u,.88,m-v,.26,.22,blue,flash*.88)
    b.ribbon(u,h,v,l-u,.88,m-v,.112,.084,ice,sat(flash*1.7))
    b.chip(u,h,v,.145,.145,ice,sat(flash*1.7))
    if(j%3===1&&!low){
      const sign=j%2?1:-1
      b.ribbon(u,h,v,sign*.97,-.56,.27,.064,.037,ice,flash)
      b.ribbon(u+sign*.97,h-.56,v+.27,sign*.5,-1.05,.26,.037,0,blue,flash)
    }
    u=l;v=m
  }
  for(let j=0;j<11;j++){
    const a=j*2.4,r=1.15+sin(a*4)*.46
    b.ribbon(x,y,z,cos(a)*r,.28+cos(j)**2,sin(a)*r,.15*flash,0,white,flash,blue,.46)
  }
}

function shower(b:Brush,p:Origin,t:number,low:boolean){
  const {x,z}=p,fade=sat(t*3)*sat(12-t)
  b.ring(x,z,powers.shower.radius,.052,ice,.57*fade)
  for(let i=0;i<(low?45:119);i++){
    const f=(t*1.41+i*.632)%1,r=powers.shower.radius*Math.sqrt((i*.317)%1),a=i*2.4
    const u=x+r*cos(a),v=z+r*sin(a),y=b.floor(u,v)
    if(f<.84)b.ribbon(u-(.84-f),y+(.84-f)*8,v,-.07,.59,0,.026,.014,ice,.84*fade,blue,.22)
    else if(!low)b.ring(u,v,(f-.84)*1.38,.023,ice,(1-f)*3.8*fade,10)
    if(i%4||y<.15)continue
    const h=sat((t-.26*r)*2)*fade*(.31+.09*cos(i))
    if(h>0){
      b.ribbon(u,y,v,.05,h,0,.035,.024,leaf,1)
      for(const s of [-1,1])b.ribbon(u,y+.22*h,v,s*.61*h,.49*h,.08,.25*h,0,leaf,1,mint,1)
      b.chip(u+.05,y+h,v,.23*h,.27*h,i%3?rose:gold,1,white)
    }
  }
  // 雨后地面湿润：深色水痕在 30 秒内逐渐变干。
  const wet=sat(t*.6)*sat((30-t)/8)
  if(wet>0)b.ring(x,z,powers.shower.radius*.96,powers.shower.radius*.96,wetC,wet*.2,28)
}

function ceremony(b:Brush,p:Point,t:number,heal:boolean,low:boolean,flare=0){
  const {x,z}=p,y=b.floor(x,z),age=t/(heal?1.8:1.6)
  const end=sat((blessingDuration-t)/3)
  const fade=heal?sat((1-age)*4):end+(1-end)*(.56+.44*cos(t*10))
  const power=sat(1-age),color=heal?mint:gold
  const r=heal?.83+age*(powers.heal.radius-.83):1.07+power*.48
  b.ring(x,z,r+.04,.12,heal?leaf:amber,.5*fade)
  b.ring(x,z,r,.043,white,.93*fade)
  if(!heal){
    // 庇护的内层护幕；真正挡下伤害时整圈亮起并向外迸出光弧。
    b.ring(x,z,r*.74,.03,white,.5*fade,24)
    if(flare>0){
      b.ring(x,z,r+.1,.3,white,flare*.8,28)
      for(let j=0;j<8;j++){const a=j*PI/4; b.ribbon(x+Math.cos(a)*r,y+.6,z+Math.sin(a)*r,Math.cos(a)*.9,.2,Math.sin(a)*.9,.09,.02,ice,flare*.9)}
    }
  }
  for(let j=0;j<8;j++){
    const a=j*PI/4+t*1.17
    const s=(j%2?.075:.125)*fade
    b.chip(x+r*cos(a),y+.06,z+r*sin(a),s,1.37*s,color,fade,white)
  }
  if(power){
    b.ring(x,z,2.4-1.8*power,.09,color,power)
    for(let j=0;j<(low?6:14);j++){
      const a=j*2.4+.9*t,h=(j%4===0?7:3+2*sin(j))*power
      b.ribbon(x+cos(a),y,z+sin(a),0,h,0,.15,.046,color,power*.65,white,.04)
    }
  }
  if(!heal){
    // 星灯悬于肩侧，避开头顶跟随标记和手上的武器。
    const u=x-.83,v=z+.3,h=y+2.45+.14*sin(t*3.8)+1.27*power**3
    const r=(.28+.22*power)*fade
    for(const sign of [-1,1]){
      b.ribbon(u,h,v,sign*r,0,-sign*r*.36,.32*r,0,amber,1,white,.84)
      b.ribbon(u,h,v,0,sign*r*2.25,0,.38*r,0,gold,1,white,.85)
    }
    b.chip(u,h,v,.31*r,.52*r,white,1)
  }
  for(let j=0;j<(low?6:14);j++){
    const a=j*2.4-t*.73,f=(j*.387+t*(heal?.63:.38))%1,radius=heal?1.58:1.05
    const u=x+radius*cos(a),v=z+radius*sin(a),h=y+.05+f*(1.5+power),s=sin(PI*f)*fade
    if(heal&&(j%2===0||low)){
      b.ribbon(u,h-.35*s,v,0,.7*s,0,.075*s,.075*s,mint,1)
      b.ribbon(u-.232*s,h,v+.083*s,.464*s,0,-.166*s,.078*s,.078*s,white,1)
    }else b.chip(u,h,v,.067*s,.115*s,color,s,white)
  }
}

export function divineFx(root:T.Group,land:Land,mood:{storm:{value:number},flash:{value:number}},shake:(amount:number)=>void,calm:()=>boolean){
  const b=brush(root,land)
  const stones=Array.from({length:7},(_,i)=>meteor(root,b,i))
  const light=halo(0xffce51,4,.5),glint=halo(0x85eeff,4,.8)
  root.add(light,glint)
  const clouds=Array.from({length:7},()=>{
    const puff=new T.Sprite(new T.SpriteMaterial({map:bloomMap,color:0xf2f6fa,transparent:true,depthWrite:false,opacity:0}))
    puff.visible=false
    root.add(puff)
    return puff
  })
  let last:World['divine']['rain']=null,points:ReturnType<typeof strikes>=[]
  // 环境与镜头反馈：流星雨压暗天光，命中与落雷瞬间提亮，落地与改地时震动。
  let storm=0,boltAge=-1,lastHit=-1,shieldAt=-99,strokeAt=-99
  let lastStroke:Land['strokes'][number]|undefined=land.strokes[land.strokes.length-1]
  const prevT:number[]=Array(7).fill(0)
  return (w:World,low:boolean)=>{
    const {rain,blessedAt,heal,bolt,shower:cloud,fires:burning}=w.divine
    const soft=calm()
    let flash=0,target=0
    // 亮叶、伴生小晶簇的数量显示剩余的丰产轮次。每轮恢复后重新显现。
    for(const key in w.divine.bounties){
      const id=Number(key),p=land.sites[id],tree=p.kind==='wood'
      if(w.sites[id].readyAt>w.time)continue
      for(let j=0;j<w.divine.bounties[id];j++){
        const a=j*1.65+.48,x=p.x+1.12*cos(a),z=p.z+1.12*sin(a)
        const y=b.floor(x,z)-.06,h=tree?.8:.57
        if(tree){
          b.ribbon(x,y,z,.06,h,0,.068,.04,coal,1,leaf)
          for(const s of [-1,1])b.ribbon(x,y+.32,z,.34*s,.3,0,.2,.03,leaf,1,mint)
        }
        b.chip(x,y+h*.77,z,.19,.43,tree?leaf:blue,.95,tree?mint:ice)
        b.chip(x,y+h*1.4+.1*sin(w.time*3+j),z,.055,.094,white,.9)
      }
    }
    if(rain!==last){last=rain;points=rain?strikes(rain):[]}
    if(cloud){target=.32;shower(b,cloud,w.time-cloud.start,low)}
    // 局部云团：柔边云絮悬在雨区上方，随风缓慢漂移；云量与透明度受限，不长期遮挡地面。
    const cover=cloud?sat((w.time-cloud.start)*1.5)*sat((13.5-(w.time-cloud.start))*.8)*(soft?.3:.52):0
    for(let i=0;i<clouds.length;i++){
      const s=clouds[i],on=cover>0&&(!low||i<4)
      s.visible=on
      if(!on)continue
      const a=i*2.4+.3,r=powers.shower.radius*(.25+.6*((i*.37)%1)),t=w.time-cloud!.start
      s.position.set(cloud!.x+Math.cos(a)*r+t*.12,b.floor(cloud!.x,cloud!.z)+6.2+Math.sin(i*1.7)*.35,cloud!.z+Math.sin(a)*r*.8)
      s.scale.setScalar(3.4+1.1*Math.sin(i*2.3))
      s.material.opacity=cover*(.75+.25*Math.sin(w.time*.7+i))
    }
    if(rain)target=.62
    for(const p of burning)fires(b,p,w.time-p.start,low)
    for(let i=0;i<stones.length;i++){
      const t=points[i]?w.time-points[i].at:0
      if(points[i]&&prevT[i]<0&&t>=0&&t<.6){shake(.55);flash=1}
      prevT[i]=points[i]?t:0
      stones[i](points[i],t,low)
    }
    // 流星雨与落雷的地表残留：焦痕随时间淡去，余烬在最初半分钟闪烁。
    const mark=w.divine.events[0]
    if(mark&&mark.kind==='rain'&&w.time-mark.time<150){
      const age=w.time-mark.time,fade=sat((150-age)/60)
      for(const p of strikes({x:mark.x,z:mark.z,start:mark.time})){
        b.ring(p.x,p.z,.62,.62,coal,.46*fade,14)
        b.ring(p.x,p.z,.3,.3,soot,.4*fade,10)
        if(age<30&&!low)for(let j=0;j<3;j++){
          const f=(age*.4+j*.33)%1
          b.chip(p.x+Math.sin(j*2.4+age)*.3,b.floor(p.x,p.z)+.1+f*.7,p.z+Math.cos(j*2.4)*.3,.05*(1-f),.06,amber,(1-f)*fade*.8,white)
        }
      }
    }
    if(mark&&mark.kind==='bolt'&&w.time-mark.time<30){
      const age=w.time-mark.time,fade=sat((30-age)/15)
      b.ring(mark.x,mark.z,.6,.6,coal,.5*fade,14)
      if(age<6)for(let j=0;j<5;j++){const a=j*2.4; b.ribbon(mark.x,b.floor(mark.x,mark.z)+.05,mark.z,Math.cos(a)*.5,.25,Math.sin(a)*.5,.05,.01,ice,(1-age/6)*.6)}
    }
    // 连续地形：开裂、扬尘、碎石与落石，只在新笔迹落下后的两秒多内播放。
    const stroke=land.strokes[land.strokes.length-1]
    if(stroke!==lastStroke){
      lastStroke=stroke
      if(stroke){strokeAt=w.time;shake(.3)}
    }
    const sa=w.time-strokeAt
    if(stroke&&sa>=0&&sa<2.4){
      const u=sa/2.4
      for(let i=0;i<stroke.points.length;i++){
        const p=stroke.points[i],y=b.floor(p.x,p.z)
        for(let j=0;j<(low?1:2);j++){
          const f=sat(u*1.6-j*.25)
          if(f<1)b.chip(p.x+Math.sin(i*1.7+j)*.5,y+.2+f*1.3,p.z+Math.cos(i*2.3+j)*.5,.5+f*.8,.36+f*.44,dustC,.5*(1-f),dustTip)
        }
        if(i%2===0)for(let j=0;j<(low?2:3);j++){
          const a=i*1.3+j*2.1,v=sa/(.7+.3*((j+i)%3)/2)
          if(v>=1)continue
          const r=stroke.radius*(.3+.5*Math.sin(a*3)**2)
          b.chip(p.x+Math.cos(a)*r,y+.15+v*(1-v)*3.2,p.z+Math.sin(a)*r,.1+.05*j,.14,stroke.kind==='canyon'?rockDarkC:stoneC,sat(2.5-2.5*v),dustTip)
        }
        if(u<.5&&(stroke.kind==='ridge'||stroke.kind==='canyon')){
          const a=i*2.4,k=1-u*2
          b.ribbon(p.x-Math.cos(a)*stroke.radius*.7,y+.03,p.z-Math.sin(a)*stroke.radius*.7,Math.cos(a)*stroke.radius*1.4,0,Math.sin(a)*stroke.radius*1.4,.13*k,.02,crack,.8*k)
        }
      }
    }
    glint.visible=!!bolt
    if(!bolt)boltAge=-1
    if(bolt){
      const t=w.time-bolt.start
      if(boltAge<.28&&t>=.28){shake(.4);flash=Math.max(flash,.9)}
      boltAge=t
      lightning(b,bolt,t,low)
      glint.position.set(bolt.x,b.floor(bolt.x,bolt.z)+.27,bolt.z)
      glint.material.opacity=sat(1.25-t)*(t<.28?.27:.92)
    }
    if(heal)ceremony(b,heal,w.time-heal.start,true,low)
    const hit=w.hero.hitAt
    if(hit!==lastHit){lastHit=hit;if(blessed(w)&&w.hero.hp)shieldAt=w.time}
    const age=w.time-blessedAt
    light.visible=blessedAt>=0&&age>=0&&age<blessingDuration&&!!w.hero.hp
    if(light.visible){
      ceremony(b,w.hero,age,false,low,sat(1-(w.time-shieldAt)/.35))
      light.position.set(w.hero.x,b.floor(w.hero.x,w.hero.z)+.3,w.hero.z)
      light.material.opacity=.19+.45*sat(1-age/1.6)
    }
    storm+=(target-storm)*.16
    mood.storm.value=storm
    mood.flash.value=soft?flash*.3:flash
    b.finish()
  }
}
