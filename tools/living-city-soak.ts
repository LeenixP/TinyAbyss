/** 望河城与七类中立单位三十分钟长测：经济、人口成长、设施维护、关系、人员与存档稳定性。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {relationBetween} from '../src/living/city'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land),start=Date.now(),c=w.city
  let lastCit=c.citizens,lastFac={...c.facilities},facilityEvents=0,minCoins=c.coins,qimuMax=c.qimu.goods
  const citizenLog:{time:number,citizens:number}[]=[]
  for(let i=0;i<30*1800;i++){
    step(w,land)
    if(c.citizens!==lastCit){citizenLog.push({time:+w.time.toFixed(0),citizens:c.citizens});lastCit=c.citizens}
    if(Object.keys(c.facilities).some(k=>c.facilities[k as keyof typeof c.facilities]!==lastFac[k as keyof typeof lastFac]))facilityEvents++
    lastFac={...c.facilities}
    minCoins=Math.min(minCoins,c.coins);qimuMax=Math.max(qimuMax,c.qimu.goods)
  }
  const guards=w.actors.filter(a=>a.kind==='guard'&&a.hp>0).length
  const neutrals=w.actors.filter(a=>a.kind==='neutral'&&a.hp>0).length
  assert.ok(c.citizens>=7,'城市应随修缮添新住户，实际人口: '+c.citizens)
  assert.ok(c.citizens<=8&&citizenLog.length>0,'人口成长应有记录: '+JSON.stringify(citizenLog))
  assert.ok(guards>=2,'城卫不应大量流失，实际 '+guards)
  if(guards<3)assert.ok(c.nextGuard>w.time||c.food<4||c.coins<2||c.facilities.keep<=20,'减员城卫应处于补员冷却或等待资源')
  assert.ok(guards+neutrals>=8,'城市与中立人员不应大量消失，实际 '+(guards+neutrals))
  assert.ok(c.trades>=10,'长途交易不足: '+c.trades)
  assert.ok(c.deliveries>=50,'城内入库不足: '+c.deliveries)
  assert.ok(c.escorts>=5&&c.incidents>=1,'应有真实护送与遭遇')
  assert.ok(c.repairs>=5,'工匠应持续修缮设施: '+c.repairs)
  assert.ok(c.qimu.goods<=16,'栖木集货物不应无限积压: '+c.qimu.goods)
  assert.ok(c.coins>0,'市场与商路应维持城市金币: '+c.coins)
  assert.ok(facilityEvents>0,'设施耐久应随风雨与修缮变化')
  assert.ok(c.facilities.wall>0&&c.facilities.gate>0&&c.facilities.keep>0)
  const valleyCity=relationBetween(w,'valley','city')
  assert.ok(valleyCity==='neutral'||valleyCity==='friendly','洛安与望河城关系异常: '+valleyCity)
  if(valleyCity==='friendly')assert.ok(c.relationEvents.some(e=>e.key==='valley-city'&&e.to==='friendly'&&e.reason.length>0),'友好关系应有事件依据')
  assert.equal(relationBetween(w,'city','tribe'),'hostile')
  assert.equal(relationBetween(w,'city','free'),'friendly')
  for(const a of w.actors.slice(34))if(a.hp)assert.ok(walkable(land,a.x,a.z),'城市角色离开可行地面')
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,land.edges)
  const row={seed,ms:Date.now()-start,citizens:c.citizens,citizenLog,guards,neutrals,trades:c.trades,deliveries:c.deliveries,aids:c.aids,escorts:c.escorts,
    migrations:c.migrations,incidents:c.incidents,repairs:c.repairs,facilityEvents,food:c.food,wood:c.wood,ore:c.ore,goods:c.goods,coins:c.coins,minCoins,
    qimu:c.qimu,qimuMax,facilities:c.facilities,valleyCity,bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/city-soak.json',JSON.stringify(report,null,2))
console.log('city soak ok')
