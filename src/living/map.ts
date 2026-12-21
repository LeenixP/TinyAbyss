export type Point = { x:number, z:number }
export type Site = Point & { id:number, kind:'home'|'wood'|'ore'|'herb'|'camp'|'ruin', name:string }
type Disc = Point & {r:number}
export type Earth=Point & {kind:'hill'|'pond'|'path',radius:number}
export const barrier=(e:Earth)=>e.kind==='path'?0:e.radius*(e.kind==='hill'?.56:.79)
export type Land = {
  seed:number, sites:Site[], bridges:Point[], roads:Point[][], trees:Point[], rocks:Point[],
  woodland:Point[],boulders:Point[],earth:Earth[],
  fordMask:number, crossings:Point[],
  obstacles:Map<number,Disc[]>, costs:Float32Array, edges:Uint8Array
}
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
function crossing(l:Land,x:number,z:number){
  return l.crossings.find(b=>Math.abs(b.z-z)<1.2 && Math.abs(x-b.x)<2.6)
}
export function originalGround(l:Land,x:number,z:number){
  const edge=Math.abs(x-river(l,z))
  if(edge<1.65) return Math.max(-.55,(edge-1.65)*.72)
  const bank=smooth(clamp((edge-1.65)/.83,0,1))
  const hills=smooth(clamp((edge-2.7)/4,0,1))
  const phase=l.seed%13
  const y=.6+.24*Math.sin(x*.42+phase)*Math.cos(z*.42)+.15*Math.sin(z*.57+x*.27)
    +1.15*Math.exp(-((x-17)**2+(z+9)**2)/49)+.94*Math.exp(-((x+9)**2+(z+10)**2)/24)
    +.42*Math.max(0,Math.abs(z)-13)+.28*Math.max(0,Math.abs(x)-20)
  return bank*(.44+hills*(y-.44))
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
  return e?relief(l,e,x,z,y):y
}
export function height(l:Land,x:number,z:number){
  return crossing(l,x,z) ? .46 : ground(l,x,z)
}
function lineDist(p:Point,a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z
  const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
  return Math.hypot(a.x+t*dx-p.x,a.z+t*dz-p.z)
}
export function roadDistance(l:Land,x:number,z:number){
  let d=Infinity
  for(const r of l.roads) for(let i=1;i<r.length;i++) d=Math.min(d,lineDist({x,z},r[i-1],r[i]))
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
  if(!(Math.abs(x)<=22 && Math.abs(z)<=14))return false
  for(const e of l.earth)if((x-e.x)**2+(z-e.z)**2<barrier(e)**2)return false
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
  // 对角线切入桥边时，精确检查连续线段穿过两条护栏所在直线的位置。
  if(dz)for(const bridge of l.crossings){
    for(const z of [bridge.z-.83,bridge.z+.83]){
      const t=(z-a.z)/dz
      if(t>0&&t<1&&Math.abs(a.x+t*dx-river(l,z))<2.051)return false
    }
  }
  // 检测整个线段到树干的距离，避免寻路采样和实际步长恰好跨过不同切点。
  const n=Math.ceil(Math.sqrt(d2)*10)
  let prev=-Infinity
  for(let i=0;i<=n;i++){
    const x=a.x+dx*i/n,z=a.z+dz*i/n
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
const W=89,N=W*57
const point=(i:number)=>pt(i%W/2-22, Math.floor(i/W)/2-14)
export function editedNear(l:Land,p:Point,r=2.7){
  return l.earth.some(e=>dist(e,p)<=r+e.radius)
}
const dirs=[-1,1,-W,W,-W-1,-W+1,W-1,W+1]
export function makeLand(seed:number):Land{
  let s=seed>>>0
  const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const l:Land={seed:seed>>>0,sites:[],trees:[],rocks:[],woodland:[],boulders:[],earth:[],
    roads:[],bridges:[],crossings:[],fordMask:0,
    obstacles:new Map(),costs:new Float32Array(N),edges:new Uint8Array(N)}
  const site=(x:number,z:number,kind:Site['kind'],name:string)=>{
    if(l.sites.length>=3){x+=rng()*1.5-.75;z+=rng()*1.5-.75}
    l.sites.push({id:l.sites.length,x,z,name,kind})
  }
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
  for(const p of l.sites.slice(0,3)) block(l,pt(p.x,p.z-2.15),1.65)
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
  l.woodland=l.trees.slice()
  l.boulders=l.rocks.slice()
  buildGraph(l)
  return l
}

// 只更新水中格点和相邻一圈出入边。半米网格，涵盖河流弯曲和两侧斜接点。
function buildGraph(l:Land,near?:Point,xRadius=4,zRadius=1.5){
  const west=near?Math.max(0,Math.floor((near.x-xRadius+22)*2)):0
  const east=near?Math.min(W-1,Math.ceil((near.x+xRadius+22)*2)):W-1
  const from=near?Math.max(0,Math.floor((near.z-zRadius+14)*2)):0
  const to=near?Math.min(N/W-1,Math.ceil((near.z+zRadius+14)*2)):N/W-1
  for(let j=from;j<=to;j++)for(let i=j*W+west;i<=j*W+east;i++){
    const {x,z}=point(i)
    l.costs[i]=0
    l.edges[i]=0
    if(!walkable(l,x,z))continue
    const raised=l.fordMask&&Math.abs(x-river(l,z))<2.05&&
      l.crossings.some((p,n)=>n>=l.bridges.length&&Math.abs(p.z-z)<=.83)
    l.costs[i]=raised||earthAt(l,x,z)?.kind==='path'||roadDistance(l,x,z)<.86?1:1.29
  }
  for(let row=from;row<=to;row++)for(let i=row*W+west;i<=row*W+east;i++)if(l.costs[i]){
    const a=point(i)
    for(let j=0;j<8;j++){
      const k=i+dirs[j]
      if(l.costs[k]&&Math.abs(i%W-k%W)<=1&&clearLine(l,a,point(k)))l.edges[i]|=1<<j
    }
  }
}

/** 包含门前已清理的灌木、建筑和相邻的一圈出入边。 */
export function refreshLand(l:Land,near?:Point){buildGraph(l,near,5,5)}

/** 双桥仍只用于巡防和商路灯。所有通行点另由 crossings 提供给路径与碰撞。 */
export function setFords(l:Land,mask:number):void{
  if(!Number.isInteger(mask)||mask<0||mask>=(1<<fordZ.length))throw new RangeError('无效的石道状态')
  const changed=l.fordMask^mask
  if(!changed)return
  l.fordMask=mask
  l.crossings=l.bridges.slice()
  for(let i=0;i<fordZ.length;i++)if(mask&(1<<i))l.crossings.push(fordSite(l,i))
  for(let i=0;i<fordZ.length;i++)if(changed&(1<<i))buildGraph(l,fordSite(l,i))
}

function anchor(l:Land,p:Point){
  const x=Math.round(clamp(p.x,-22,22)*2)+44,z=Math.round(clamp(p.z,-14,14)*2)+28
  let best=-1, nearest=Infinity
  const valid=walkable(l,p.x,p.z)
  for(let r=0;r<=8 && best<0;r++){
    for(let i=Math.max(0,x-r);i<=Math.min(W-1,x+r);i++)
      for(let j=Math.max(0,z-r);j<=Math.min(56,z+r);j++){
        const k=j*W+i
        if(!l.costs[k])continue
        const b=point(k),d=dist(b,p)
        if(d<nearest && (!valid||clearLine(l,p,b))){nearest=d;best=k}
      }
  }
  return best
}
export function nearestLand(l:Land,p:Point):Point{
  if(walkable(l,p.x,p.z))return pt(p.x,p.z)
  const k=anchor(l,p)
  return k<0?pt(-14,4):point(k)
}

// A*，最小单位代价为道路代价。按可见性缩短折线，保留长路的转弯。
export function route(l:Land,a:Point,goal:Point):Point[]{
  const b=nearestLand(l,goal)
  if(dist(a,b)<5 && clearLine(l,a,b))return [b]
  const start=anchor(l,a),end=anchor(l,b)
  if(start<0||end<0)return []
  const cost=new Float64Array(N).fill(Infinity),prev=new Int16Array(N).fill(-1)
  const heap:{i:number,f:number,g:number}[]=[]
  const push=(i:number,g:number)=>{
    const dx=Math.abs(i%W-end%W),dz=Math.abs(Math.floor(i/W)-Math.floor(end/W))
    const item={i,g,f:g+Math.max(dx,dz)+.4142*Math.min(dx,dz)}
    let k=heap.length
    while(k>0 && heap[(k-1)>>1].f>item.f){heap[k]=heap[(k-1)>>1];k=(k-1)>>1}
    heap[k]=item
  }
  push(start,0);cost[start]=0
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
    if(g>cost[i])continue
    for(let j=0;j<8;j++)if(l.edges[i]&(1<<j)){
      const k=i+dirs[j],next=g+l.costs[k]*(j<4?1:Math.SQRT2)
      if(next>=cost[k])continue
      cost[k]=next;prev[k]=i;push(k,next)
    }
  }
  if(cost[end]===Infinity)return []
  const path=[b],out:Point[]=[]
  for(let k=end;k>=0;k=prev[k])path.push(point(k))
  let p=a
  for(let i=path.length-1;i>=0;){
    while(i>0 && dist(p,path[i-1])<4.5 && clearLine(l,p,path[i-1]))i--
    p=path[i--]
    if(!out.length||dist(p,out[out.length-1])>.00001)out.push(p)
  }
  return out
}
