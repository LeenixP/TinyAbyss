import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {cast} from '../src/living/divine'
import {makeLand,dist,walkable,route,KNOWN_CELLS,CITY_OBSTACLES,type Point} from '../src/living/map'
import {encode,restore} from '../src/living/save'
import {CITY_FACILITIES,CITY_FACILITY_NAMES,CITY_CENTER,CITY_WALL_RADIUS,GUARD_SLOTS,NEUTRAL_SLOTS,cityPoint,cityFacilityPoint,cityCaps,damageCity,relationBetween,changeRelation,bumpFavor,qimuPoint} from '../src/living/city'

const known=Array(KNOWN_CELLS).fill(0)
const actor=(w:any,id:number)=>w.actors.find((a:any)=>a.id===id)!

test('望河城有固定守卫与七类中立单位、城墙阻挡且只经城门入城，十一版存档往返与旧档迁移有效',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.equal(w.actors.length,44)
  for(const s of [...GUARD_SLOTS,...NEUTRAL_SLOTS]){
    const a=actor(w,s.id)
    assert.ok(a&&a.hp>0,s.id+' 应有角色')
    assert.ok(walkable(l,a.x,a.z),s.id+' 出生点应可通行')
  }
  assert.equal(w.actors.find(a=>a.id===35)!.kind,'guard')
  assert.equal(w.actors.find(a=>a.id===38)!.kind,'neutral')
  assert.equal(new Set(NEUTRAL_SLOTS.map(s=>s.role)).size,7)
  assert.ok(CITY_FACILITIES.every(k=>w.city.facilities[k]>0))
  assert.equal(w.city.citizens,6)
  assert.equal(relationBetween(w,'valley','city'),'neutral')
  assert.equal(relationBetween(w,'valley','tribe'),'hostile')
  assert.equal(relationBetween(w,'city','tribe'),'hostile')
  assert.equal(relationBetween(w,'city','free'),'friendly')
  assert.equal(relationBetween(w,'valley','free'),'neutral')
  // 城墙阻挡，城门可通行，城内踏勘点可达
  const c=cityPoint()
  assert.equal(walkable(l,c.x,c.z),true,'城心应可站立')
  const facilityPoints=(['gate','tower','houses','granary','workshop','market','keep'] as const).map(k=>cityFacilityPoint(k))
  for(const [dx,dz,r] of CITY_OBSTACLES){
    const p={x:CITY_CENTER.x+dx,z:CITY_CENTER.z+dz}
    assert.ok(facilityPoints.some(f=>dist(f,p)<=r+.8),'建筑占地应与设施落点一致')
    assert.ok(dist(c,p)>r+.5,'城心应与建筑保持距离')
  }
  const west={x:c.x-CITY_WALL_RADIUS,z:c.z},north={x:c.x,z:c.z+CITY_WALL_RADIUS}
  assert.equal(walkable(l,north.x,north.z),false,'城墙应阻挡')
  assert.equal(walkable(l,west.x,west.z),true,'城门应可通行')
  const path=route(l,l.sites[0],c)
  assert.ok(path.length>0&&dist(path.at(-1)!,c)<.01)
  assert.ok(path.some(p=>dist(p,west)<2.2),'跨区进城应经过城门')
  const raw=encode({w,known}),parsed=JSON.parse(raw)
  assert.equal(parsed.version,11)
  const copy=restore(raw)
  assert.deepEqual(copy.w,w)
  const legacy=JSON.parse(raw)
  legacy.version=10
  legacy.w.actors=legacy.w.actors.slice(0,34)
  delete legacy.w.city
  const migrated=restore(JSON.stringify(legacy))
  assert.equal(migrated.w.actors.length,44)
  assert.deepEqual(migrated.w.actors.slice(0,34),w.actors.slice(0,34))
  assert.equal(migrated.w.city.citizens,w.city.citizens)
  for(const patch of [
    (x:any)=>x.food=-1,
    (x:any)=>x.facilities.gate=101,
    (x:any)=>x.relations['valley-city']='cold',
    (x:any)=>x.people.pop(),
    (x:any)=>x.people[0].hunger=101,
    (x:any)=>x.people[0].carry=-1,
    (x:any)=>x.citizens=99,
    (x:any)=>x.alert=101
  ]){
    const bad=JSON.parse(raw);patch(bad.w.city)
    assert.throws(()=>restore(JSON.stringify(bad)))
  }
  assert.equal(CITY_FACILITY_NAMES.gate,'城门')
})

test('城市按时进食与生产，商人往返望河城和栖木集交易，七类中立单位有自主活动且可存档',()=>{
  const l=makeLand(42),w=createWorld(l)
  const start={goods:w.city.goods,coins:w.city.coins,qimuFood:w.city.qimu.food,trades:w.city.trades}
  const moves=NEUTRAL_SLOTS.map(s=>({id:s.id,p:Point2(actor(w,s.id))}))
  for(let i=0;i<30*240;i++)step(w,l)
  assert.equal(w.city.citizens,6,'正常供给时人口应稳定')
  assert.ok(w.city.food>0&&w.city.migrations>=0)
  assert.ok(w.city.trades>=1,'行商应完成真实交易，实际 '+w.city.trades)
  assert.ok(w.city.deliveries>=2,'农人/矿工/工匠/猎人应把产出送进城，实际 '+w.city.deliveries)
  assert.ok(w.city.goods>start.goods||w.city.coins>start.coins||w.city.qimu.food!==start.qimuFood)
  assert.ok(w.city.qimu.goods>=2)
  for(const s of NEUTRAL_SLOTS){
    const a=actor(w,s.id)
    assert.ok(a.hp>0,s.id+' 不应无故死亡')
    assert.ok(walkable(l,a.x,a.z),s.id+' 离开可行地面')
  }
  const moved=moves.filter(m=>dist(actor(w,m.id),m.p)>.8).length
  assert.ok(moved>=4,'至少四类中立单位应离开出生点活动，实际 '+moved)
  const copy=restore(encode({w,known}))
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,l.edges)
})

test('神力破坏城门触发关系恶化与警戒，工匠消耗材料修复，断粮会让居民迁往栖木集',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const gate=cityFacilityPoint('gate'),before=w.city.facilities.gate
  assert.ok(cast(w,l,{kind:'bolt',x:gate.x,z:gate.z}))
  for(let i=0;i<30;i++)step(w,l)
  assert.ok(w.city.facilities.gate<before,'落雷应破坏城门')
  assert.equal(relationBetween(w,'valley','city'),'hostile')
  assert.ok(w.city.relationEvents.some(e=>e.key==='valley-city'&&e.to==='hostile'&&e.reason.length>0))
  assert.ok(w.city.alert>0&&w.city.alarmUntil>w.time)
  assert.ok(w.log.some(e=>e.text.includes('望河城')||e.text.includes('关系')))
  // 工匠修复受损设施
  const l2=makeLand(42),w2=createWorld(l2)
  w2.city.facilities.gate=40;w2.city.food=24
  const artisan=actor(w2,44)
  for(let i=0;i<30*80;i++)step(w2,l2)
  assert.ok(w2.city.repairs>0&&w2.city.facilities.gate>40,'工匠应消耗材料修复设施')
  assert.ok(dist(artisan,cityFacilityPoint('gate'))<8||artisan.hp>0)
  // 断粮导致居民迁居
  const l3=makeLand(42),w3=createWorld(l3)
  w3.city.food=0;w3.city.nextMeal=0
  const homesBefore=w3.city.people.filter(p=>p.home==='city').length
  step(w3,l3)
  assert.ok(w3.city.migrations>0,'断粮应触发迁居')
  assert.ok(w3.city.people.filter(p=>p.home==='city').length<homesBefore)
  assert.ok(w3.city.citizens<6)
  assert.ok(w3.log.some(e=>e.text.includes('口粮')||e.text.includes('迁')))
})

test('中立单位会护送、互助、避险与遭遇战，黑牙袭击或洛安援手带来明确关系变化',()=>{
  const l=makeLand(42),w=createWorld(l),c=cityPoint()
  const trader=actor(w,38),adventurer=actor(w,39),hunter=actor(w,40),farmer=actor(w,41)
  const p=w.city.people.find(x=>x.id===38)!
  p.carry=2;p.carryKind='goods'
  Object.assign(trader,{x:c.x-3.5,z:c.z+.3,action:'idle',route:[],target:-1,since:w.time,nextAt:w.time})
  Object.assign(adventurer,{x:trader.x+1.1,z:trader.z+.3,action:'idle',route:[],target:-1,since:w.time,nextAt:w.time})
  for(let i=0;i<4;i++)step(w,l)
  assert.ok(w.city.escortUntil>w.time,'冒险者应护送携带货物的行商')
  assert.ok(w.city.escorts>0)
  // 狼靠近商队，战斗职业应接战
  const wolf=actor(w,22)
  Object.assign(wolf,{x:trader.x+2.6,z:trader.z+.8,hp:wolf.maxHp,action:'idle',route:[],target:-1,since:w.time,nextAt:w.time})
  for(let i=0;i<30*5;i++)step(w,l)
  assert.ok(wolf.hp<wolf.maxHp||w.city.incidents>0,'遭遇战应造成真实伤害或事件')
  // 互助：猎人受伤，附近农人用城内口粮包扎
  Object.assign(wolf,{hp:0,action:'down',route:[],target:-1,respawnAt:1e9})
  const fPos=cityFacilityPoint('fields')
  Object.assign(farmer,{x:fPos.x,z:fPos.z,action:'idle',route:[],target:-1,since:w.time,nextAt:0})
  Object.assign(hunter,{x:fPos.x+1,z:fPos.z+.2,hp:10,action:'idle',route:[],target:-1,since:w.time,nextAt:0})
  w.city.food=12
  for(let i=0;i<12;i++)step(w,l)
  assert.ok(hunter.hp>10&&w.city.aids>0,'临近同伴应消耗口粮互助疗伤')
  // 非战斗职业遇险会撤向城门/城内并提高恐惧
  const t2=w.city.people.find(x=>x.id===38)!
  Object.assign(trader,{x:c.x-7,z:c.z,action:'idle',route:[],target:-1,since:w.time,nextAt:0})
  const danger=actor(w,20)
  Object.assign(danger,{x:trader.x+.8,z:trader.z+.5,hp:danger.maxHp,action:'idle',route:[],target:-1,since:w.time,nextAt:w.time})
  const d0=dist(trader,c),fear0=t2.fear
  for(let i=0;i<30*3;i++)step(w,l)
  assert.ok(t2.fear>fear0||dist(trader,c)<d0-.3,'行商应察觉到危险并避险')
  assert.ok(relationBetween(w,'city','free')==='friendly')
})

test('洛安在城郊击退敌人会积累好感并建立友好关系，扶持与敌意均有事件依据',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const w1=actor(w,20),w2=actor(w,22)
  Object.assign(w1,{x:41,z:13,hp:w1.maxHp,action:'idle',route:[],target:-1})
  Object.assign(w2,{x:41,z:15,hp:w2.maxHp,action:'idle',route:[],target:-1})
  assert.ok(cast(w,l,{kind:'bolt',x:41,z:13}))
  for(let i=0;i<30;i++)step(w,l)
  assert.ok(w1.hp===0||w2.hp===0,'落雷应击倒城外威胁')
  for(let i=0;i<35;i++)step(w,l)
  const w3=actor(w,16)
  Object.assign(w3,{x:41,z:15,hp:w3.maxHp,action:'idle',route:[],target:-1,nextAt:0})
  assert.ok(cast(w,l,{kind:'bolt',x:41,z:15}))
  for(let i=0;i<30;i++)step(w,l)
  assert.equal(relationBetween(w,'valley','city'),'friendly')
  assert.equal(relationBetween(w,'valley','free'),'friendly')
  assert.ok(w.city.relationEvents.filter(e=>e.to==='friendly').length>=2)
  assert.ok(w.city.favor.city>=2&&w.city.favor.free>=2)
})
function Point2(a:{x:number,z:number}){return {x:a.x,z:a.z}}
