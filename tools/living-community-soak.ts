/** 松灯谷 S06 聚合长测：旧谷、望河城、栖木集与黑牙部落 30 分钟联动、行为稳定与存档往返；末尾另加 60 秒等待部落补员。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {cityCaps,relationBetween} from '../src/living/city'
import {aliveMembers,tribeCaps,TRIBE_SLOTS} from '../src/living/tribe'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report:any[]=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land),v=w.village,n=v.npc,c=w.city,t=w.tribe
  const start=Date.now()
  let lastIntent=n.intent,intentChanges=0,lastCit=c.citizens,citizenLog:{time:number,citizens:number}[]=[],qimuMax=c.qimu.goods
  let missing=0,longest=0,longestCrisis=0,starved=false
  for(let i=0;i<30*1860;i++){
    const spawnedBefore=t.spawned
    const ready=()=>w.time>=t.nextSpawn&&aliveMembers(w).length<TRIBE_SLOTS.length&&t.facilities.hut>20&&t.food>=5&&t.wood>=4
    const wasReady=ready()
    step(w,land)
    // 冷却、营屋、食物与木材都齐备时必须当步补入；齐备却没补就是卡死。
    if(wasReady&&t.spawned===spawnedBefore)assert.ok(!ready(),'补员条件齐备却没有补入')
    // 记录连续减员时长：补员要等冷却并消耗储备，结束前几秒阵亡的成员可能尚未补回。断粮后的恢复单独计时。
    if(aliveMembers(w).length<8){
      missing++
      if(t.food===0)starved=true
      if(starved)longestCrisis=Math.max(longestCrisis,missing);else longest=Math.max(longest,missing)
    }else{missing=0;starved=false}
    if(n.intent!==lastIntent){intentChanges++;lastIntent=n.intent}
    if(c.citizens!==lastCit){citizenLog.push({time:+w.time.toFixed(0),citizens:c.citizens});lastCit=c.citizens}
    qimuMax=Math.max(qimuMax,c.qimu.goods)
  }
  const caps=cityCaps(c),tcaps=tribeCaps(t),alive=aliveMembers(w).length
  assert.ok(intentChanges<1500,'禾音意图切换仍过多: '+intentChanges)
  assert.ok(n.harvests>0&&n.parcels>0&&n.wood<=2,'禾音生产循环异常')
  assert.ok(v.raised>=2&&v.plots.some(p=>p.kind==='field'&&p.uses>0),'家园扩建与设施使用不足')
  assert.ok(w.trips>=2&&w.kills>0&&w.mind.completed>=8,'洛安长期目标推进不足')
  assert.ok(c.citizens>=7&&c.citizens<=8&&citizenLog.length>0,'望河城人口应随修缮增长: '+c.citizens)
  assert.ok(c.repairs>=5,'望河城设施缺少维护: '+c.repairs)
  assert.ok(c.qimu.goods<=16&&qimuMax<=16,'栖木集货物积压: '+qimuMax)
  assert.ok(c.coins>0,'望河城金币断流')
  assert.ok(c.trades>=10&&c.deliveries>=50,'望河城贸易与入库不足')
  assert.ok(c.aids>0&&c.escorts>0&&c.incidents>0,'望河城互助/护送/冲突记录不足')
  const valleyCity=relationBetween(w,'valley','city')
  assert.ok(valleyCity==='neutral'||valleyCity==='friendly','洛安与望河城关系异常: '+valleyCity)
  if(valleyCity==='friendly')assert.ok(c.relationEvents.some(e=>e.key==='valley-city'&&e.to==='friendly'&&e.reason.length>0))
  assert.equal(relationBetween(w,'city','tribe'),'hostile')
  assert.equal(relationBetween(w,'city','free'),'friendly')
  assert.ok(alive>=7,'黑牙部落不应长期减员，实际 '+alive)
  assert.ok(t.deaths-t.spawned<=2,'结束时不应有超过两名成员等待补员')
  assert.ok(longest<=150*30,'减员应在 150 秒内补回，最长等待 '+(longest/30).toFixed(0)+' 秒')
  assert.ok(longestCrisis<=600*30,'断粮危机中的减员应在 600 秒内补回，最长等待 '+(longestCrisis/30).toFixed(0)+' 秒')
  assert.equal(t.collapsed,false)
  assert.ok(t.gathered>=120&&t.repairs>=5,'黑牙部落采集或维护不足: '+t.gathered+'/'+t.repairs)
  assert.ok(t.food<=tcaps.food&&t.wood<=tcaps.wood&&t.ore<=tcaps.ore,'黑牙储备超过上限')
  assert.ok(c.food<=caps.food&&c.wood<=caps.wood&&c.ore<=caps.ore,'望河城储备超过上限')
  for(const a of [w.hero,...w.actors])if(a.hp)assert.ok(walkable(land,a.x,a.z),'角色离开可行地面')
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,land.edges)
  assert.deepEqual(copy.land.costs,land.costs)
  const row={seed,ms:Date.now()-start,
    village:{intentChanges,harvests:n.harvests,parcels:n.parcels,exchanges:n.exchanges,helps:n.helps,bread:n.bread,coins:n.coins,raised:v.raised,plots:v.plots.map(p=>({kind:p.kind,level:p.level,uses:p.uses}))},
    hero:{trips:w.trips,kills:w.kills,completed:w.mind.completed,surveyed:w.mind.surveyed.length,beacon:w.society.built.beacon,stars:w.mind.stars,plotsUsed:v.plots.reduce((a,p)=>a+p.uses,0)},
    city:{citizens:c.citizens,citizenLog,guards:w.actors.filter(a=>a.kind==='guard'&&a.hp>0).length,neutrals:w.actors.filter(a=>a.kind==='neutral'&&a.hp>0).length,
      trades:c.trades,deliveries:c.deliveries,aids:c.aids,escorts:c.escorts,incidents:c.incidents,repairs:c.repairs,coins:c.coins,qimuMax,qimuGoods:c.qimu.goods,valleyCity,facilities:c.facilities},
    tribe:{alive,wait:Math.round(longest/30),crisisWait:Math.round(longestCrisis/30),gathered:t.gathered,repairs:t.repairs,spawned:t.spawned,deaths:t.deaths,food:t.food,wood:t.wood,ore:t.ore,facilities:t.facilities},
    bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify({seed,citizens:c.citizens,citizenLog,intentChanges,harvests:n.harvests,parcels:n.parcels,raised:v.raised,beacon:w.society.built.beacon,tribeGathered:t.gathered,tribeRepairs:t.repairs,valleyCity}))
  report.push(row)
}
const growth=report.map(r=>r.city.citizenLog.map((e:{time:number,citizens:number})=>e.citizens+'@'+e.time).join('>'))
assert.ok(new Set(growth).size>1,'不同种子的聚落成长路线应有差异: '+growth.join(' | '))
assert.equal(new Set(report.map(r=>r.tribe.food+'/'+r.tribe.wood+'/'+r.tribe.ore)).size,3,'部落储备应随种子变化')
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/community-soak.json',JSON.stringify(report,null,2))
console.log('community soak ok')
