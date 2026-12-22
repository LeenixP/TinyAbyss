/** 黑牙部落长时模拟：30 分钟固定步下检查采集、储备、补员、维护、非溃散与存档往返；末尾另加 60 秒，让最后几秒阵亡的成员走完补员冷却。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {aliveMembers,tribeCaps,TRIBE_SLOTS} from '../src/living/tribe'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land)
  const start=Date.now()
  let minAlive=8,maxAlert=0,lastFac={...w.tribe.facilities},facilityEvents=0,missing=0,longest=0,longestCrisis=0,starved=false
  for(let i=0;i<30*1860;i++){
    const tb=w.tribe,spawnedBefore=tb.spawned
    const ready=()=>w.time>=tb.nextSpawn&&aliveMembers(w).length<TRIBE_SLOTS.length&&tb.facilities.hut>20&&tb.food>=5&&tb.wood>=4
    const wasReady=ready()
    step(w,land)
    // 冷却、营屋、食物与木材都齐备时必须当步补入；齐备却没补就是卡死。
    if(wasReady&&tb.spawned===spawnedBefore)assert.ok(!ready(),'补员条件齐备却没有补入')
    // 记录连续减员时长：补员要等冷却并消耗 5 份食物与 4 份木材，结束前几秒阵亡的成员可能尚未补回。
    // 断粮后成员会饿死，补齐要等采集重新攒够储备，这段单独计时。
    if(aliveMembers(w).length<8){
      missing++
      if(tb.food===0)starved=true
      if(starved)longestCrisis=Math.max(longestCrisis,missing);else longest=Math.max(longest,missing)
    }else{missing=0;starved=false}
    if(i%30===0){minAlive=Math.min(minAlive,aliveMembers(w).length);maxAlert=Math.max(maxAlert,w.tribe.alert)}
    if(Object.keys(w.tribe.facilities).some(k=>w.tribe.facilities[k as keyof typeof w.tribe.facilities]!==lastFac[k as keyof typeof lastFac]))facilityEvents++
    lastFac={...w.tribe.facilities}
  }
  const t=w.tribe,caps=tribeCaps(t)
  const alive=aliveMembers(w).length
  assert.ok(alive>=7,'无人干扰下部落不应长期减员，实际 '+alive)
  assert.ok(t.deaths-t.spawned<=2,'结束时不应有超过两名成员等待补员')
  assert.ok(longest<=150*30,'减员应在 150 秒内补回，最长等待 '+(longest/30).toFixed(0)+' 秒')
  assert.ok(longestCrisis<=600*30,'断粮危机中的减员应在 600 秒内补回，最长等待 '+(longestCrisis/30).toFixed(0)+' 秒')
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
  const row={seed,ms:Date.now()-start,alive,minAlive,wait:Math.round(longest/30),crisisWait:Math.round(longestCrisis/30),maxAlert:Math.round(maxAlert),food:t.food,wood:t.wood,ore:t.ore,caps,
    facilities:t.facilities,facilityEvents,gathered:t.gathered,repairs:t.repairs,spawned:t.spawned,deaths:t.deaths,repels:t.repels,
    bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/tribe-soak.json',JSON.stringify(report,null,2))
console.log('tribe soak ok')
