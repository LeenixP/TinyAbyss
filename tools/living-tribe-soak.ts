/** 黑牙部落长时模拟：30 分钟固定步下检查采集、储备、补员、修复、非溃散与存档往返。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {aliveMembers} from '../src/living/tribe'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land)
  const start=Date.now()
  let minAlive=8,maxAlert=0
  for(let i=0;i<30*1800;i++){
    step(w,land)
    if(i%30===0){minAlive=Math.min(minAlive,aliveMembers(w).length);maxAlert=Math.max(maxAlert,w.tribe.alert)}
  }
  const alive=aliveMembers(w).length
  assert.equal(alive,8,'无人干扰下部落应能补回减员，实际 '+alive)
  assert.equal(w.tribe.collapsed,false)
  assert.ok(w.tribe.gathered>=120,'采集产出不足: '+w.tribe.gathered)
  assert.ok(w.tribe.repairs>=1,'应修缮过设施')
  assert.ok(w.tribe.facilities.hut>0&&w.tribe.facilities.store>0)
  for(const a of aliveMembers(w))assert.ok(walkable(land,a.x,a.z))
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,land.edges)
  const row={seed,ms:Date.now()-start,alive,minAlive,maxAlert:Math.round(maxAlert),food:w.tribe.food,wood:w.tribe.wood,ore:w.tribe.ore,
    facilities:w.tribe.facilities,gathered:w.tribe.gathered,repairs:w.tribe.repairs,spawned:w.tribe.spawned,deaths:w.tribe.deaths,repels:w.tribe.repels,
    bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/tribe-soak.json',JSON.stringify(report,null,2))
console.log('tribe soak ok')