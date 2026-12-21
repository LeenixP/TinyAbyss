import {barrier,dist,refreshLand,river,route,walkable,setFords,WORLD,type Earth,type Land,type Point} from './map'
import type {World} from './adventure'
import {door} from './village-types'

export type Brush=Point & {kind:Earth['kind']|'restore',radius:number}
export const brush=(s:string):s is Brush['kind']=>s==='hill'||s==='pond'||s==='path'||s==='restore'
export const sizeOK=(n:number)=>n===1.5||n===2
const occupants=(w:World)=>[w.village.npc,w.society.merchant,...[w.hero,...w.actors].filter(a=>a.hp)]
function sheltered(w:World,l:Land,e:Earth){
  const r=e.radius
  return e.x-r<WORLD.minX+.5||e.x+r>WORLD.maxX-.5||e.z-r<WORLD.minZ+.5||e.z+r>WORLD.maxZ-.5||
    Math.abs(e.x-river(l,e.z))<3.4+r||
    l.sites.some(s=>dist(e,s)<r+(s.kind==='home'||s.kind==='camp'||s.kind==='ruin'?2.6:1.45)||
      (s.kind==='home'||s.kind==='camp'||s.kind==='ruin')&&dist(e,{x:s.x,z:s.z-2.15})<r+(s.kind==='home'?4.4:3))||
    l.regions.some(g=>(g.kind==='city'||g.kind==='village')&&dist(e,g)<r+3.6)||
    w.village.plots.some(p=>dist(e,p)<=r+2.7)||w.divine.groves.some(p=>dist(e,p)<r+1)||
    w.actors.some(a=>dist(e,a.spawn)<barrier(e)+.35)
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
export function terrainConnected(w:World,l:Land){
  const points=[...l.sites.slice(1),...w.village.plots.map(door),...w.actors.map(a=>a.spawn),
    ...occupants(w),...occupants(w).flatMap(a=>a.route.slice(-1)),...(w.goal?[w.goal]:[])]
  if(!points.every(p=>walkable(l,p.x,p.z)&&route(l,l.sites[0],p).length>0))return false
  if(!l.fordMask)return true
  const bare={...l,costs:l.costs.slice(),edges:l.edges.slice()}
  setFords(bare,0)
  return points.every(p=>!walkable(bare,p.x,p.z)||route(bare,bare.sites[0],p).length>0)
}
// 仅在点下时生成候选通行图。连通性与每条在途路线全部通过后再交付，不让失败的改地污染当前图。
export function sculpt(w:World,l:Land,a:Brush){
  const {x,z,kind,radius}=a
  const earth=kind==='restore'?l.earth.filter(e=>dist(e,a)>.01):[...l.earth,{kind,x,z,radius}]
  const next={...l,earth,costs:l.costs.slice(),edges:l.edges.slice()}
  refreshLand(next,a)
  if(!terrainConnected(w,next))return false
  const paths=occupants(w).map(b=>{
    const goal=b.route.at(-1)
    return {b,path:goal?route(next,b,goal):null}
  })
  if(paths.some(({path})=>path&&!path.length))return false
  l.earth=w.divine.terrain=earth
  l.costs=next.costs;l.edges=next.edges
  for(const {b,path} of paths)if(path)b.route=path
  return true
}
export function syncEarth(l:Land,earth:Earth[]){
  if(l.earth===earth||!earth.length&&!l.earth.length)return
  l.earth=earth
  refreshLand(l)
}
export function loadTerrain(w:World,l:Land){
  const list=w.divine.terrain
  if(!Array.isArray(list)||list.length>16||list.some((e,i)=>!e||Object.keys(e).length!==4||
    !['pond','hill','path'].includes(e.kind)||!sizeOK(e.radius)||typeof e.x!=='number'||typeof e.z!=='number'||
    !Number.isInteger(e.x*2)||!Number.isInteger(e.z*2)||sheltered(w,l,e)||
    list.slice(0,i).some(a=>dist(a,e)<a.radius+e.radius)))return false
  syncEarth(l,list)
  return true
}
