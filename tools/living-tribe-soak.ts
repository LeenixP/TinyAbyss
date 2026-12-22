/** 黑牙部落长时模拟：30 分钟固定步下检查采集、储备、补员、维护、非溃散与存档往返；末尾另加 60 秒，让最后几秒阵亡的成员走完补员冷却。 */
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
  let minAlive=8,maxAlert=0,lastFac={...w.tribe.facilities},facilityEvents=0,missing=0,longest=0
  for(let i=0;i<30*1860;i++){
    step(w,land)
    // 记录连续减员时长：补员要等冷却并消耗 5 份食物与 4 份木材，结束前几秒阵亡的成员可能尚未补回。
    if(aliveMembers(w).length<8){missing++;longest=Math.max(longest,missing)}else missing=0
    if(i%30===0){minAlive=Math.min(minAlive,aliveMembers(w).length);maxAlert=Math.max(maxAlert,w.tribe.alert)}
    if(Object.keys(w.tribe.facilities).some(k=>w.tribe.facilities[k as keyof typeof w.tribe.facilities]!==lastFac[k as keyof typeof lastFac]))facilityEvents++
    lastFac={...w.tribe.facilities}
  }
  const t=w.tribe,caps=tribeCaps(t)
  const alive=aliveMembers(w).length
  assert.ok(alive>=7,'无人干扰下部落不应长期减员，实际 '+alive)
  assert.ok(t.deaths-t.spawned<=2,'结束时不应有超过两名成员等待补员')
  assert.ok(longest<=150*30,'减员应在 150 秒内补回，最长等待 '+(longest/30).toFixed(0)+' 秒')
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
