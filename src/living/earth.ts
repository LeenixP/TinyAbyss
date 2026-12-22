import {barrier,dist,insideWorld,isStrokeKind,refreshArea,refreshLand,river,route,setFords,strokeRadiusOK,strokeStrengthOK,walkable,WORLD,MAX_STROKES,MAX_STROKE_POINTS,MAX_TOTAL_STROKE_POINTS,PALISADE_RADIUS,QIMU_SPOTS,TRIBE_CAMP_SITE,type Bounds,type Earth,type Land,type Point,type StrokeKind,type TerrainStroke,type TerrainUndo} from './map'
import type {World} from './adventure'
import {door} from './village-types'

export type Brush=Point & {kind:Earth['kind']|'restore',radius:number}
export const brush=(s:string):s is Brush['kind']=>s==='hill'||s==='pond'||s==='path'||s==='restore'
export const sizeOK=(n:number)=>n===1.5||n===2
const occupants=(w:World)=>[w.village.npc,w.society.merchant,...[w.hero,...w.actors].filter(a=>a.hp)]
const cloneEarth=(e:Earth):Earth=>({kind:e.kind,x:e.x,z:e.z,radius:e.radius})
const cloneStroke=(s:TerrainStroke):TerrainStroke=>({kind:s.kind,points:s.points.map(p=>({x:p.x,z:p.z})),radius:s.radius,strength:s.strength})
const boxOfEarth=(e:Earth):Bounds=>({minX:e.x-e.radius,maxX:e.x+e.radius,minZ:e.z-e.radius,maxZ:e.z+e.radius})
export function strokeBox(s:TerrainStroke):Bounds{
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(const p of s.points){if(p.x<minX)minX=p.x;if(p.x>maxX)maxX=p.x;if(p.z<minZ)minZ=p.z;if(p.z>maxZ)maxZ=p.z}
  return {minX:minX-s.radius,maxX:maxX+s.radius,minZ:minZ-s.radius,maxZ:maxZ+s.radius}
}
const union=(a:Bounds,b:Bounds):Bounds=>({minX:Math.min(a.minX,b.minX),maxX:Math.max(a.maxX,b.maxX),minZ:Math.min(a.minZ,b.minZ),maxZ:Math.max(a.maxZ,b.maxZ)})
function segDist(p:Point,a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z,dd=dx*dx+dz*dz
  const t=dd?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/dd)):0
  return Math.hypot(a.x+t*dx-p.x,a.z+t*dz-p.z)
}
export function strokeDistance(s:TerrainStroke,p:Point){
  const pts=s.points
  if(!pts?.length)return Infinity
  if(pts.length===1)return dist(pts[0],p)
  let d=Infinity
  for(let i=1;i<pts.length;i++)d=Math.min(d,segDist(p,pts[i-1],pts[i]))
  return d
}
function eachSample(s:TerrainStroke,cb:(p:Point)=>void){
  const pts=s.points
  if(!pts?.length)return
  if(pts.length===1){cb(pts[0]);return}
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],len=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(len/.5))
    for(let k=0;k<n;k++)cb({x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n})
  }
  cb(pts[pts.length-1])
}
const landmark=(s:Land['sites'][number])=>s.kind==='home'||s.kind==='camp'||s.kind==='ruin'
function sheltered(w:World,l:Land,e:Earth){
  const r=e.radius
  return e.x-r<WORLD.minX+.5||e.x+r>WORLD.maxX-.5||e.z-r<WORLD.minZ+.5||e.z+r>WORLD.maxZ-.5||
    Math.abs(e.x-river(l,e.z))<3.4+r||
    l.sites.some(s=>dist(e,s)<r+(landmark(s)?2.6:1.45)||
      landmark(s)&&dist(e,{x:s.x,z:s.z-2.15})<r+(s.kind==='home'?4.4:3))||
    l.regions.some(g=>(g.kind==='city'||g.kind==='village')&&dist(e,g)<r+3.6)||
    w.village.plots.some(p=>dist(e,p)<=r+2.7)||w.divine.groves.some(p=>dist(e,p)<r+1)||
    QIMU_SPOTS.some(s=>dist(e,s)<r+s.r+.6)||l.sites.some(s=>s.id===TRIBE_CAMP_SITE&&dist(e,s)<r+PALISADE_RADIUS+.6)||
    w.actors.some(a=>dist(e,a.spawn)<barrier(e)+.35)
}
function strokeSheltered(w:World,l:Land,s:TerrainStroke){
  let bad=false
  eachSample(s,q=>{
    if(bad)return
    if(q.x-s.radius<WORLD.minX+.5||q.x+s.radius>WORLD.maxX-.5||q.z-s.radius<WORLD.minZ+.5||q.z+s.radius>WORLD.maxZ-.5||
      Math.abs(q.x-river(l,q.z))<3.4+s.radius)bad=true
  })
  if(bad)return true
  if(l.sites.some(site=>strokeDistance(s,site)<s.radius+(landmark(site)?2.6:1.45)||
    landmark(site)&&strokeDistance(s,{x:site.x,z:site.z-2.15})<s.radius+(site.kind==='home'?4.4:3)))return true
  if(l.regions.some(g=>((g.kind==='city'||g.kind==='village')&&strokeDistance(s,g)<s.radius+3.6)||
    (g.kind==='lake'&&strokeDistance(s,g)<s.radius+g.radius*.96)))return true
  if(w.village.plots.some(p=>strokeDistance(s,p)<=s.radius+2.7)||w.divine.groves.some(p=>strokeDistance(s,p)<s.radius+1))return true
  if(QIMU_SPOTS.some(q=>strokeDistance(s,q)<s.radius+q.r+.6))return true
  if(l.sites.some(q=>q.id===TRIBE_CAMP_SITE&&strokeDistance(s,q)<s.radius+PALISADE_RADIUS+.6))return true
  return w.actors.some(a=>strokeDistance(s,a.spawn)<s.radius+.35)
}
export function brushError(w:World,l:Land,a:Brush){
  if(!sizeOK(a.radius)||!Number.isInteger(a.x*2)||!Number.isInteger(a.z*2))return '请对准半米格'
  const r=a.radius
  if(a.kind==='restore')return l.earth.some(e=>dist(e,a)<.01)?'':'请点选改过的地面'
  const e={kind:a.kind,x:a.x,z:a.z,radius:r}
  if(l.earth.length>=16)return '先恢复一处地貌'
  if(l.earth.some(o=>dist(e,o)<r+o.radius))return '请避开已有笔迹'
  if(sheltered(w,l,e))return '避开水岸、地标和住所'
  if(occupants(w).some(b=>dist(b,e)<r+.2||b.route.length&&dist(b.route.at(-1)!,e)<barrier(e)+.1)||
    w.goal&&dist(w.goal,e)<barrier(e)+.1)return '有人经过或正要前往'
  return ''
}
export function strokeError(w:World,l:Land,a:TerrainStroke){
  if(!a||typeof a!=='object'||!isStrokeKind(a.kind))return '未知地形神力'
  if(!strokeRadiusOK(a.radius))return '笔刷半径需为 1.5、2.5、4 或 6 米'
  if(!strokeStrengthOK(a.strength))return '笔刷强度需为 1–3 级'
  if(!Array.isArray(a.points)||!a.points.length)return '请按住左键拖动绘制'
  if(a.points.length>MAX_STROKE_POINTS)return '单笔过长，请分段绘制'
  for(const p of a.points){
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isInteger(p.x*2)||!Number.isInteger(p.z*2))return '请对准半米格'
    if(!insideWorld(p))return '请在谷地内绘制'
  }
  if(l.strokes.length>=MAX_STROKES)return '地貌笔迹已满，请先撤销或复原'
  if(l.strokes.reduce((n,s)=>n+s.points.length,0)+a.points.length>MAX_TOTAL_STROKE_POINTS)return '地貌笔迹过多，请先撤销或复原'
  if(strokeSheltered(w,l,a))return '避开河水、湖面、地标、聚落与住所'
  if(occupants(w).some(b=>strokeDistance(a,b)<a.radius+.25||b.route.length&&strokeDistance(a,b.route.at(-1)!)<a.radius+.1)||
    w.goal&&strokeDistance(a,w.goal)<a.radius+.1)return '有人经过或正要前往'
  return ''
}
export function terrainConnected(w:World,l:Land){
  const points=[...l.sites.slice(1),...w.village.plots.map(door),...w.actors.map(a=>a.spawn),
    ...occupants(w),...occupants(w).flatMap(a=>a.route.slice(-1)),...(w.goal?[w.goal]:[])]
  if(!points.every(p=>walkable(l,p.x,p.z)&&route(l,l.sites[0],p).length>0))return false
  if(!l.fordMask)return true
  const bare={...l,costs:l.costs.slice(),edges:l.edges.slice()}
  setFords(bare,0)
  return points.every(p=>!walkable(bare,p.x,p.z)||route(bare,bare.sites[0],p).length>0)
}
type Paths=ReturnType<typeof reroutePaths>
function reroutePaths(w:World,next:Land){
  if(!terrainConnected(w,next))return null
  const paths=occupants(w).map(b=>{
    const goal=b.route.at(-1)
    return {b,path:goal?route(next,b,goal):null}
  })
  if(paths.some(({path})=>path&&!path.length))return null
  return paths
}
function applyNext(w:World,l:Land,next:Land,paths:NonNullable<Paths>,undo?:TerrainUndo){
  l.earth=w.divine.terrain=next.earth
  l.strokes=w.divine.strokes=next.strokes
  l.costs=next.costs;l.edges=next.edges
  for(const {b,path} of paths)if(path)b.route=path
  if(undo){
    w.divine.undo.push(undo)
    if(w.divine.undo.length>32)w.divine.undo.shift()
  }
}
// 仅在点下时生成候选通行图。连通性与每条在途路线全部通过后再交付，不让失败的改地污染当前图。
export function sculpt(w:World,l:Land,a:Brush){
  const {x,z,kind,radius}=a
  const before=l.earth.map(cloneEarth)
  const earth=kind==='restore'?l.earth.filter(e=>dist(e,a)>.01).map(cloneEarth):[...l.earth.map(cloneEarth),{kind,x,z,radius}]
  const next={...l,earth,strokes:l.strokes,costs:l.costs.slice(),edges:l.edges.slice()}
  refreshLand(next,a)
  const paths=reroutePaths(w,next)
  if(!paths)return false
  applyNext(w,l,next,paths,{kind:'terrain',terrain:before})
  return true
}
export function sculptStroke(w:World,l:Land,a:TerrainStroke){
  const removed=a.kind==='erase'?l.earth.filter(e=>strokeDistance(a,e)<=a.radius+e.radius):[]
  const earth=removed.length?l.earth.filter(e=>!removed.includes(e)):l.earth
  const stroke=cloneStroke(a)
  const next={...l,earth,strokes:[...l.strokes,stroke],costs:l.costs.slice(),edges:l.edges.slice()}
  let box=strokeBox(stroke)
  for(const e of removed)box=union(box,boxOfEarth(e))
  refreshArea(next,box)
  const paths=reroutePaths(w,next)
  if(!paths)return false
  applyNext(w,l,next,paths,{kind:'stroke',removed:removed.map(cloneEarth)})
  return true
}
export function undoTerrain(w:World,l:Land){
  const step=w.divine.undo.at(-1)
  if(!step)return false
  let earth=l.earth,strokes=l.strokes,box:Bounds|undefined
  if(step.kind==='stroke'){
    if(!strokes.length)return false
    const popped=strokes[strokes.length-1]
    strokes=strokes.slice(0,-1)
    box=strokeBox(popped)
    if(step.removed.length){
      const added=step.removed.map(cloneEarth)
      earth=[...l.earth,...added]
      for(const e of added)box=union(box!,boxOfEarth(e))
    }
  }else{
    earth=step.terrain.map(cloneEarth)
    for(const e of [...l.earth,...earth])box=box?union(box,boxOfEarth(e)):boxOfEarth(e)
  }
  const next={...l,earth,strokes,costs:l.costs.slice(),edges:l.edges.slice()}
  if(box)refreshArea(next,box);else refreshLand(next)
  const paths=reroutePaths(w,next)
  if(!paths)return false
  applyNext(w,l,next,paths)
  w.divine.undo.pop()
  return true
}
function shapeEarth(e:Earth){
  return !!e&&Object.keys(e).length===4&&(e.kind==='hill'||e.kind==='pond'||e.kind==='path')&&
    sizeOK(e.radius)&&typeof e.x==='number'&&typeof e.z==='number'&&Number.isInteger(e.x*2)&&Number.isInteger(e.z*2)&&insideWorld(e)
}
function spaced(list:Earth[]){return list.every((e,i)=>list.slice(0,i).every(a=>dist(a,e)>=a.radius+e.radius))}
function shapeStroke(s:TerrainStroke){
  if(!s||Object.keys(s).length!==4||!isStrokeKind(s.kind)||!strokeRadiusOK(s.radius)||!strokeStrengthOK(s.strength)||
    !Array.isArray(s.points)||s.points.length<1||s.points.length>MAX_STROKE_POINTS)return false
  return s.points.every(p=>!!p&&Object.keys(p).length===2&&typeof p.x==='number'&&typeof p.z==='number'&&
    Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isInteger(p.x*2)&&Number.isInteger(p.z*2)&&insideWorld(p)&&
    p.x-s.radius>=WORLD.minX+.5&&p.x+s.radius<=WORLD.maxX-.5&&p.z-s.radius>=WORLD.minZ+.5&&p.z+s.radius<=WORLD.maxZ-.5)
}
export function syncEarth(l:Land,earth:Earth[],strokes:TerrainStroke[]=l.strokes??[]){
  if(l.earth===earth&&l.strokes===strokes)return
  if(!earth.length&&!strokes.length&&!l.earth?.length&&!l.strokes?.length){l.earth=earth;l.strokes=strokes;return}
  l.earth=earth;l.strokes=strokes
  refreshLand(l)
}
export function loadTerrain(w:World,l:Land){
  const list=w.divine.terrain
  if(!Array.isArray(list)||list.length>16||!list.every(shapeEarth)||!spaced(list)||list.some(e=>sheltered(w,l,e)))return false
  const strokes=w.divine.strokes
  if(!Array.isArray(strokes)||strokes.length>MAX_STROKES||!strokes.every(shapeStroke))return false
  if(strokes.reduce((n,s)=>n+s.points.length,0)>MAX_TOTAL_STROKE_POINTS)return false
  if(strokes.some(s=>strokeSheltered(w,l,s)))return false
  const undo=w.divine.undo
  if(!Array.isArray(undo)||undo.length>32)return false
  for(const step of undo){
    if(!step||typeof step!=='object')return false
    if(step.kind==='stroke'){
      if(Object.keys(step).length!==2||!Array.isArray(step.removed)||step.removed.length>16||
        !step.removed.every(shapeEarth)||!spaced(step.removed))return false
    }else if(step.kind==='terrain'){
      if(Object.keys(step).length!==2||!Array.isArray(step.terrain)||step.terrain.length>16||
        !step.terrain.every(shapeEarth)||!spaced(step.terrain))return false
    }else return false
  }
  syncEarth(l,list,strokes)
  return true
}
function rdp(points:Point[],eps:number){
  if(points.length<3)return points.slice()
  const keep=new Uint8Array(points.length)
  keep[0]=keep[points.length-1]=1
  const stack:[number,number][]=[[0,points.length-1]]
  while(stack.length){
    const [a,b]=stack.pop()!,start=points[a],end=points[b]
    let best=-1,index=-1
    for(let i=a+1;i<b;i++){
      const d=segDist(points[i],start,end)
      if(d>best){best=d;index=i}
    }
    if(best>eps){keep[index]=1;stack.push([a,index],[index,b])}
  }
  return points.filter((_,i)=>keep[i])
}
function simplify(points:Point[]){
  if(points.length<=MAX_STROKE_POINTS)return points
  let eps=.2,out=points
  while(out.length>MAX_STROKE_POINTS&&eps<8){out=rdp(points,eps);eps*=1.6}
  if(out.length<=MAX_STROKE_POINTS)return out
  const picked:Point[]=[]
  const step=(points.length-1)/(MAX_STROKE_POINTS-1)
  for(let i=0;i<MAX_STROKE_POINTS;i++){
    const p=points[Math.round(i*step)]
    if(!picked.length||dist(picked[picked.length-1],p)>.001)picked.push(p)
  }
  return picked
}
export function aimStroke(kind:StrokeKind,points:Point[],radius:number,strength:number):TerrainStroke{
  const snapped:Point[]=[]
  for(const p of points){
    const q={x:Math.round(p.x*2)/2,z:Math.round(p.z*2)/2}
    if(snapped.length&&dist(snapped[snapped.length-1],q)<.01)continue
    snapped.push(q)
  }
  return {kind,points:simplify(snapped),radius,strength}
}
