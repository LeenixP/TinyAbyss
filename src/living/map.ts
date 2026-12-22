export type Point = { x:number, z:number }
export type Bounds = { minX:number, maxX:number, minZ:number, maxZ:number }
export type Site = Point & { id:number, kind:'home'|'wood'|'ore'|'herb'|'camp'|'ruin', name:string }
type Disc = Point & {r:number}
export type Earth=Point & {kind:'hill'|'pond'|'path',radius:number}
export type StrokeKind='ridge'|'canyon'|'smooth'|'erase'
export type TerrainStroke={kind:StrokeKind,points:Point[],radius:number,strength:number}
export type TerrainUndo={kind:'terrain',terrain:Earth[]}|{kind:'stroke',removed:Earth[]}
export const barrier=(e:Earth)=>e.kind==='path'?0:e.radius*(e.kind==='hill'?.56:.79)
export const MAX_STROKES=96,MAX_STROKE_POINTS=48,MAX_TOTAL_STROKE_POINTS=2048
export const STROKE_RADII=[1.5,2.5,4,6] as const
export const STROKE_STRENGTHS=[1,2,3] as const
export const isStrokeKind=(s:string):s is StrokeKind=>s==='ridge'||s==='canyon'||s==='smooth'||s==='erase'
export const strokeRadiusOK=(n:number)=>STROKE_RADII.some(r=>r===n)
export const strokeStrengthOK=(n:number)=>STROKE_STRENGTHS.some(r=>r===n)
export type RegionKind='valley'|'forest'|'mountain'|'lake'|'grass'|'wild'|'camp'|'village'|'city'|'ruin'
export type Region=Point & {id:number,kind:RegionKind,name:string,radius:number,danger:number,note:string}
export type Land = {
  seed:number, sites:Site[], regions:Region[], bridges:Point[], farBridges:Point[], roads:Point[][],
  trees:Point[], rocks:Point[], woodland:Point[],boulders:Point[],earth:Earth[],strokes:TerrainStroke[],
  fordMask:number, crossings:Point[],
  obstacles:Map<number,Disc[]>, costs:Float32Array, edges:Uint8Array
}
export const WORLD={minX:-44,maxX:44,minZ:-28,maxZ:28} as const
export const LEGACY_BOUNDS={minX:-22,maxX:22,minZ:-14,maxZ:14} as const
export const CITY_CENTER={x:32,z:13} as const
export const QIMU_CENTER={x:-34,z:0} as const
/** 栖木集的建筑落点：货栈、工坊、水井、两处摊位与路牌；半径同时用作通行障碍。 */
export const QIMU_SPOTS=[
  {kind:'store',x:-30.5,z:-3.0,r:2.1},{kind:'workshop',x:-34.6,z:-5.0,r:1.3},{kind:'well',x:-32.4,z:-1.2,r:.6},
  {kind:'stall',x:-30.6,z:3.4,r:.9},{kind:'stall',x:-36.0,z:3.4,r:.9},{kind:'sign',x:-35.6,z:1.0,r:.3}
] as const
export const CITY_WALL_RADIUS=5.2,CITY_GATE_HALF=.34,CITY_WALL_SEGMENTS=32
/** 城守厅落点（相对城心）：设施位置与通行障碍共用一份，城心保持为可站立的广场。 */
export const CITY_KEEP_OFFSET:[number,number]=[2.3,1.0]
/** 望河城建筑占地（相对城心）：与建筑模型的外接尺寸一致，角色绕行而不是穿墙。 */
export const CITY_OBSTACLES=[
  [-3.15,-2.15,.95],[-1.25,-1.55,.95],[2.5,-1.2,1.25],[.4,-2.9,1.2],[-1.9,1.9,1.35],[CITY_KEEP_OFFSET[0],CITY_KEEP_OFFSET[1],1.6],[0,4.0,1.0],
  [-5.2,1.3,.6],[-5.2,-1.3,.6]
] as const
export const TRIBE_CAMP_SITE=17
/** 黑牙营地设施占地（相对营心）：棚屋、储仓、瞭望塔、篝火、武器架与晾肉架。 */
export const TRIBE_OBSTACLES=[[-2.6,.6,1.3],[2.6,.4,1.3],[1.5,2.3,1.25],[.2,1.2,.55],[-1.2,2.4,.45],[1.4,-.3,.45]] as const
/** 木栅半径与柱位由地图统一给出，渲染与通行障碍共用同一份布局；缺口朝 +Z。 */
export const PALISADE_RADIUS=4.2
export function palisadePosts(){
  const n=18,posts:{i:number,x:number,z:number,h:number}[]=[]
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n
    if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.3)continue
    const r=PALISADE_RADIUS+.08*Math.sin(i*2.1)
    posts.push({i,x:Math.sin(a)*r,z:Math.cos(a)*r,h:1.12+.22*Math.abs(Math.sin(i*1.7))})
  }
  return posts
}
export const VIEW={minX:-46,maxX:46,minZ:-30,maxZ:30} as const
export const GRID_W=177,GRID_H=113,GRID_N=GRID_W*GRID_H
export const KNOWN_W=44,KNOWN_H=28,KNOWN_CELLS=KNOWN_W*KNOWN_H
export const LEGACY_SITE_COUNT=13
export function insideWorld(p:Point){return p.x>=WORLD.minX&&p.x<=WORLD.maxX&&p.z>=WORLD.minZ&&p.z<=WORLD.maxZ}
export function dist(a:Point,b:Point){return Math.hypot(a.x-b.x,a.z-b.z)}
const pt=(x:number,z:number)=>({x,z})
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x))
const smooth=(t:number)=>t*t*(3-2*t)
export function river(l:Land,z:number){
  return 1.26*Math.sin(z*.28+.24)+.37*Math.sin(z*.55+(l.seed%37)/9)
}
const fordZ=[-1,-12,11]
export function fordSite(l:Land,id:number):Point{
  if(!Number.isInteger(id)||id<0||id>=fordZ.length)throw new RangeError('无效的浅滩')
  const z=fordZ[id]
  return pt(river(l,z),z)
}
export function regionAt(l:Land,p:Point){
  let best:Region|undefined,score=Infinity
  for(const r of l.regions){
    const q=dist(r,p)/r.radius
    if(q<=1&&q<score){best=r;score=q}
  }
  return best
}
export function outerRegionAt(l:Land,p:Point){
  let best:Region|undefined,score=Infinity
  for(const r of l.regions){
    if(r.kind==='valley')continue
    const q=dist(r,p)/r.radius
    if(q<score){best=r;score=q}
  }
  return best
}
/** 旧谷地标沿用原产出；外层地标按所在区域获得一次性采集溢价。 */
export function siteYield(l:Land,site:Site){
  if(site.id<LEGACY_SITE_COUNT)return {bonus:0,region:undefined as Region|undefined}
  const region=outerRegionAt(l,site)
  let bonus=0
  if(site.kind==='wood')bonus=region?.kind==='forest'?2:region?.kind==='village'?1:0
  else if(site.kind==='herb')bonus=region?.kind==='lake'?2:region?.kind==='grass'||region?.kind==='forest'?1:0
  else if(site.kind==='ore')bonus=region?.kind==='mountain'?2:region?.kind==='grass'?1:0
  else if(site.kind==='camp'||site.kind==='ruin')bonus=region?.kind==='camp'||region?.kind==='wild'||region?.kind==='ruin'?3:0
  return {bonus,region}
}
export function inLake(l:Land,x:number,z:number){
  for(const r of l.regions)if(r.kind==='lake'&&dist(r,{x,z})<r.radius*.96)return true
  return false
}
export const TERRAIN_WATER=-.28
const STROKE_AMP=[0,1,1.8,2.8] as const
const WALK_UP=.62,WALK_DOWN=.55,WALK_SLOPE=.72
type StrokeBox={minX:number,maxX:number,minZ:number,maxZ:number,radius:number}
const strokeBoxes=new WeakMap<TerrainStroke,StrokeBox>()
function boxOf(s:TerrainStroke){
  const cached=strokeBoxes.get(s)
  if(cached?.radius===s.radius)return cached
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(const p of s.points??[]){if(p.x<minX)minX=p.x;if(p.x>maxX)maxX=p.x;if(p.z<minZ)minZ=p.z;if(p.z>maxZ)maxZ=p.z}
  const box={minX:minX-s.radius,maxX:maxX+s.radius,minZ:minZ-s.radius,maxZ:maxZ+s.radius,radius:s.radius}
  strokeBoxes.set(s,box)
  return box
}
function nearestOnStroke(s:TerrainStroke,x:number,z:number){
  let d=Infinity,ux=0,uz=0
  const pts=s.points
  if(!pts?.length)return {d,ux,uz}
  if(pts.length===1){
    const dx=x-pts[0].x,dz=z-pts[0].z
    d=Math.hypot(dx,dz)
    if(d>1e-9){ux=dx/d;uz=dz/d}
    return {d,ux,uz}
  }
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,dd=dx*dx+dz*dz
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dd||1),0,1)
    const ex=x-(a.x+t*dx),ez=z-(a.z+t*dz),e=Math.hypot(ex,ez)
    if(e<d){d=e;if(e>1e-9){ux=ex/e;uz=ez/e}else{ux=uz=0}}
  }
  return {d,ux,uz}
}
function throughStrokes(l:Land,x:number,z:number,delta:number){
  let d=delta,gx=0,gz=0
  if(!l.strokes?.length)return {d,gx,gz}
  for(const s of l.strokes){
    const r=s.radius
    if(!(r>0)||!s.points?.length)continue
    const box=boxOf(s)
    if(x<box.minX||x>box.maxX||z<box.minZ||z>box.maxZ)continue
    const {d:dist,ux,uz}=nearestOnStroke(s,x,z)
    if(dist>=r)continue
    const q=clamp(1-dist/r,0,1),w=smooth(q)
    const dwdd=dist>1e-9?-6*q*(1-q)/r:0
    if(s.kind==='ridge'||s.kind==='canyon'){
      const amp=(STROKE_AMP[s.strength]??1)*(s.kind==='ridge'?1:-1)
      d+=amp*w;gx+=amp*dwdd*ux;gz+=amp*dwdd*uz
    }else{
      const k=s.kind==='erase'?1:s.strength===1?.5:s.strength===2?.75:.9
      const f=1-k*w,px=d,pgx=gx,pgz=gz
      d=px*f;gx=pgx*f+px*(-k*dwdd*ux);gz=pgz*f+px*(-k*dwdd*uz)
    }
  }
  return {d,gx,gz}
}
function baseShift(l:Land,x:number,z:number,y:number){
  const e=earthAt(l,x,z)
  return e?relief(l,e,x,z,y)-y:0
}
export function strokeBlocked(l:Land,x:number,z:number){
  if(!l.strokes?.length)return false
  const {d,gx,gz}=throughStrokes(l,x,z,0)
  return d>WALK_UP||d<-WALK_DOWN||Math.hypot(gx,gz)>WALK_SLOPE
}
export function isWater(l:Land,x:number,z:number){
  return Math.abs(x-river(l,z))<2.05||inLake(l,x,z)||(!!l.strokes?.length&&ground(l,x,z)<TERRAIN_WATER)
}
function crossing(l:Land,x:number,z:number){
  return l.crossings.find(b=>Math.abs(b.z-z)<1.2 && Math.abs(x-b.x)<2.6)
}
// 谷地边缘的抬升斜坡：起点斜率为 0，避免在 |x|=20、|z|=13 处折出直线棱。
const ramp=(d:number)=>d>0?d-.8*(1-Math.exp(-d/.8)):0
function valleyGround(l:Land,x:number,z:number){
  const edge=Math.abs(x-river(l,z))
  if(edge<1.65) return Math.max(-.55,(edge-1.65)*.72)
  const bank=smooth(clamp((edge-1.65)/.83,0,1))
  const hills=smooth(clamp((edge-2.7)/4,0,1))
  const phase=l.seed%13
  const y=.6+.24*Math.sin(x*.42+phase)*Math.cos(z*.42)+.15*Math.sin(z*.57+x*.27)
    +1.15*Math.exp(-((x-17)**2+(z+9)**2)/49)+.94*Math.exp(-((x+9)**2+(z+10)**2)/24)
    +.42*ramp(Math.abs(z)-13)+.28*ramp(Math.abs(x)-20)
  return bank*(.44+hills*(y-.44))
}
/** 霜脊山脉的岩峰：相对区域中心的偏移、半径与高度。道路与矿点留在峰间谷地，峰体由障碍圆盘阻挡通行。 */
export const CRAGS=[
  {dx:3.5,dz:-3.5,r:3.1,h:4.6},{dx:5,dz:2.5,r:2.7,h:3.9},{dx:1,dz:5.2,r:2.4,h:3.2},
  {dx:.5,dz:-6.4,r:2.6,h:3.6},{dx:8,dz:-1,r:2.2,h:2.8},{dx:-4.6,dz:-8,r:2.3,h:3}
] as const
export function cragsOf(l:Land){
  const out:{x:number,z:number,r:number,h:number}[]=[]
  for(const r of l.regions)if(r.kind==='mountain')for(const c of CRAGS)out.push({x:r.x+c.dx,z:r.z+c.dz,r:c.r,h:c.h})
  return out
}
function outerGround(l:Land,x:number,z:number){
  const phase=l.seed%13
  let y=.72+.25*Math.sin(x*.21+phase)*Math.cos(z*.17)+.13*Math.sin(z*.31+x*.14)+.08*Math.sin(x*.43-z*.27)
  for(const r of l.regions){
    const d=dist(r,{x,z}),q=d/r.radius
    if(r.kind==='mountain'&&q<1.35){
      const lift=smooth(clamp((1.2-q)/1.05,0,1))
      y+=3.75*Math.pow(lift,1.22)*(.78+.22*Math.sin(x*.52+z*.37+phase))
      y+=.32*lift*Math.sin(z*.9+x*.31)
      // 岩峰叠在山体之上，轮廓带不规则起伏。
      for(const c of CRAGS){
        const d=Math.hypot(x-r.x-c.dx,z-r.z-c.dz)
        if(d>=c.r)continue
        const k=1-d/c.r
        y+=c.h*Math.pow(k,1.35)*(.84+.16*Math.sin(x*1.9+z*1.3)*Math.cos(z*2.3-x*.7))
      }
    }else if(r.kind==='forest'&&q<1.12){
      y+=.16*smooth(clamp((1.1-q)/.8,0,1))
    }else if(r.kind==='wild'&&q<1.1){
      y+=.24*smooth(clamp((1.05-q)/.8,0,1))*(.6+.4*Math.sin(x*.37+z*.45))
    }else if(r.kind==='grass'&&q<1.1){
      y-=.1*smooth(clamp((1.05-q)/.9,0,1))
    }else if(r.kind==='lake'&&q<1.13){
      const w=smooth(clamp((1.12-q)/.64,0,1))
      y=y*(1-w)-.85*w
    }else if((r.kind==='city'||r.kind==='village')&&q<1.04){
      const w=smooth(clamp((1.03-q)/.38,0,1))
      y=y*(1-w*.72)+.68*w*.72
    }
  }
  return y
}
export function originalGround(l:Land,x:number,z:number){
  const inner=valleyGround(l,x,z)
  const out=Math.max(Math.max(0,Math.abs(x)-22),Math.max(0,Math.abs(z)-14))
  if(out===0)return inner
  const w=smooth(clamp(out/5,0,1))
  return inner*(1-w)+outerGround(l,x,z)*w
}
export function earthAt(l:Land,x:number,z:number){
  for(const e of l.earth)if((x-e.x)**2+(z-e.z)**2<e.radius**2)return e
}
export function relief(l:Land,e:Earth,x:number,z:number,base:number){
  const r=Math.hypot(x-e.x,z-e.z)/e.radius
  if(r>=1)return base
  if(e.kind==='hill')return base+1.46*smooth(1-r)
  const y=originalGround(l,e.x,e.z)
  if(e.kind==='pond')return y-.86+(base-y+.86)*smooth(clamp((r-.36)/.64,0,1))
  return y+(base-y)*smooth(clamp((r-.54)/.46,0,1))
}
export function ground(l:Land,x:number,z:number){
  const y=originalGround(l,x,z),e=earthAt(l,x,z)
  const shift=e?relief(l,e,x,z,y)-y:0
  return y+shift+(l.strokes?.length?throughStrokes(l,x,z,0).d:0)
}
export function height(l:Land,x:number,z:number){
  return crossing(l,x,z)?.46:ground(l,x,z)
}
function lineDist(p:Point,a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z
  const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
  return Math.hypot(a.x+t*dx-p.x,a.z+t*dz-p.z)
}
export function roadDistance(l:Land,x:number,z:number){
  let d=Infinity
  const p={x,z},legacy=Math.abs(x)<=22&&Math.abs(z)<=14
  for(let k=0;k<l.roads.length;k++){
    if(legacy&&k>=6)break
    const r=l.roads[k]
    for(let i=1;i<r.length;i++)d=Math.min(d,lineDist(p,r[i-1],r[i]))
  }
  return d
}
const cell=(x:number,z:number)=>Math.floor(x/2)+Math.floor(z/2)*64
export function block(l:Land,p:Point,r:number){
  const disc={x:p.x,z:p.z,r}
  for(let z=Math.floor((p.z-r)/2);z<=Math.floor((p.z+r)/2);z++)
    for(let x=Math.floor((p.x-r)/2);x<=Math.floor((p.x+r)/2);x++){
      const id=x+z*64
      if(!l.obstacles.has(id))l.obstacles.set(id,[])
      l.obstacles.get(id)!.push(disc)
    }
}
const empty:Disc[]=[]
export function walkable(l:Land,x:number,z:number){
  if(!(x>=WORLD.minX&&x<=WORLD.maxX&&z>=WORLD.minZ&&z<=WORLD.maxZ))return false
  for(const e of l.earth)if((x-e.x)**2+(z-e.z)**2<barrier(e)**2)return false
  if(strokeBlocked(l,x,z))return false
  if(inLake(l,x,z))return false
  if(Math.abs(x-river(l,z))<2.05 && !l.crossings.some(p=>Math.abs(z-p.z)<=.83))return false
  for(const b of l.obstacles.get(cell(x,z))??empty)
    if((x-b.x)**2+(z-b.z)**2<b.r*b.r)return false
  return true
}
export function clearLine(l:Land,a:Point,b:Point){
  if(!walkable(l,b.x,b.z))return false
  const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz
  if(d2===0)return true
  for(const e of l.earth)if(e.kind!=='path'&&lineDist(e,a,b)<barrier(e))return false
  if(l.strokes?.length){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.25))
    for(let i=0;i<=n;i++)if(strokeBlocked(l,a.x+dx*i/n,a.z+dz*i/n))return false
  }
  if(dz)for(const bridge of l.crossings){
    for(const z of [bridge.z-.83,bridge.z+.83]){
      const t=(z-a.z)/dz
      if(t>0&&t<1&&Math.abs(a.x+t*dx-river(l,z))<2.051)return false
    }
  }
  const n=Math.ceil(Math.sqrt(d2)*10)
  let prev=-Infinity
  for(let i=0;i<=n;i++){
    const x=a.x+dx*i/n,z=a.z+dz*i/n
    if(inLake(l,x,z))return false
    if(Math.abs(x-river(l,z))<2.05 && !l.crossings.some(p=>Math.abs(z-p.z)<=.83))return false
    const key=cell(x,z)
    if(prev===key)continue
    prev=key
    for(const o of l.obstacles.get(key)??empty){
      const t=clamp(((o.x-a.x)*dx+(o.z-a.z)*dz)/d2,0,1)
      if((a.x+t*dx-o.x)**2+(a.z+t*dz-o.z)**2<o.r**2)return false
    }
  }
  return true
}

// 半米网格仅用于绕障。渲染与移动均为连续坐标，地标和终点保留小数。
const W=GRID_W,N=GRID_N
const point=(i:number)=>pt(WORLD.minX+(i%W)*.5,WORLD.minZ+Math.floor(i/W)*.5)
export function gridSlot(x:number,z:number){
  return Math.round((z-WORLD.minZ)*2)*W+Math.round((x-WORLD.minX)*2)
}
export function knownCell(x:number,z:number){
  const i=Math.floor((x-WORLD.minX)/2),j=Math.floor((z-WORLD.minZ)/2)
  return i<0||i>=KNOWN_W||j<0||j>=KNOWN_H?-1:j*KNOWN_W+i
}
export function editedNear(l:Land,p:Point,r=2.7){
  if(l.earth.some(e=>dist(e,p)<=r+e.radius))return true
  for(const s of l.strokes??[]){
    const box=boxOf(s)
    if(p.x<box.minX-r||p.x>box.maxX+r||p.z<box.minZ-r||p.z>box.maxZ+r)continue
    if(nearestOnStroke(s,p.x,p.z).d<=r+s.radius)return true
  }
  return false
}
const dirs=[-1,1,-W,W,-W-1,-W+1,W-1,W+1],opp=[1,0,3,2,7,6,5,4]
export function makeLand(seed:number):Land{
  let s=seed>>>0
  const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const l:Land={seed:seed>>>0,sites:[],regions:[],trees:[],rocks:[],woodland:[],boulders:[],earth:[],strokes:[],
    roads:[],bridges:[],farBridges:[],crossings:[],fordMask:0,
    obstacles:new Map(),costs:new Float32Array(N),edges:new Uint8Array(N)}
  const site=(x:number,z:number,kind:Site['kind'],name:string)=>{
    if(l.sites.length>=3){x+=rng()*1.5-.75;z+=rng()*1.5-.75}
    l.sites.push({id:l.sites.length,x,z,name,kind})
  }
  // 旧谷的种子顺序和 13 个地标保持原样，旧档只迁移新增内容。
  site(-14,4,'home','松灯小筑')
  site(12,5,'camp','赤旗哨营')
  site(17,-9,'ruin','星陨遗庭')
  site(-9,7,'wood','白桦林')
  site(-8,-2,'herb','溪畔花田')
  site(-12,-9,'ore','雾岭矿脉')
  site(-19,-5,'wood','北风松林')
  site(-5,11,'herb','鹿鸣草甸')
  site(6,-6,'ore','蓝晶石滩')
  site(9,11,'wood','红杉谷')
  site(18,1,'herb','月见坡')
  site(19,10,'ore','赤岩山脚')
  site(-5,-10,'wood','萤火密林')
  for(const p of l.sites.slice(0,3))block(l,pt(p.x,p.z-2.15),1.65)
  for(const z of [5,-7])l.bridges.push(pt(river(l,z),z))
  l.crossings=l.bridges.slice()
  const [south,north]=l.bridges
  const span=(b:Point)=>[pt(b.x-3.1,b.z),pt(b.x+3.1,b.z)]
  const bend=()=>rng()*1.4-.7
  l.roads=[
    [pt(-20,7),pt(-17,5.8),pt(-14,4),pt(-10,4+bend()),pt(-7,5.5),...span(south),pt(8,4+bend()),pt(12,5),pt(15,6.8),pt(19,10)],
    [pt(-14,4),pt(-11,1.5),pt(-10,-2),pt(-8,-5+bend()),...span(north),pt(6,-6),pt(10,-7.5+bend()),pt(13,-7.2),pt(17,-9)],
    [pt(-10,-2),pt(-14,-4),pt(-19,-5)],[pt(-8,-5),pt(-11,-7),pt(-12,-9)],
    [pt(8,4),pt(9,0),pt(8,-3),pt(6,-6)],[pt(-7,5.5),pt(-6,9),pt(-5,11)]
  ]
  for(let i=0;i<1700;i++){
    const x=rng()*46-23,z=rng()*30-15,p={x,z}
    const woods=Math.sin(x*.51+z*.26)+Math.sin(z*.65)+.55*Math.sin(x*.7+seed%7)
    const stone=rng()<.16
    if(!stone && z>-3 && woods<.32 && x>-19 && Math.abs(z)<13)continue
    if(Math.abs(x-river(l,z))<2.85 || roadDistance(l,x,z)<1.26 ||
      l.sites.some(b=>dist(b,p)<(b.id<3?3.7:1.67)) ||
      l.sites.slice(0,3).some(b=>dist(pt(b.x,b.z-2),p)<3.1) ||
      l.trees.some(b=>dist(b,p)<1.8) || l.rocks.some(b=>dist(b,p)<1.86))continue
    if(stone)l.rocks.push(p)
    else l.trees.push(p)
    block(l,p,stone?.66:.48)
  }

  l.regions=[
    {id:0,kind:'valley',name:'松灯谷',x:0,z:0,radius:24,danger:1,note:'旧谷家园与两座石桥'},
    {id:1,kind:'forest',name:'翠冠密林',x:-34,z:-19,radius:10,danger:2,note:'古木与药草密布，路径狭窄'},
    {id:2,kind:'mountain',name:'霜脊山脉',x:32,z:-19,radius:11,danger:4,note:'高差剧烈，晶矿藏在岩脊深处'},
    {id:3,kind:'lake',name:'月镜湖',x:12,z:-21.5,radius:4.5,danger:1,note:'阔水阻路，沿岸长有药草'},
    {id:4,kind:'grass',name:'风语草原',x:-32,z:18,radius:10,danger:1,note:'开阔缓坡，适合远行与采集'},
    {id:5,kind:'village',name:'栖木集',x:-34,z:0,radius:6,danger:1,note:'西岸中立聚落与工坊'},
    {id:6,kind:'wild',name:'黑牙荒野',x:28,z:-3,radius:9,danger:6,note:'敌对巡逻与危险遭遇'},
    {id:7,kind:'camp',name:'黑牙营地',x:35.5,z:-5,radius:4.5,danger:7,note:'有储备和成员的敌对部落'},
    {id:8,kind:'city',name:'望河城',x:32,z:13,radius:8,danger:3,note:'设防城门、市场与守卫'},
    {id:9,kind:'ruin',name:'古王遗庭',x:36,z:23,radius:5,danger:5,note:'远古石构与深层宝藏'}
  ]
  const crags=cragsOf(l)
  // 岩峰本体不可通行，道路与矿点留在峰间谷地。
  for(const c of crags)block(l,c,c.r*.72)
  for(const s of QIMU_SPOTS)block(l,s,s.r)
  const add=(x:number,z:number,kind:Site['kind'],name:string)=>l.sites.push({id:l.sites.length,x,z,kind,name})
  add(-34,-19,'wood','翠冠密林')
  add(30,-19,'ore','霜脊矿坑')
  add(-31,18,'herb','风语草场')
  add(35,22,'ruin','古王遗庭')
  add(35,-4,'camp','黑牙营地')
  add(-37,-2,'wood','栖木林场')
  add(26,-11,'ore','山麓晶矿')
  add(6,-22,'herb','月镜药岸')
  add(-36,11,'ore','风语岩丘')
  for(const z of [-22,22])l.farBridges.push(pt(river(l,z),z))
  l.crossings=[...l.bridges,...l.farBridges]
  const [farNorth,farSouth]=l.farBridges
  l.roads.push(
    [pt(-20,7),pt(-26,11),pt(-31,18)],
    [pt(-19,-5),pt(-27,-12),pt(-34,-19)],
    [pt(19,10),pt(26,12),pt(32,13)],
    [pt(17,-9),pt(23,-12),pt(26,-11),pt(30,-19)],
    [pt(-34,-19),pt(-37,-10),pt(-37,-2),pt(-34,0)],
    [pt(-34,0),pt(-33,9),pt(-31,18)],
    [pt(32,13),pt(35,8),pt(36,1),pt(35,-4)],
    [pt(32,13),pt(34,18),pt(35,22)],
    [pt(-34,-19),pt(-27,-23),pt(-18,-22),...span(farNorth),pt(6,-27),pt(17,-27),pt(26,-23),pt(30,-19)],
    [pt(8,-27),pt(6,-23),pt(6,-22)],
    [pt(-31,18),pt(-24,21),...span(farSouth),pt(23,22),pt(30,17),pt(32,13)]
  )
  for(const p of l.sites.slice(LEGACY_SITE_COUNT))if(p.kind==='camp'||p.kind==='ruin')block(l,pt(p.x,p.z-2.15),1.65)
  // 城内建筑、黑牙营地设施与木栅的占地：角色绕行而不是穿墙。
  for(const [dx,dz,r] of CITY_OBSTACLES)block(l,{x:CITY_CENTER.x+dx,z:CITY_CENTER.z+dz},r)
  const camp=l.sites[TRIBE_CAMP_SITE]
  for(const [dx,dz,r] of TRIBE_OBSTACLES)block(l,{x:camp.x+dx,z:camp.z+dz},r)
  for(const p of palisadePosts())block(l,{x:camp.x+p.x,z:camp.z+p.z},.42)

  let es=(seed^0x9e3779b9)>>>0
  const er=()=>((es=(Math.imul(es,1664525)+1013904223)>>>0)/4294967296)
  const buckets=new Map<number,Point[]>()
  const key=(x:number,z:number)=>Math.floor(x/2)+Math.floor(z/2)*64
  const keep=(p:Point)=>{const k=key(p.x,p.z);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k)!.push(p)}
  for(const p of [...l.trees,...l.rocks])keep(p)
  const crowded=(p:Point,r:number)=>{
    const ix=Math.floor(p.x/2),iz=Math.floor(p.z/2)
    for(let z=iz-1;z<=iz+1;z++)for(let x=ix-1;x<=ix+1;x++)
      for(const o of buckets.get(x+z*64)??[])if(dist(o,p)<r)return true
    return false
  }
  const plant=(x:number,z:number,stone:boolean)=>{
    const p={x,z},region=regionAt(l,p)
    if(crags.some(c=>dist(c,p)<c.r*.92)||QIMU_SPOTS.some(s=>dist(s,p)<s.r+1.3))return
    if(dist(p,l.sites[TRIBE_CAMP_SITE])<PALISADE_RADIUS+.9)return
    if(x>=WORLD.minX&&x<=WORLD.maxX&&z>=WORLD.minZ&&z<=WORLD.maxZ){
      if(region?.kind==='lake'&&dist(region,p)<region.radius*1.18)return
      if(region&&(region.kind==='city'||region.kind==='village')&&dist(region,p)<region.radius*(region.kind==='city'?.88:.64))return
    }
    if(Math.abs(x-river(l,z))<2.9||inLake(l,x,z)||roadDistance(l,x,z)<1.26)return
    if(l.sites.some(b=>dist(b,p)<(b.kind==='home'||b.kind==='camp'||b.kind==='ruin'?3.4:2.15)||
      b.kind==='camp'||b.kind==='ruin'?dist(pt(b.x,b.z-2.15),p)<3:false))return
    if(crowded(p,stone?1.88:1.78))return
    if(stone)l.rocks.push(p);else l.trees.push(p)
    keep(p);block(l,p,stone?.66:.48)
  }
  for(let i=0;i<5200;i++){
    const x=er()*92-46,z=er()*60-30
    if(Math.abs(x)<23&&Math.abs(z)<15)continue
    const region=regionAt(l,{x,z}),k=region?.kind??'valley'
    const tree={forest:.94,grass:.28,wild:.63,mountain:.1,lake:.12,camp:.14,city:.1,village:.12,ruin:.48,valley:.55}[k]
    const speck={forest:.06,grass:.12,wild:.24,mountain:.7,lake:.08,camp:.2,city:.09,village:.12,ruin:.24,valley:.15}[k]
    const roll=er()
    if(roll<tree)plant(x,z,false)
    else if(roll<tree+speck)plant(x,z,true)
  }
  // 森林与山脊各有一片更密的骨架，让区域性格在镜头里一眼可辨。
  for(let i=0;i<520;i++){
    const a=er()*Math.PI*2,d=Math.sqrt(er())*8.4
    plant(-34+Math.cos(a)*d,-19+Math.sin(a)*d,er()<.08)
  }
  for(let i=0;i<460;i++){
    const a=er()*Math.PI*2,d=Math.sqrt(er())*9.5
    plant(32+Math.cos(a)*d,-19+Math.sin(a)*d,er()<.78)
  }
  // 望河城石墙：留出西侧城门缺口，城内与城外只能经此门相通。
  for(let i=0;i<CITY_WALL_SEGMENTS;i++){
    const a=i*Math.PI*2/CITY_WALL_SEGMENTS
    if(Math.abs(Math.atan2(Math.sin(a-Math.PI),Math.cos(a-Math.PI)))<CITY_GATE_HALF)continue
    block(l,{x:CITY_CENTER.x+Math.cos(a)*CITY_WALL_RADIUS,z:CITY_CENTER.z+Math.sin(a)*CITY_WALL_RADIUS},.55)
  }
  l.woodland=l.trees.slice()
  l.boulders=l.rocks.slice()
  buildGraph(l)
  return l
}

// 半米网格的通行边。全图与局部重建共用同一规则，改动附近地形只重算必要的区域。
function buildGraph(l:Land,near?:Point,xRadius=4,zRadius=1.5){
  if(near)buildGraphArea(l,{minX:near.x-xRadius,maxX:near.x+xRadius,minZ:near.z-zRadius,maxZ:near.z+zRadius},false)
  else buildGraphArea(l,WORLD,true)
}
function buildGraphArea(l:Land,area:Bounds,full:boolean){
  const west=clamp(Math.floor((area.minX-WORLD.minX)*2),0,W-1)
  const east=clamp(Math.ceil((area.maxX-WORLD.minX)*2),0,W-1)
  const from=clamp(Math.floor((area.minZ-WORLD.minZ)*2),0,GRID_H-1)
  const to=clamp(Math.ceil((area.maxZ-WORLD.minZ)*2),0,GRID_H-1)
  for(let j=from;j<=to;j++)for(let i=j*W+west;i<=j*W+east;i++){
    const {x,z}=point(i)
    l.costs[i]=0
    l.edges[i]=0
    if(!walkable(l,x,z))continue
    const raised=l.fordMask&&Math.abs(x-river(l,z))<2.05&&
      l.crossings.some((p,n)=>n>=l.bridges.length+l.farBridges.length&&Math.abs(p.z-z)<=.83)
    l.costs[i]=raised||earthAt(l,x,z)?.kind==='path'||roadDistance(l,x,z)<.86?1:1.29
  }
  const link=(i:number,k:number,j:number)=>{
    const a=point(i),ok=!!(l.costs[i]&&l.costs[k]&&Math.abs(i%W-k%W)<=1&&clearLine(l,a,point(k)))
    if(ok){l.edges[i]|=1<<j;l.edges[k]|=1<<opp[j]}
    else if(!full){l.edges[i]&=~(1<<j);l.edges[k]&=~(1<<opp[j])}
  }
  if(full){
    for(let j=from;j<=to;j++)for(let i=j*W+west;i<=j*W+east;i++)if(l.costs[i]){
      for(const d of [1,3,6,7]){
        const k=i+dirs[d]
        if(k>=0&&k<N&&(d===1?i%W<W-1:d===3?j<to:d===6?i%W>0&&j<to:i%W<W-1&&j<to))link(i,k,d)
      }
    }
  }else{
    for(let j=from;j<=to;j++)for(let i=j*W+west;i<=j*W+east;i++){
      for(let d=0;d<8;d++){
        const k=i+dirs[d]
        if(k<0||k>=N)continue
        link(i,k,d)
      }
    }
  }
}

/** 包含门前已清理的灌木、建筑和相邻的一圈出入边。 */
export function refreshLand(l:Land,near?:Point){buildGraph(l,near,5,5)}
/** 只重建笔迹包围盒及邻接边，其他格子的缓存在范围外保持不变。 */
export function refreshArea(l:Land,box:Bounds){
  buildGraphArea(l,{minX:box.minX-1.25,maxX:box.maxX+1.25,minZ:box.minZ-1.25,maxZ:box.maxZ+1.25},false)
}

/** 双桥仍只用于巡防和商路灯。所有通行点另由 crossings 提供给路径与碰撞。 */
export function setFords(l:Land,mask:number):void{
  if(!Number.isInteger(mask)||mask<0||mask>=(1<<fordZ.length))throw new RangeError('无效的石道状态')
  const changed=l.fordMask^mask
  if(!changed)return
  l.fordMask=mask
  l.crossings=[...l.bridges,...(l.farBridges??[])]
  for(let i=0;i<fordZ.length;i++)if(mask&(1<<i))l.crossings.push(fordSite(l,i))
  for(let i=0;i<fordZ.length;i++)if(changed&(1<<i))buildGraph(l,fordSite(l,i))
}

function anchor(l:Land,p:Point,box:Bounds=WORLD){
  const cx=clamp(p.x,box.minX,box.maxX),cz=clamp(p.z,box.minZ,box.maxZ)
  const x=Math.round((cx-WORLD.minX)*2),z=Math.round((cz-WORLD.minZ)*2)
  const minI=Math.round((box.minX-WORLD.minX)*2),maxI=Math.round((box.maxX-WORLD.minX)*2)
  const minJ=Math.round((box.minZ-WORLD.minZ)*2),maxJ=Math.round((box.maxZ-WORLD.minZ)*2)
  let best=-1,nearest=Infinity
  const valid=walkable(l,p.x,p.z)&&p.x>=box.minX&&p.x<=box.maxX&&p.z>=box.minZ&&p.z<=box.maxZ
  for(let r=0;r<=32&&best<0;r++){
    for(let i=Math.max(minI,x-r);i<=Math.min(maxI,x+r);i++)
      for(let j=Math.max(minJ,z-r);j<=Math.min(maxJ,z+r);j++){
        if(Math.max(Math.abs(i-x),Math.abs(j-z))!==r&&r>0)continue
        const k=j*W+i
        if(!l.costs[k])continue
        const b=point(k),d=dist(b,p)
        if(d<nearest&&(!valid||clearLine(l,p,b))){nearest=d;best=k}
      }
  }
  return best
}
export function nearestLand(l:Land,p:Point,box:Bounds=WORLD):Point{
  if(walkable(l,p.x,p.z)&&p.x>=box.minX&&p.x<=box.maxX&&p.z>=box.minZ&&p.z<=box.maxZ)return pt(p.x,p.z)
  const k=anchor(l,p,box)
  return k<0?pt(l.sites[0].x,l.sites[0].z):point(k)
}
// A*，最小单位代价为道路代价。按可见性缩短折线，保留长路的转弯。
const routeCost=new Float64Array(N),routePrev=new Int32Array(N),routeSeen=new Uint32Array(N)
let routeRun=0
export function route(l:Land,a:Point,goal:Point,box:Bounds=WORLD):Point[]{
  const b=nearestLand(l,goal,box)
  if(dist(a,b)<5&&clearLine(l,a,b))return [b]
  const start=anchor(l,a,box),end=anchor(l,b,box)
  if(start<0||end<0)return []
  routeRun=(routeRun+1)>>>0
  if(!routeRun){routeSeen.fill(0);routeRun=1}
  const run=routeRun
  const minI=Math.round((box.minX-WORLD.minX)*2),maxI=Math.round((box.maxX-WORLD.minX)*2)
  const minJ=Math.round((box.minZ-WORLD.minZ)*2),maxJ=Math.round((box.maxZ-WORLD.minZ)*2)
  const heap:{i:number,f:number,g:number}[]=[]
  const seen=(i:number)=>routeSeen[i]===run
  const push=(i:number,g:number)=>{
    const dx=Math.abs(i%W-end%W),dz=Math.abs(Math.floor(i/W)-Math.floor(end/W))
    const item={i,g,f:g+Math.max(dx,dz)+.4142*Math.min(dx,dz)}
    let k=heap.length
    while(k>0&&heap[(k-1)>>1].f>item.f){heap[k]=heap[(k-1)>>1];k=(k-1)>>1}
    heap[k]=item
  }
  routeSeen[start]=run;routeCost[start]=0;routePrev[start]=-1;push(start,0)
  while(heap.length){
    const {i,g}=heap[0],last=heap.pop()!
    if(i===end)break
    if(heap.length){
      let k=0
      while(k*2+1<heap.length){
        let j=k*2+1
        if(j+1<heap.length&&heap[j+1].f<heap[j].f)j++
        if(last.f<=heap[j].f)break
        heap[k]=heap[j];k=j
      }
      heap[k]=last
    }
    if(g>routeCost[i])continue
    for(let j=0;j<8;j++)if(l.edges[i]&(1<<j)){
      const k=i+dirs[j],ki=k%W,kj=Math.floor(k/W)
      if(k<0||k>=N||ki<minI||ki>maxI||kj<minJ||kj>maxJ)continue
      const next=g+l.costs[k]*(j<4?1:Math.SQRT2)
      if(seen(k)&&next>=routeCost[k])continue
      routeSeen[k]=run;routeCost[k]=next;routePrev[k]=i;push(k,next)
    }
  }
  if(!seen(end))return []
  const path=[b],out:Point[]=[]
  for(let k=end;k>=0;k=routePrev[k])path.push(point(k))
  let p=a
  for(let i=path.length-1;i>=0;){
    while(i>0&&dist(p,path[i-1])<4.5&&clearLine(l,p,path[i-1]))i--
    p=path[i--]
    if(!out.length||dist(p,out[out.length-1])>.00001)out.push(p)
  }
  return out
}
