/** 黑牙部落长时模拟：30 分钟固定步下检查采集、储备、补员、维护、非溃散与存档往返。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {aliveMembers,tribeCaps} from '../src/living/tribe'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land)
  const start=Date.now()
  let minAlive=8,maxAlert=0,lastFac={...w.tribe.facilities},facilityEvents=0
  for(let i=0;i<30*1800;i++){
    step(w,land)
    if(i%30===0){minAlive=Math.min(minAlive,aliveMembers(w).length);maxAlert=Math.max(maxAlert,w.tribe.alert)}
    if(Object.keys(w.tribe.facilities).some(k=>w.tribe.facilities[k as keyof typeof w.tribe.facilities]!==lastFac[k as keyof typeof lastFac]))facilityEvents++
    lastFac={...w.tribe.facilities}
  }
  const t=w.tribe,caps=tribeCaps(t)
  const alive=aliveMembers(w).length
  assert.equal(alive,8,'无人干扰下部落应能补回减员，实际 '+alive)
  assert.equal(t.collapsed,false)
  assert.ok(t.gathered>=120,'有效采集产出不足: '+t.gathered)
  assert.ok(t.repairs>=5,'应持续维护营地设施: '+t.repairs)
  assert.ok(t.facilities.hut>0&&t.facilities.store>0)
  assert.ok(facilityEvents>0,'营地设施应随损耗与修缮变化')
  assert.ok(t.food<=caps.food&&t.wood<=caps.wood&&t.ore<=caps.ore,'储备不得超过上限')
  for(const a of aliveMembers(w))assert.ok(walkable(land,a.x,a.z))
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,land.edges)
  const row={seed,ms:Date.now()-start,alive,minAlive,maxAlert:Math.round(maxAlert),food:t.food,wood:t.wood,ore:t.ore,caps,
    facilities:t.facilities,facilityEvents,gathered:t.gathered,repairs:t.repairs,spawned:t.spawned,deaths:t.deaths,repels:t.repels,
    bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/tribe-soak.json',JSON.stringify(report,null,2))
console.log('tribe soak ok')
