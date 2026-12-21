/** 区域活动长时模拟：固定步且不依赖渲染，检查外层发现、跨区活动、存档往返与性能。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,regionAt,walkable,KNOWN_CELLS} from '../src/living/map'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],duration=1800,known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land)
  const visited=new Set<string>()
  let firstOuter=0,bowAt=0,aliveOuterMin=Infinity,aliveOuterMax=0
  const start=Date.now()
  for(let i=0;i<duration*30;i++){
    step(w,land)
    if(w.hero.hp>0){
      const r=regionAt(land,w.hero)
      if(r&&r.kind!=='valley'){visited.add(r.kind);if(!firstOuter)firstOuter=w.time}
    }
    if(!bowAt&&w.bow)bowAt=w.time
    if(i%30===0){
      const alive=w.actors.slice(13).filter(a=>a.hp).length
      aliveOuterMin=Math.min(aliveOuterMin,alive);aliveOuterMax=Math.max(aliveOuterMax,alive)
    }
  }
  for(const a of w.actors)if(a.hp)assert.ok(walkable(land,a.x,a.z),'活物离开可行地面')
  const seenOuter=w.sites.slice(13).filter(s=>s.seen).length
  const surveyedOuter=w.mind.surveyed.filter(i=>i>=12).length
  assert.ok(bowAt>0&&firstOuter>bowAt,'应先取得星枝弓再踏出旧谷')
  assert.ok(seenOuter>=3,'外层地标发现不足: '+seenOuter)
  assert.ok(visited.size>=3,'外层活动区域不足: '+[...visited])
  assert.ok(surveyedOuter>=1,'未完成外层踏勘')
  assert.equal(w.actors.length,34)
  const raw=encode({w,known}),back=restore(raw)
  assert.deepEqual(back.w,w)
  assert.deepEqual(back.land.edges,land.edges)
  const row={seed,ms:Date.now()-start,bowAt:Math.round(bowAt),firstOuter:Math.round(firstOuter),visited:[...visited],seenOuter,
    outerSites:land.sites.slice(13).filter((_,i)=>w.sites[13+i].seen).map(s=>s.name),surveyed:w.mind.surveyed.length,
    completed:w.mind.completed,rank:w.rank,aliveActors:w.actors.filter(a=>a.hp).length,outerAlive:[aliveOuterMin,aliveOuterMax],bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/regions-soak.json',JSON.stringify(report,null,2))
console.log('region soak ok')
