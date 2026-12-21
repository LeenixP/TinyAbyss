/** 只经真实的施法路径编辑。每次变更检验路网和实体，穿插模拟、自动建设、重载。 */
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {cast,aimAt} from '../src/living/divine'
import {makeLand,route,walkable,refreshLand,clearLine,KNOWN_CELLS} from '../src/living/map'
import {restore,encode} from '../src/living/save'
import {door} from '../src/living/village-types'

const samples=[]
for(const seed of [42,7,123,2,987,99]){
  const land=makeLand(seed),w=createWorld(land),known=Array(KNOWN_CELLS).fill(0)
  const totals={seed,hill:0,path:0,pond:0,restore:0,rejected:0,checks:0,reachable:0,steps:0}
  let state=seed
  const next=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  assert.ok(cast(w,land,{kind:'creative',enabled:true}))
  for(let round=0;round<120;round++){
    const list=w.divine.terrain
    const kind=list.length>=10||list.length&&round%6===0?'restore':(['hill','pond','path'] as const)[round%3]
    const cursor=kind==='restore'?list[Math.floor(list.length*next())]:{x:next()*40-20,z:next()*24-12}
    const a=aimAt(w,land,kind,cursor,next()<.6?1.5:2)
    const revision=w.divine.revision
    if(cast(w,land,a)){
      totals[kind]++
      const clone=structuredClone(land)
      refreshLand(clone)
      assert.deepEqual(land.edges,clone.edges)
      assert.deepEqual(land.costs,clone.costs)
      for(const target of [...land.sites,...w.village.plots.map(door)]){
        assert.ok(route(land,w.hero.spawn,target).length)
        totals.reachable++
      }
    }else{
      assert.equal(revision,w.divine.revision)
      assert.equal(w.divine.terrain,list)
      totals.rejected++
    }
    for(let t=0;t<240;t++){
      step(w,land)
      totals.steps++
      for(const b of [w.hero,...w.actors,w.society.merchant,w.village.npc]){
        if('hp' in b&&!b.hp)continue
        assert.ok(walkable(land,b.x,b.z),seed+' / '+round+' / '+b.id)
        if(!t&&b.route.length)assert.ok(clearLine(land,b,b.route[0]))
      }
    }
    if(round%6===0){
      const copy=restore(encode({w,known}))
      assert.deepEqual(copy.land.edges,land.edges)
      assert.deepEqual(copy.land.costs,land.costs)
      assert.deepEqual(copy.w,w)
      totals.checks++
    }
  }
  assert.ok(totals.hill&&totals.path&&totals.pond&&totals.restore&&w.village.rested)
  samples.push(totals)
  console.log(totals)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/relief.json',JSON.stringify(samples,null,2))
