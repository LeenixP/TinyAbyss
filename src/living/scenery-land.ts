import * as T from 'three'
import { Masonry, randomStream, tint, type XYZ } from '../engine/scene/masonry'
import { earthAt,originalGround, ground, isWater, regionAt, river, roadDistance, VIEW, type Land, type Point } from './map'
import { beam } from './scenery-kit'

const tau = 2*Math.PI
const clamp = (v:number) => Math.max(0,Math.min(1,v))
/** 地面坡度（高度差 / 水平距离）。用于裸岩着色与植被避让陡坡。 */
export function slopeAt(land:Land,x:number,z:number){
  return Math.hypot(ground(land,x+.3,z)-ground(land,x-.3,z),ground(land,x,z+.3)-ground(land,x,z-.3))/.6
}

/** 仅在建图时分区。各地块共享原始顶点缓冲，只按三角形索引切分，
 * 包围盒由实际顶点确定，镜头近看时可跳过远处山林。 */
export function partition(root:T.Group, mesh:T.Mesh){
  const vertices=mesh.geometry.getAttribute('position')
  const tile=12,cols=Math.ceil((VIEW.maxX-VIEW.minX)/tile),rows=Math.ceil((VIEW.maxZ-VIEW.minZ)/tile)
  const cells=Array.from({length:cols*rows},()=>({indices:[] as number[],box:new T.Box3()}))
  const p=new T.Vector3()
  for(let i=0;i<vertices.count;i+=3){
    const x=Math.max(0,Math.min(cols-1,Math.floor((vertices.getX(i)-VIEW.minX)/tile)))
    const z=Math.max(0,Math.min(rows-1,Math.floor((vertices.getZ(i)-VIEW.minZ)/tile)))
    const {indices,box}=cells[x+z*cols]
    indices.push(i,i+1,i+2)
    for(let j=i;j<i+3;j++)box.expandByPoint(p.fromBufferAttribute(vertices,j))
  }
  for(const {indices,box} of cells)if(indices.length){
    const geo=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(mesh.geometry.attributes))geo.setAttribute(name,attribute)
    geo.setIndex(indices)
    geo.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const tileMesh=new T.Mesh(geo,mesh.material)
    tileMesh.receiveShadow=mesh.receiveShadow
    tileMesh.castShadow=mesh.castShadow
    root.add(tileMesh)
  }
}
/** 每个坡面采样一次高度与固有色。岸线、草甸和道路共用相邻顶点，
 * 让路径沿地面自然起伏，避免叠放平面造成的闪烁。 */
export function meadow(land: Land, m: Masonry) {
  const r=m.random, p:number[]=[], rgb:number[]=[]
  const humus = 0x905a41, basalt = 0x4d5963
  const halfX=Math.round((VIEW.maxX-VIEW.minX)/.8),halfZ=Math.round((VIEW.maxZ-VIEW.minZ)/.8)
  const shadows=new Map<number,Point[]>()
  const skey=(x:number,z:number)=>Math.floor(x/2)+Math.floor(z/2)*64
  for(const o of [...land.trees,...land.rocks,...land.sites]){
    const k=skey(o.x,o.z)
    if(!shadows.has(k))shadows.set(k,[])
    shadows.get(k)!.push(o)
  }
  // 位置哈希噪声只用于着色，不进入模拟；同一坐标永远得到同一颜色。
  const hash=(x:number,z:number)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s)}
  const vnoise=(x:number,z:number)=>{
    const xi=Math.floor(x),zi=Math.floor(z),fx=x-xi,fz=z-zi
    const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz)
    const a=hash(xi,zi),b=hash(xi+1,zi),c=hash(xi,zi+1),d=hash(xi+1,zi+1)
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
  }
  const fbm=(x:number,z:number)=>.55*vnoise(x,z)+.3*vnoise(x*2.1+7.3,z*2.1-3.1)+.15*vnoise(x*4.3-11.7,z*4.3+5.9)
  const C=(hex:number)=>new T.Color(hex)
  const meadowA=C(0x67af58),meadowB=C(0xb6cb67),coldC=C(0x51928b),southC=C(0x768f3e),highC=C(0x54784b)
  const dry=C(0xcbc66a),lush=C(0x4a9748),floor=C(0x3a6840),litter=C(0x7d6a43),mud=C(0x87764f)
  const alpine=C(0x71905b),rock=C(0x8f918b),rockDark=C(0x62666d),scree=C(0x9c968a),snow=C(0xf4f8fc)
  const sand=C(0xd9b877),wet=C(0xa58c5c),lakeSand=C(0xd8bd7f),roadC=C(0xe7bf7c)
  // 人类活动痕迹：家园、营地、聚落与桥头被踩实的地面。
  const worn:{x:number,z:number,r:number,a:number,col:T.Color}[]=[]
  for(const s of land.sites){
    if(s.kind==='home')worn.push({x:s.x,z:s.z-1,r:3.5,a:.78,col:C(0xb3925f)})
    else if(s.kind==='camp')worn.push({x:s.x,z:s.z-1.2,r:3.3,a:.7,col:C(0x97825e)})
    else if(s.kind==='ruin')worn.push({x:s.x,z:s.z-.6,r:2.7,a:.5,col:C(0x8f8a72)})
  }
  for(const g of land.regions){
    if(g.kind==='city')worn.push({x:g.x,z:g.z,r:g.radius*.8,a:.72,col:C(0xb9a97e)})
    else if(g.kind==='village')worn.push({x:g.x,z:g.z,r:g.radius*.72,a:.62,col:C(0xb3a276)})
    else if(g.kind==='camp')worn.push({x:g.x,z:g.z,r:g.radius*.95,a:.74,col:C(0x8e7a59)})
  }
  for(const b of [...land.bridges,...land.farBridges])for(const s of [-1,1])worn.push({x:b.x+s*2.7,z:b.z,r:1.7,a:.5,col:C(0xb3925f)})
  function sample(i:number,j:number){
    const x=i*.4+(Math.abs(i)===halfX?0:r()*.22-.11)
    const z=j*.4+(Math.abs(j)===halfZ?0:r()*.22-.11)
    const y=ground(land,x,z), bank=Math.abs(x-river(land,z)), region=regionAt(land,{x,z})
    const road=roadDistance(land,x,z)
    const w=.19*Math.sin(x*1.7+z*.26)+.15*Math.sin(z*1.94-x*.89)+.35*Math.sin(x*.67+z*.94)
    const c=meadowA.clone().lerp(meadowB,clamp(.47+w))
    const cold=clamp((-z*.54+x*.44-4+w*2)*.2)
    c.lerp(coldC,cold)
    c.lerp(southC,clamp((z-6)*.16+.36*w))
    const kind=region?.kind
    if(kind==='forest')c.lerp(C(0x347a50),.38)
    else if(kind==='mountain')c.lerp(C(0x7d8d92),clamp((y-1.05)*.28))
    else if(kind==='grass')c.lerp(C(0xb7c45e),.25)
    else if(kind==='wild')c.lerp(C(0x737b48),.32)
    else if(kind==='camp'||kind==='ruin')c.lerp(C(0x8a8061),.28)
    else if(kind==='city'||kind==='village')c.lerp(C(0xa9b478),.24)
    c.lerp(highC,clamp((y-1.15)*.62))
    // 干湿斑块与林下腐殖层，打破大色块。
    const n=fbm(x*.21+3.7,z*.21-1.9),n2=fbm(x*.83-9.1,z*.83+4.3)
    if(kind==='valley'||kind==='grass'||kind==='lake'){
      c.lerp(dry,clamp((n-.56)*1.9)*.5)
      c.lerp(lush,clamp((.42-n)*2.1)*.55)
    }else if(kind==='forest'){
      c.lerp(floor,clamp((.5-n)*1.6)*.5)
      c.lerp(litter,clamp((n2-.6)*2.4)*.42)
    }else if(kind==='wild'){
      c.lerp(dry,clamp((n-.45)*1.5)*.6)
      c.lerp(mud,clamp((n2-.62)*2.2)*.35)
    }else if(kind==='mountain')c.lerp(alpine,clamp((y-1.6)*.5)*.6)
    // 坡度裸岩与高处的岩屑、雪线。陡坡露出岩层，缓坡保留植被。
    const slope=slopeAt(land,x,z)
    const rocky=clamp((slope-.42)*1.5)
    if(rocky>0){
      c.lerp(n2>.5?rock:rockDark,rocky*(.72+.28*n))
      // 水平岩层：随高度起伏的浅色条带，避免山体成为一整块纯色。
      c.lerp(scree,rocky*(.5+.5*Math.sin(y*2.6+n*5))*.3)
    }
    const high=clamp((y-3.2)*.55)
    if(high>0)c.lerp(scree,high*(1-rocky*.5)*.8)
    const snowT=clamp((y-4.5-n2*.7+(slope<.9?.25:0))*.9)
    if(snowT>0)c.lerp(snow,snowT)
    c.lerp(sand,clamp((2.3-bank)*3.5))
    if(bank<1.95)c.lerp(wet,clamp((1.95-bank)*1.6)*.6)
    if(region&&kind==='lake'){
      const q=Math.hypot(x-region.x,z-region.z)/region.radius
      c.lerp(lakeSand,clamp((1.34-q)*2.5))
      c.lerp(wet,clamp(1-Math.abs(q-1.02)*9)*.5)
    }
    if(road<1.26)c.lerp(roadC,clamp((.97-road+.1*w)*2.95))
    for(const s of worn){
      const d=Math.hypot(x-s.x,z-s.z)
      if(d<s.r)c.lerp(s.col,clamp((1-d/s.r)*1.3)*s.a)
    }
    let shade = 1
    const ix=Math.floor(x/2),iz=Math.floor(z/2)
    for(let oz=iz-1;oz<=iz+1;oz++)for(let ox=ix-1;ox<=ix+1;ox++)
      for(const o of shadows.get(ox+oz*64)??[]){
        if(Math.abs(x-o.x)>1.52||Math.abs(z-o.z)>1.52)continue
        const d=(x-o.x-.21)**2+(z-o.z+.17)**2
        shade=Math.min(shade,.56+d*.29)
      }
    c.multiplyScalar(shade*(.95+r()*.12))
    return { xyz:[x,y,z] as XYZ,c }
  }
  type Sample = ReturnType<typeof sample>
  const tri=(a:Sample,b:Sample,c:Sample) => {
    for(const v of [a,b,c]){p.push(...v.xyz);rgb.push(v.c.r,v.c.g,v.c.b)}
  }
  function edge(a:XYZ,b:XYZ){
    const [x,y,z]=a,[u,h,v]=b
    if(isWater(land,(u+x)*.5,(v+z)*.5))return
    m.quad(a,b,[u,h-.31,v],[x,y-.31,z],m.vary(humus,.08),.88)
    m.quad([x,y-.31,z],[u,h-.31,v],[u,-2.1,v],[x,-2.1,z],m.vary(basalt,.12),.66)
    if(r()>.37 || Math.abs(x-river(land,z))<1.8)return
    const depth=y+1.44+r()*.51
    m.rock(x,y-depth*.53,z,.65+r()*.75,depth,1.04,m.vary(basalt,.28),[r()*.11,r(),r()*.13])
  }
  let prev:Sample[]=[]
  for(let j=-halfZ;j<=halfZ;j++){
    const row=Array.from({length:halfX*2+1},(_,i)=>sample(i-halfX,j))
    for(let i=0;i<row.length;i++){
      if(Math.abs(j)===halfZ&&i>0)edge(row[i-1].xyz,row[i].xyz)
      if(prev.length&&(i===0||i===row.length-1))edge(prev[i].xyz,row[i].xyz)
      if(!prev.length||!i)continue
      const a=prev[i-1],b=prev[i],c=row[i],d=row[i-1]
      if(r()<.5){tri(a,d,c);tri(a,c,b)}else{tri(a,d,b);tri(b,d,c)}
    }
    prev=row
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}))
  mesh.receiveShadow=true
  return mesh
}
function fir(m: Masonry, x:number, y:number, z:number, h:number) {
  const r=m.random,s=h*.34
  m.cylinder(x,y+h*.21,z,s*.2,s*.1,h*.55,6,0x704433)
  const palette=r()<.6 ? [0x1b5e4d,0x25845d,0x52a35d] : [0x215647,0x2c785b,0x42946a]
  for(let j=0;j<3;j++){
    const n=8, offset=r()*tau
    const canopy=(i:number,w:number,t:number):XYZ=>{
      const a=i*tau/n+offset
      return [x+w*s*Math.cos(a),y+h*t,z+w*s*Math.sin(a)]
    }
    const width=(.88-.155*j)*(.85+r()*.19)
    const base=.19+j*.19
    const skirt=Array.from({length:n},(_,i)=>canopy(i,width*(1-r()*.19),base+r()*.052))
    const inner=Array.from({length:n},(_,i)=>canopy(i,width*.47,base+.23))
    const top=canopy(0,.058,base+.46)
    const col=m.vary(palette[j],.11)
    for(let i=0;i<n;i++){
      const k=(i+1)%n
      m.quad(skirt[i],inner[i],inner[k],skirt[k],col,1.14,.69)
      m.tri(inner[i],top,inner[k],col,1.22)
    }
  }
}

function maple(m:Masonry, x:number, y:number, z:number, h:number, gold:boolean) {
  const r=m.random,s=h*.35
  m.cylinder(x,y+h*.25,z,s*.23,s*.13,h*.59,7,0x704330)
  const col=gold ? (r()>.42?0xf8a12b:0xd86326) : (r()>.35?0x82b833:0x54aa4d)
  const a=r()*tau
  for(let i=0;i<4;i++){
    const u=x+.54*s*Math.cos(a+i*tau*.25),v=z+.56*s*Math.sin(a+i*tau*.25),t=y+h*(.53+r()*.21)
    beam(m,[x,y+h*.27,z],[u,t,v],.22*s,0x774333,5)
    m.rock(u,t,v,1.41*s,1.23*s,1.37*s,m.vary(col,.22),[a,i*.38,a+i])
  }
  m.rock(x,y+h*.79,z,1.83*s,1.54*s,1.67*s,tint(col,1.32),[a,a,a])
}

function birch(m: Masonry, x:number, y:number, z:number, h:number) {
  const r=m.random,s=h*.3
  m.cylinder(x,y+h*.3,z,s*.17,s*.1,h*.66,6,0xe9e2d2)
  for(let i=0;i<4;i++)m.cylinder(x,y+h*(.2+i*.12),z,s*.175,s*.17,h*.028,6,0x4a4540)
  const col=r()<.5?0xa9c94a:0xc9d45a
  for(let i=0;i<3;i++){
    const a=i*tau/3+r()*.8,u=x+.5*s*Math.cos(a),v=z+.5*s*Math.sin(a),t=y+h*(.62+r()*.2)
    beam(m,[x,y+h*.5,z],[u,t,v],.12*s,0xd8d0bf,5)
    m.rock(u,t,v,1.18*s,1.02*s,1.14*s,m.vary(col,.2),[a,i*.7,a+i])
  }
  m.rock(x,y+h*.86,z,1.26*s,1.04*s,1.22*s,m.vary(col,.16),[r(),r(),r()])
}

export function woods(land:Land,m:Masonry){
  const r=m.random,spans:{p:Point,start:number}[]=[]
  // 保留原始采样顺序。建筑清理时只隐藏相应区段，读档不会改变其他树石的随机外形。
  for(const p of land.woodland){
    const {x,z}=p
    spans.push({p,start:m.vertexCount})
    const h=1.53+r()*1.94, y=ground(land,x,z),roll=r(),deep=regionAt(land,p)?.kind==='forest'
    if(deep?roll<.17:roll>.9)birch(m,x,y,z,h*.9)
    else if(r()<(deep?.56:z<0?.78:.47))fir(m,x,y,z,h)
    else maple(m,x,y,z,h*.83,r()<.46)
  }
  for(const p of land.boulders){
    const {x,z}=p
    spans.push({p,start:m.vertexCount})
    const y=ground(land,x,z)
    const h=.52+r()*.91
    const col=x>6?0x778590:0x88887a
    const type=r()
    if(type<.29){
      // 林缘低灌丛，半径与地图阻挡一致。
      for(let i=0;i<4;i++){
        const a=tau*i/4
        m.rock(x+.31*Math.cos(a),y+.19,z+.31*Math.sin(a),.84,.77,.8,m.vary(0x548445),[.4,r()*3,.35])
      }
      m.rock(x,y+.51,z,.99,.87,.94,m.vary(0x88ac45),[.2,r()*3,.12])
    } else if(x>11&&z<0&&type<.6){
      // 逐渐破碎的旧石柱引向拱门。
      m.block(x,y+.05,z,1.05,.46,1.05,m.vary(0x74878a),.064,.08,.65)
      for(let i=0;i<Math.round(h*2);i++)m.block(x,y+.47+i*.4,z,.76,.4,.76,m.vary(0x9daaa4),.055,r()*.2,.87)
      m.rock(x-.41,y+.2,z+.3,.56,.55,.49,0x698341)
    } else {
      const shade=type<.5?0x958170:col
      m.rock(x,y+h*.26,z,1.34,h*1.36,1.23,m.vary(shade),[r()*.56,r()*3,.19],type>.8)
      m.rock(x-.46,y+.16,z+.33,.79,h*.76,.73,m.vary(shade),[.4,r()*3,.12])
      if(h>1.18)m.rock(x+.18,y+h*.63,z-.24,.93,h*.48,.72,m.vary(0x65835a))
      if(type>.65)for(let i=0;i<3;i++){
        const u=x+.51+r()*.2,v=z+.22*i,s=.14+r()*.13
        m.cylinder(u,y+s*.5,v,.044,.04,s,4,0xffe6b0)
        m.rock(u,y+s,v,.22,.18,.22,0xf85b39)
      }
    }
  }
  return spans
}

export function bindWoods(land:Land,canopy:T.Mesh,spans:ReturnType<typeof woods>,flies:T.Points){
  const pos=canopy.geometry.attributes.position,phase=flies.geometry.attributes.phase
  const gone=new Set<Point>()
  const shifts=new Float64Array(spans.length)
  const lights=flies.geometry.attributes.position,phases=phase.array.slice()
  let terrain:Land['earth']|undefined
  let strokes:Land['strokes']|undefined
  let previous=spans.length
  return ()=>{
    // 树石只在清场时减少。各分块共享 position，直接折叠已清理的三角形。
    const count=land.trees.length+land.rocks.length
    if(count===previous&&terrain===land.earth&&strokes===land.strokes)return
    terrain=land.earth;strokes=land.strokes
    previous=count
    const live=new Set([...land.trees,...land.rocks])
    for(const [i,{p,start}] of spans.entries()){
      if(gone.has(p))continue
      if(live.has(p)){
        const e=earthAt(land,p.x,p.z)
        const submerged=e?.kind==='pond'&&Math.hypot(e.x-p.x,e.z-p.z)<e.radius*.82
        const shift=submerged?-9:ground(land,p.x,p.z)-originalGround(land,p.x,p.z)
        const dy=shift-shifts[i]
        if(!dy)continue
        shifts[i]=shift
        for(let j=start;j<(spans[i+1]?.start??pos.count);j++)pos.setY(j,pos.getY(j)+dy)
        if(i<land.woodland.length){
          lights.setY(i,originalGround(land,p.x,p.z)+.94+shift)
          phase.setX(i,submerged?-2:phases[i])
        }
        continue
      }
      gone.add(p)
      const end=spans[i+1]?.start??pos.count
      for(let j=start;j<end;j++)pos.setXYZ(j,p.x,0,p.z)
      if(i<land.woodland.length)phase.setX(i,-2)
    }
    pos.needsUpdate=lights.needsUpdate=phase.needsUpdate=true
  }
}

export function details(land:Land, m:Masonry) {
  const r=m.random
  for(let i=0;i<5600;i++){
    const x=r()*92-46,z=r()*60-30
    if(isWater(land,x,z))continue
    const region=regionAt(land,{x,z})
    if(region&&(region.kind==='city'||region.kind==='village')&&Math.hypot(x-region.x,z-region.z)<region.radius*.58)continue
    const road=roadDistance(land,x,z),bank=Math.abs(x-river(land,z))
    if(bank<1.57) continue
    const y=ground(land,x,z)
    if(slopeAt(land,x,z)>.5)continue
    if(road<.89||bank<2.16){
      const d=.09+r()*(road<.89?.32:.57)
      m.rock(x,y+.012,z,d,d*.35,d*.75,m.vary(road<.89?0xc9ac79:0x9d9880,.23),[0,r()*tau,0],true)
      if(road<.65)m.rock(x+.2,y+.012,z+.13,d*.51,d*.21,d*.48,m.vary(0xefcd8b,.14),[0,1,.1],true)
      continue
    }
    const h=.1+r()*.19
    const col=m.vary(region?.kind==='mountain'?0x7f9a65:r()>.5?0x609b42:0xaac945,.25)
    for(let j=0;j<4;j++) {
      const a=x+(r()-.5)*.29,b=z+(r()-.5)*.27
      m.tri([a-.042,y-.04,b],[a+r()*.19-.07,y+h*(.55+r()*.7),b+r()*.15-.04],[a+.042,y-.04,b+.06],col)
    }
    if(r()>.9) {
      const c=[0xffd537,0xffffff,0xfa624d,0xb398ed][Math.floor(r()*4)]
      for(let j=0;j<5;j++)m.rock(x+r()*.55-.24,y+h*r()+.084,z+.36*r()-.18,.14,.127,.14,c,[0,r(),0],true)
    }
  }
  // 芦苇、睡莲与卵石按河岸取样，桥下不种高草。
  const spans=[...land.bridges,...land.farBridges]
  for(let i=0;i<235;i++){
    const z=r()*59.2-29.6
    if(spans.some(b=>Math.abs(z-b.z)<1.64))continue
    const sign=r()>.5?1:-1
    const x=river(land,z)+sign*(1.48+r()*.27)
    if(r()>.45){
      const h=.26+r()*.63
      for(let j=0;j<5;j++){
        const u=x+r()*.46-.23,v=z+r()*.36-.18
        m.tri([u-.071,-.1,v],[u+r()*.23-.15,h*r()+.22,v+.13],[u+.071,-.1,v+.09],m.vary(0x759442))
      }
      m.cylinder(x,h*.5,z,.024,.024,h,4,0x678846)
      m.cylinder(x,h,z,.048,.048,.21,6,0x914a2b)
    } else if(r()<.33){
      m.cylinder(x-sign*.58,.018,z,.19,.21,.025,7,0x7fb74b)
      m.rock(x-sign*.58,.071,z,.21,.14,.19,0xffb9bf)
    } else {
      m.rock(x,.06,z,.61,.52,.5,m.vary(0x767f75),[.3,r()*.2,r()])
    }
  }
}
/** 林缘灌丛与林下细节：只做低矮装饰，不参与寻路，也不遮挡角色。 */
export function undergrowth(land:Land, m:Masonry) {
  const r=m.random
  const clear=(x:number,z:number)=>
    !isWater(land,x,z)&&roadDistance(land,x,z)>1.3&&Math.abs(x-river(land,z))>2.2&&slopeAt(land,x,z)<.5&&
    !land.sites.some(s=>Math.hypot(x-s.x,z-s.z)<(s.kind==='home'||s.kind==='camp'||s.kind==='ruin'?3.6:2.1))
  const bush=(x:number,z:number,s:number)=>{
    const y=ground(land,x,z)
    for(let i=0;i<3;i++){
      const a=i*2.4+r(),d=s*.36*i
      m.rock(x+Math.cos(a)*d,y+.17*s,z+Math.sin(a)*d,.66*s,.52*s,.62*s,m.vary(i?0x5c9c46:0x498a40,.26),[r()*.5,r()*3,r()*.4])
    }
    if(r()<.3)for(let i=0;i<4;i++)
      m.rock(x+(r()-.5)*s*.6,y+.36*s,z+(r()-.5)*s*.6,.1,.1,.1,r()<.5?0xd9483b:0xf2d16b,[0,r(),0],true)
  }
  for(const g of land.regions){
    if(g.kind!=='forest'&&g.kind!=='wild'&&g.kind!=='ruin')continue
    const n=g.kind==='forest'?130:30
    for(let i=0;i<n;i++){
      const a=r()*tau,q=g.kind==='forest'?.72+r()*.4:.45+r()*.6
      const x=g.x+Math.cos(a)*g.radius*q,z=g.z+Math.sin(a)*g.radius*q
      if(clear(x,z))bush(x,z,.7+r()*.7)
    }
  }
  for(const p of land.woodland){
    const k=regionAt(land,p)?.kind
    if(r()>(k==='forest'?.72:k==='wild'?.36:k==='valley'?.2:.08))continue
    const a=r()*tau,d=.78+r()*.8,x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d
    if(!clear(x,z))continue
    const y=ground(land,x,z),t=r()
    if(t<.46){
      // 蕨丛
      for(let i=0;i<5;i++){
        const b=i*tau/5+r()*.5,len=.3+r()*.22
        m.tri([x,y+.02,z],[x+Math.cos(b)*len*.5,y+len*.6,z+Math.sin(b)*len*.5],[x+Math.cos(b+.55)*len,y+.04,z+Math.sin(b+.55)*len],m.vary(0x3f8f4a,.22))
      }
    }else if(t<.64){
      // 蘑菇
      for(let i=0;i<3;i++){
        const u=x+(r()-.5)*.34,v=z+(r()-.5)*.34,s=.6+r()*.7
        m.cylinder(u,y+.07*s,v,.03*s,.025*s,.14*s,5,0xf3ead8)
        m.rock(u,y+.16*s,v,.2*s,.12*s,.2*s,r()<.7?0xd2402f:0xe9b85a,[0,r(),0],true)
      }
    }else if(t<.76){
      // 树桩
      m.cylinder(x,y+.12,z,.23,.19,.3,7,0x6b4333)
      m.cylinder(x,y+.275,z,.17,.17,.012,7,0xd9a868)
      if(r()<.5)m.rock(x+.2,y+.07,z+.12,.2,.12,.2,m.vary(0x6f9a48,.2),[0,r(),0],true)
    }else if(t<.86){
      // 倒木
      const b=r()*tau,dx=Math.cos(b)*.8,dz=Math.sin(b)*.8
      beam(m,[x-dx,y+.13,z-dz],[x+dx,y+.13,z+dz],.27,0x6a4634,6)
      m.rock(x,y+.26,z,.5,.2,.34,m.vary(0x5f8f45,.2),[0,b,0],true)
    }else bush(x,z,.6+r()*.45)
  }
}

/** 树冠摆动权重：树干底部为 0，越高越大；岩石恒为 0。 */
export function swayWeights(land:Land,mesh:T.Mesh,spans:ReturnType<typeof woods>){
  const pos=mesh.geometry.getAttribute('position')
  const sway=new Float32Array(pos.count)
  for(let i=0;i<land.woodland.length;i++){
    const {p,start}=spans[i],end=spans[i+1]?.start??pos.count
    const base=ground(land,p.x,p.z)
    for(let j=start;j<end;j++)sway[j]=clamp((pos.getY(j)-base-.55)/2.4)
  }
  mesh.geometry.setAttribute('sway',new T.BufferAttribute(sway,1))
}

/** 水纹沿河心的局部 UV 流动。与地表相交形成浅滩。 */
export function stream(land:Land){
  const mesh=new T.Group(),p:number[]=[],uv:number[]=[],indices:number[]=[]
  const segments=Math.round((VIEW.maxZ-VIEW.minZ)/.25)
  for(let i=0;i<=segments+1;i++){
    const z=Math.min(VIEW.maxZ,VIEW.minZ+i*.25),x=river(land,z)
    for(const side of [-1,1]){
      const w=i===segments+1?1.46:i===segments||i===0?1.74:2.04
      p.push(x+side*w,i===segments+1?-2.18:0,z)
      uv.push(side*w,i===segments+1?18.18:z)
    }
    const j=i*2
    if(i>0)indices.push(j-2,j,j+1,j+1,j-1,j-2)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const time={value:0},day={value:1},rain={value:new T.Vector3()}
  const material=new T.ShaderMaterial({
    uniforms:{time,day,rain,bridges:{value:new T.Vector2(land.bridges[0].z,land.bridges[1].z)}},side:T.DoubleSide,
    vertexShader:`
      varying vec2 river;
      varying vec3 spot;
      void main(){river=uv; spot=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float time;
      uniform float day;
      uniform vec2 bridges;
      uniform vec3 rain;
      varying vec2 river;
      varying vec3 spot;
      void main(){
        vec2 pt=vec2(river.x, river.y-time*.5);
        float ripples=sin(pt.x*3.+pt.y*2.6)+.6*sin(pt.x*7.-pt.y*4.-time*.2);
        float ripple=sin(pt.y*11.+ripples);
        float wavelet=.51*cos(pt.x*7.-pt.y*8.)+.49*sin(pt.y*5.+pt.x*10.+ripples);
        float crest=smoothstep(.92,.99,ripple)*smoothstep(.15,.61,wavelet);
        float bank=abs(river.x)+.065*ripple;
        vec3 water=mix(vec3(.019,.28,.46),vec3(.083,.75,.68),smoothstep(.1,1.53,bank+.11*ripples));
        water+=vec3(.45,.68,.68)*(crest+.59*smoothstep(1.48,1.69,bank)+.026*ripple);
        // 岸边泡沫沿水流缓慢进退，水面零星闪光。
        float foam=smoothstep(1.56,1.76,bank+.07*sin(pt.y*2.3+time*.9)+.04*sin(pt.y*7.1-time*1.7));
        water=mix(water,vec3(.86,.96,.95),foam*.6);
        float glint=smoothstep(.93,.99,sin(pt.x*13.+pt.y*9.+time*1.3)*sin(pt.x*7.-pt.y*15.-time*.7));
        water+=vec3(.5,.6,.55)*glint*.35;
        vec2 span=abs(river.y+.17-bridges);
        // 甘霖覆盖的水面泛起一圈圈涟漪。
        if(rain.z>0.){
          float rd=length(spot.xz-rain.xy);
          float k=smoothstep(rain.z,rain.z*.5,rd);
          float rip=sin(rd*9.-time*7.)*.5+.5;
          water+=vec3(.22,.3,.3)*k*rip*rip*.5;
        }
        water*=.61+.39*smoothstep(1.04,1.54,min(span.x,span.y));
        gl_FragColor=vec4(water*day,1.);
        #include <colorspace_fragment>
      }
    `
  })
  mesh.add(new T.Mesh(geometry,material))
  for(const r of land.regions)if(r.kind==='lake'){
    const lake=new T.CircleGeometry(1,48),pos=lake.attributes.position,tex=lake.attributes.uv
    for(let i=0;i<pos.count;i++)tex.setXY(i,pos.getX(i)*1.7,pos.getY(i)*1.7)
    tex.needsUpdate=true
    const surface=new T.Mesh(lake,material)
    surface.rotation.x=-Math.PI/2
    surface.position.set(r.x,-.18,r.z)
    surface.scale.set(r.radius*.94,r.radius*.76,1)
    mesh.add(surface)
  }
  return {mesh,time,day,rain}
}
/** 仅夜间绘制一批萤火和桥灯光晕，低占用不启用。 */
export function nightLights(land:Land){
  const points:number[]=[],phases:number[]=[],r=randomStream(land.seed+18)
  for(const {x,z} of land.woodland){
    points.push(x+.63,ground(land,x,z)+.94,z+.62)
    phases.push(r()*tau)
  }
  for(const {x,z} of [...land.bridges,...land.farBridges])for(const s of [-1,1])for(const i of [-1,1]){
    points.push(x+i*2.46,1.45,z+s*1.24)
    phases.push(-1)
  }
  // 白天在河岸芦苇间巡飞的蜻蜓，相位取 -2 到 -1.5 之间。
  for(let i=0;i<30;i++){
    const z=r()*58-29,side=r()>.5?1:-1
    points.push(river(land,z)+side*(1.7+r()*.9),.55+r()*.3,z)
    phases.push(-2+r()*.49)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('phase',new T.Float32BufferAttribute(phases,1))
  const time={value:0},brightness={value:0},noon={value:1}
  const material=new T.ShaderMaterial({
    uniforms:{time,brightness,noon},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time;
      uniform float noon;
      attribute float phase;
      varying float shine;
      varying float kind;
      void main(){
        vec3 p=position;
        float scale=340.;
        shine=phase< -1.5?0.:.86;
        kind=0.;
        if(phase>=0.){
          p+=vec3(.83*cos(time+phase),.41*sin(time*1.8+phase),.9*sin(time*.61+phase));
          shine=.17+.53*smoothstep(.22,.93,sin(time*2.1+phase));
          scale=95.;
        }else if(phase<-1.5){
          float a=phase*40.;
          p+=vec3(.9*cos(time*1.7+a),.22*sin(time*2.9+a),.9*sin(time*1.3+a*1.7));
          shine=noon*(.55+.45*sin(time*5.3+a));
          scale=62.;
          kind=1.;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(3.,scale*projectionMatrix[0][0]);
      }
    `,
    fragmentShader:`
      uniform float brightness;
      varying float shine;
      varying float kind;
      void main(){
        vec2 delta=gl_PointCoord-.5;
        float d=dot(delta,delta);
        vec3 col=vec3(1.,.73,.26)*exp(-d*18.)+vec3(.88,.93,.49)*exp(-d*225.);
        if(kind>.5)col=vec3(.55,.9,1.)*exp(-d*26.)+vec3(1.)*exp(-d*300.);
        gl_FragColor=vec4(col,shine*(kind>.5?1.:brightness));
      }
    `
  })
  return {mesh:new T.Points(geometry,material),time,brightness,noon}
}
