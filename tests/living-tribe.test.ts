import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step,LEGACY_ACTOR_COUNT} from '../src/living/adventure'
import {makeLand,dist,walkable,KNOWN_CELLS} from '../src/living/map'
import {cast} from '../src/living/divine'
import {encode,restore} from '../src/living/save'
import {TRIBE_SLOTS,TRIBE_CAMP_SITE,tribeRoleOf,tribeRoleName,aliveMembers,tribeCaps,damageTribe,facilityPoint,campPoint} from '../src/living/tribe'

const known=Array(KNOWN_CELLS).fill(0)

test('黑牙部落由八名固定职业成员组成，可随十一版存档往返并从九版旧档补员',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.equal(TRIBE_CAMP_SITE,17)
  assert.equal(LEGACY_ACTOR_COUNT,13)
  assert.equal(w.actors.length,44)
  const members=aliveMembers(w)
  assert.equal(members.length,8)
  const roles=new Set(members.map(a=>tribeRoleOf(a.id)))
  for(const role of ['chief','warrior','archer','gatherer','patroller'])assert.ok(roles.has(role as any),'缺少职业 '+role)
  for(const slot of TRIBE_SLOTS){
    const a=w.actors.find(x=>x.id===slot.id)
    assert.ok(a&&a.hp>0,'缺员 '+slot.id)
    assert.equal(tribeRoleOf(slot.id),slot.role)
    assert.match(tribeRoleName(slot.id),/黑牙/)
  }
  assert.equal(new Set(TRIBE_SLOTS.map(s=>s.id)).size,8)
  assert.ok(w.tribe.food>0&&w.tribe.facilities.hut>0&&!w.tribe.collapsed)
  const raw=encode({w,known}),parsed=JSON.parse(raw)
  assert.equal(parsed.version,11)
  const copy=restore(raw)
  assert.deepEqual(copy.w,w)
  const legacy=JSON.parse(raw)
  legacy.version=9
  legacy.w.actors=legacy.w.actors.slice(0,28)
  delete legacy.w.tribe
  const migrated=restore(JSON.stringify(legacy))
  assert.equal(migrated.w.actors.length,44)
  assert.deepEqual(migrated.w.actors.slice(0,28),w.actors.slice(0,28))
  assert.equal(migrated.w.tribe.collapsed,false)
  assert.equal(migrated.w.tribe.site,17)
  assert.equal(aliveMembers(migrated.w).length,8)
  for(const patch of [
    (t:any)=>t.food=-1,
    (t:any)=>t.facilities.hut=101,
    (t:any)=>t.site=1,
    (t:any)=>t.collapsed='no',
    (t:any)=>t.alert=101,
    (t:any)=>t.threatX=999,
    (t:any)=>t.nextMeal=-1,
    (t:any)=>{delete t.facilities.watch}
  ]){
    const bad=JSON.parse(raw);patch(bad.w.tribe)
    assert.throws(()=>restore(JSON.stringify(bad)))
  }
  const badCarry=JSON.parse(raw)
  badCarry.w.actors.find((a:any)=>a.id===33).carry='gold'
  assert.throws(()=>restore(JSON.stringify(badCarry)))
})

test('采集者往返营地搬运食物木矿，按时进食并在无人干扰时维持部落',()=>{
  const l=makeLand(42),w=createWorld(l)
  const firstGatherer=aliveMembers(w).find(a=>tribeRoleOf(a.id)==='gatherer')!
  const start={x:firstGatherer.x,z:firstGatherer.z}
  let moved=false
  for(let i=0;i<30*180;i++){
    step(w,l)
    if(dist(firstGatherer,start)>1||firstGatherer.carry)moved=true
  }
  assert.ok(moved,'采集者应离营往返')
  assert.ok(w.tribe.gathered>=4,'应有真实入库产出，实际 '+w.tribe.gathered)
  assert.ok(w.tribe.wood>4||w.tribe.ore>4,'应带回木材或矿石')
  assert.equal(aliveMembers(w).length,8,'无人干扰时不应无故减员')
  assert.equal(w.tribe.collapsed,false)
  assert.equal(w.tribe.deaths,0)
  assert.ok(w.tribe.food>0,'应按时进食并有存粮')
  const copy=restore(encode({w,known}))
  assert.deepEqual(copy.w,w)
  for(const a of w.actors)if(a.hp)assert.ok(walkable(l,a.x,a.z))
})

test('入侵者触发号角与多人支援，伤员撤营疗伤后归队',()=>{
  const l=makeLand(42),w=createWorld(l),camp=campPoint(l)
  const wolf=w.actors.find(a=>a.kind==='wolf'&&a.id>LEGACY_ACTOR_COUNT)!
  Object.assign(wolf,{x:camp.x-4.5,z:camp.z+1.5,hp:wolf.maxHp,action:'idle',target:-1,route:[],since:w.time,nextAt:w.time})
  assert.ok(walkable(l,wolf.x,wolf.z))
  let responders=0
  for(let i=0;i<30*7;i++){
    step(w,l)
    responders=Math.max(responders,aliveMembers(w).filter(a=>a.target===wolf.id).length)
  }
  assert.ok(w.time<w.tribe.alarmUntil||w.tribe.repels>0,'入侵应触发警戒')
  assert.ok(w.tribe.alert>0)
  assert.ok(responders>=2,'至少两名战斗成员应响应支援，实际 '+responders)
  assert.ok(w.log.some(e=>e.text.includes('入侵')||e.text.includes('号角')),'号角应有世界记录')
  // 新世界检查伤员撤离与恢复
  const l2=makeLand(42),w2=createWorld(l2),c2=campPoint(l2)
  const hurt=aliveMembers(w2).find(a=>tribeRoleOf(a.id)==='warrior')!
  Object.assign(hurt,{x:c2.x-5,z:c2.z+3,hp:6,action:'idle',route:[],target:-1,since:w2.time,nextAt:w2.time})
  const d0=dist(hurt,c2)
  for(let i=0;i<30*14;i++)step(w2,l2)
  assert.ok(hurt.hp>6||dist(hurt,c2)<d0-1,'伤员应回营或在营地恢复')
  assert.ok(walkable(l2,hurt.x,hurt.z))
})

test('神力破坏设施会削弱上限与警戒，储备足够时修补和补员，全员倒下永久溃散',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const store=facilityPoint(l,'store'),before=w.tribe.facilities.store
  assert.ok(cast(w,l,{kind:'bolt',x:store.x,z:store.z}))
  for(let i=0;i<30;i++)step(w,l)
  assert.ok(w.tribe.facilities.store<before,'落雷应破坏设施')
  assert.ok(w.tribe.alert>0&&w.tribe.alarmUntil>w.time,'设施遇袭应进入警戒')
  // 独立世界检验修复与补员
  const l2=makeLand(42),w2=createWorld(l2)
  w2.tribe.food=24;w2.tribe.wood=24;w2.tribe.ore=12
  damageTribe(w2,l2,facilityPoint(l2,'watch'),1,45)
  assert.ok(w2.tribe.facilities.watch<50)
  const hp0=w2.tribe.facilities.watch,rep0=w2.tribe.repairs
  for(let i=0;i<30*40;i++)step(w2,l2)
  assert.ok(w2.tribe.facilities.watch>hp0&&w2.tribe.repairs>rep0,'应消耗储备修复受损设施')
  assert.ok(w2.tribe.wood<24||w2.tribe.ore<12)
  const victim=aliveMembers(w2).find(a=>tribeRoleOf(a.id)==='gatherer')!
  Object.assign(victim,{hp:0,action:'down',route:[],target:-1,respawnAt:w2.time+999})
  w2.tribe.food=20;w2.tribe.wood=20;w2.tribe.facilities.hut=80;w2.tribe.nextSpawn=0
  const pop=aliveMembers(w2).length,spawns=w2.tribe.spawned,food=w2.tribe.food
  step(w2,l2)
  assert.equal(aliveMembers(w2).length,pop+1,'储备足够且住房可用时应补员')
  assert.equal(w2.tribe.spawned,spawns+1)
  assert.ok(w2.tribe.food<food)
  // 住房被毁后不再补员
  const l3=makeLand(42),w3=createWorld(l3)
  w3.tribe.facilities.hut=0;w3.tribe.food=20;w3.tribe.wood=20;w3.tribe.nextSpawn=0
  const dead=aliveMembers(w3).find(a=>tribeRoleOf(a.id)==='warrior')!
  Object.assign(dead,{hp:0,action:'down',route:[],target:-1,respawnAt:w3.time+999})
  step(w3,l3)
  assert.equal(aliveMembers(w3).length,7,'失去住房不应免费补员')
  // 仓库被毁会压缩资源上限并损失超额储备
  const caps=tribeCaps(w3.tribe)
  w3.tribe.food=caps.food;w3.tribe.wood=caps.wood;w3.tribe.ore=caps.ore
  damageTribe(w3,l3,facilityPoint(l3,'store'),1,90)
  assert.ok(w3.tribe.facilities.store===0)
  assert.ok(tribeCaps(w3.tribe).food<caps.food)
  assert.ok(w3.tribe.food<=tribeCaps(w3.tribe).food&&w3.tribe.wood<=tribeCaps(w3.tribe).wood&&w3.tribe.ore<=tribeCaps(w3.tribe).ore)
  // 全员倒下后永久溃散，不再刷新
  for(const a of w3.actors)if(tribeRoleOf(a.id)){a.hp=0;a.action='down';a.route=[];a.target=-1;a.respawnAt=1e9}
  step(w3,l3)
  assert.equal(w3.tribe.collapsed,true)
  assert.ok(w3.log.some(e=>e.text.includes('溃散')))
  for(let i=0;i<30*50;i++)step(w3,l3)
  assert.equal(aliveMembers(w3).length,0)
  assert.equal(w3.tribe.collapsed,true)
})
