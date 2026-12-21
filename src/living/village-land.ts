import {block,clearLine,dist,editedNear,ground,isWater,refreshLand,river,roadDistance,route,walkable,type Land,type Point} from './map'
import type {World} from './adventure'
import {door,type Kind,type Plot} from './village-types'

const radius=1.48
const clears=(p:Point,t:Point)=>dist(p,t)<2.05||dist(door(p),t)<1.4
const plotsByLand=new WeakMap<Land,{at:Point[],base:Pick<Land,'trees'|'rocks'|'obstacles'>}>()

// 只改派生图，不把树木清单和网格存两遍。回放与对照可以复用同一张 Land。
export function syncPlots(l:Land,plots:Plot[]){
  let cache=plotsByLand.get(l)
  if(!cache){
    if(!plots.length)return
    cache={at:[],base:{trees:l.trees,rocks:l.rocks,obstacles:l.obstacles}}
    plotsByLand.set(l,cache)
  }
  const {at,base}=cache
  let added=at.length
  for(let i=0;i<at.length;i++)if(!plots[i]||at[i].x!==plots[i].x||at[i].z!==plots[i].z){added=0;break}
  if(added===plots.length&&at.length===added)return
  // 初始索引与克隆分离，block 不会污染旧地形。
  if(!added){
    l.trees=base.trees;l.rocks=base.rocks
    l.obstacles=new Map(Array.from(base.obstacles,([k,v])=>[k,v.slice()]))
  }
  for(let i=added;i<plots.length;i++){
    const p=plots[i],keep=(t:Point)=>!clears(p,t)
    l.trees=l.trees.filter(keep);l.rocks=l.rocks.filter(keep)
    for(const [cell,discs] of l.obstacles)if(discs.some(d=>d.r<1&&!keep(d)))
      l.obstacles.set(cell,discs.filter(d=>d.r>=1||keep(d)))
    block(l,p,radius)
  }
  refreshLand(l,plots.length===added+1&&at.length===added?plots[added]:undefined)
  cache.at=plots.map(({x,z})=>({x,z}))
}
const slope=(l:Land,p:Point)=>{
  const h=[-1.15,0,1.15].flatMap(x=>[-1.15,0,1.15].map(z=>ground(l,p.x+x,p.z+z)))
  return Math.max(...h)-Math.min(...h)
}
// 未改地时保持原来的河道距离；出现药泉或深谷积水后，把最近的水源也计入麦田选址。
function waterDistance(l:Land,p:Point){
  let best=Math.abs(p.x-river(l,p.z))
  if(!(l.strokes?.length||l.earth.some(e=>e.kind==='pond')))return best
  const pond=(q:Point)=>l.earth.some(e=>e.kind==='pond'&&dist(e,q)<=e.radius)
  for(let ring=1;ring<=8;ring++){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,q={x:p.x+Math.cos(a)*ring,z:p.z+Math.sin(a)*ring}
      if(isWater(l,q.x,q.z)||pond(q)){const d=dist(p,q);if(d<best)best=d}
    }
  }
  return best
}
export function legalPlot(l:Land,p:Point,others:Point[]){
  const {x,z}=p,d=door(p)
  if(!Number.isInteger(x*2)||!Number.isInteger(z*2)||x< -20||x> -5||z< -8||z>12||
    Math.abs(x+14)<4.4&&Math.abs(z-1.85)<3.1||dist(p,{x:-15.45,z:4.59})<2.05||
    dist(p,{x:-12.56,z:4.92})<1.9||dist(d,{x:-14,z:1.85})<3.4||Math.abs(x-river(l,z))<3.7||editedNear(l,p)||
    others.some(q=>dist(p,q)<3.45||dist(door(q),p)<1.95||dist(q,d)<1.95))return false
  if(l.sites.some(s=>dist(p,s)<1.95||dist(p,{x:s.x+.69,z:s.z-.66})<2.25)||
    roadDistance(l,x,z)<1.78||slope(l,p)>.48||Math.abs(ground(l,x,z)-ground(l,d.x,d.z))>.32)return false
  return true
}
function occupied(w:World,p:Point){
  return [w.hero,w.society.merchant,w.village.npc,...w.actors,...w.actors.map(a=>a.spawn)].some(a=>dist(a,p)<1.85)
    ||!!w.goal&&dist(w.goal,p)<1.7||w.divine.groves.some(g=>dist(p,g)<2.5)
}
export function place(w:World,l:Land,kind:Kind):Plot|undefined{
  const home=l.sites[0],v=w.village,best:{p:Point,score:number}[]=[]
  const resources=l.sites.filter(s=>w.sites[s.id].seen&&(s.kind==='wood'||s.kind==='ore'))
  const house=v.plots.find(a=>a.kind==='house')??home
  const danger=w.actors.filter(a=>a.hp&&a.kind!=='deer'&&a.kind!=='guard'&&a.kind!=='neutral'&&dist(a,home)<7)
  for(let z=-8;z<=12;z+=.5)for(let x=-20;x<=-5;x+=.5){
    const p={x,z}
    if(!legalPlot(l,p,v.plots)||occupied(w,p))continue
    const fell=l.trees.filter(t=>clears(p,t)).length+l.rocks.filter(t=>clears(p,t)).length
    const risk=danger.reduce((n,a)=>n+Math.max(0,6-dist(a,p)),0)
    const margin=v.plots.reduce((n,q)=>n+Math.max(0,4.2-dist(q,p)),0)
    const freight=Math.min(12,...resources.map(s=>dist(s,p)))
    const market=kind==='market'?dist(p,{x:-11,z:6})*.56+roadDistance(l,x,z)*.63:0
    const score=market+dist(p,home)*.7+dist(house,p)*.28+fell*1.3+margin+slope(l,p)*5+
      risk*(kind==='tower'?-.5:1.4-w.mind.traits.courage/100)+
      (kind==='field'?waterDistance(l,p)*.8:freight*(kind==='store'?.48:.14))
    best.push({p,score})
  }
  const shortlist=best.sort((a,b)=>a.score-b.score).slice(0,12)
  for(const item of shortlist){
    const path=route(l,home,door(item.p))
    let from:Point=home
    for(const to of path){item.score+=dist(from,to)*.3;from=to}
  }
  for(const {p} of shortlist.sort((a,b)=>a.score-b.score)){
    const plot:Plot={...p,kind,level:0,stage:0,work:0,hp:100,uses:0,finished:0,usedAt:0,wood:0,ore:0}
    const all=[...v.plots,plot]
    syncPlots(l,all)
    const destinations=[...l.sites.slice(1),...all.map(door),w.hero,w.society.merchant,v.npc,
      ...w.actors.filter(a=>a.hp),...w.actors.map(a=>a.spawn)]
    if(!destinations.every(t=>walkable(l,t.x,t.z)&&route(l,home,t).length)){
      syncPlots(l,v.plots)
      continue
    }
    for(const a of [w.hero,...w.actors,v.npc,w.society.merchant]){
      const end=a.route.at(-1)
      if(end&&a.route.some((q,i)=>!clearLine(l,i?a.route[i-1]:a,q)))a.route=route(l,a,end)
    }
    v.plots.push(plot)
    return plot
  }
}
