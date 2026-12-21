import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step,type World} from '../src/living/adventure'
import {makeLand,dist,walkable,fordSite,type Land,KNOWN_CELLS} from '../src/living/map'
import {cast,blessed,strikes} from '../src/living/divine'
import {encode,restore} from '../src/living/save'
import {replay} from '../src/living/cognition'

const known=Array(KNOWN_CELLS).fill(0)
function fresh(){
  const land=makeLand(42)
  return {w:createWorld(land),land}
}
function run(w:World,l:Land,steps:number){
  for(let i=0;i<steps;i++)step(w,l)
}
test('圣光治疗有上限，庇护减伤到期，不能复活或连续刷取',()=>{
  const {w,land}=fresh()
  w.hero.hp=90
  assert.ok(cast(w,land,{kind:'heal',x:w.hero.x,z:w.hero.z}))
  assert.ok(cast(w,land,{kind:'bless'}))
  assert.equal(w.hero.hp,100)
  const saved=structuredClone(w)
  assert.ok(!cast(w,land,{kind:'bless'}))
  assert.deepEqual(w,saved)
  const hit=()=>{
    const from={x:w.hero.x,z:w.hero.z}
    const owner=w.actors.find(a=>a.kind==='archer')!.id
    w.arrows.push({...from,from,to:from,owner})
    w.restUntil=0
    const hp=w.hero.hp
    step(w,land)
    return hp-w.hero.hp
  }
  assert.equal(hit(),6)
  w.time=24
  assert.ok(!blessed(w))
  assert.equal(hit(),12)
  w.time=90;w.hero.hp=0
  assert.ok(!cast(w,land,{kind:'bless'}))
})

test('见证神迹限于附近，重伤受救会留下长期信任与问询',()=>{
  const {w,land}=fresh()
  const trust=w.mind.trust
  w.time=5;w.hero.hp=10
  assert.ok(!cast(w,land,{kind:'heal',x:0,z:0}))
  assert.ok(cast(w,land,{kind:'heal',x:w.hero.x,z:w.hero.z}))
  assert.ok(w.hero.hp>40&&w.mind.trust>trust&&w.mind.question)
  assert.ok(w.chronicle.hero.some(r=>r.kind==='miracle'))
  assert.equal(w.society.memory.length,0)
  const {x,z}=w.society.merchant
  const count=w.mind.memories.length
  assert.ok(cast(w,land,{kind:'bolt',x,z}))
  run(w,land,11)
  assert.equal(w.mind.memories.length,count)
  assert.ok(w.chronicle.merchant.some(r=>r.kind==='miracle'))
  assert.ok(w.divine.events.some(e=>e.kind==='bolt'&&e.merchant&&!e.hero))
})

test('创造模式不扣星辉；药圃能治伤、雨水补药、熄火并复原采集点',()=>{
  const {w,land}=fresh()
  cast(w,land,{kind:'creative',enabled:true})
  const x=-11,z=4
  assert.ok(cast(w,land,{kind:'grove',x,z}))
  assert.ok(!cast(w,land,{kind:'grove',x,z}))
  assert.ok(!cast(w,land,{kind:'grove',x:0,z:-1}))
  Object.assign(w.hero,{x,z,hp:60})
  w.restUntil=0
  step(w,land)
  assert.ok(w.hero.hp>60&&w.divine.groves[0].charges===2)
  cast(w,land,{kind:'shower',x,z})
  assert.equal(w.divine.groves[0].charges,3)
  run(w,land,400)
  const p=land.sites[3]
  assert.ok(cast(w,land,{kind:'rain',x:p.x,z:p.z}))
  run(w,land,120)
  assert.ok(w.divine.fires.length&&w.sites[3].readyAt>w.time)
  assert.ok(cast(w,land,{kind:'shower',x:p.x,z:p.z}))
  assert.equal(w.divine.fires.length,0)
  assert.equal(w.sites[3].readyAt,w.time)
  assert.equal(w.divine.light,8)
  assert.deepEqual(restore(encode({w,known})).w,w)
})

test('石道被占用时不可沉降，安全降下后原终点保留并改走双桥',()=>{
  const {w,land}=fresh()
  const p=fordSite(land,0)
  cast(w,land,{kind:'creative',enabled:true})
  assert.ok(cast(w,land,{kind:'ford',id:0}))
  run(w,land,60)
  Object.assign(w.hero,p)
  assert.ok(!cast(w,land,{kind:'sink',id:0}))
  const other=w.society.merchant
  const pos={x:other.x,z:other.z}
  Object.assign(w.hero,w.hero.spawn)
  Object.assign(other,p)
  assert.ok(!cast(w,land,{kind:'sink',id:0}))
  Object.assign(other,pos)
  const goal=w.goal
  assert.ok(cast(w,land,{kind:'sink',id:0}))
  assert.deepEqual(w.goal,goal)
  assert.ok(!walkable(land,p.x,p.z))
  for(let i=0;i<1800;i++){
    step(w,land)
    for(const a of [w.hero,...w.actors,other])assert.ok(walkable(land,a.x,a.z))
  }
})

test('创造模式大量连续施法时保留未结算事件，河岸见证沉降后仍可读档',()=>{
  const {w,land}=fresh()
  cast(w,land,{kind:'creative',enabled:true})
  const p=fordSite(land,0)
  Object.assign(w.hero,{x:p.x-3.4,z:p.z})
  assert.ok(cast(w,land,{kind:'ford',id:0}))
  assert.equal(w.divine.noticed,1)
  w.time=1.5
  assert.ok(cast(w,land,{kind:'sink',id:0}))
  assert.equal(w.divine.noticed,0)
  assert.ok(cast(w,land,{kind:'rain',x:-9,z:7}))
  assert.ok(cast(w,land,{kind:'bolt',x:6,z:-6}))
  const centers=[[-11,4],[-16,8],[-7,1],[-17,0]]
  for(let i=0;i<40;i++){
    const [x,z]=centers[i%centers.length]
    assert.ok(cast(w,land,{kind:'grove',x,z}),String(i))
  }
  assert.equal(w.divine.events.length,24)
  const copy=restore(encode({w,known}))
  run(copy.w,copy.land,160)
  run(w,land,160)
  assert.deepEqual(copy.w,w)
})
test('流星雨锁定区域，延迟七次落地，保护洛安、林鹿和行商，不抢算英雄战绩',()=>{
  const {w,land}=fresh()
  const h=w.hero,wolf=w.actors.find(a=>a.kind==='wolf')!,deer=w.actors.find(a=>a.kind==='deer')!
  for(const a of [wolf,deer])Object.assign(a,{x:h.x,z:h.z,action:'attack',target:-1,since:1})
  assert.ok(cast(w,land,{kind:'rain',x:h.x,z:h.z}))
  const rain=w.divine.rain!
  assert.equal(strikes(rain).length,7)
  assert.equal(wolf.hp,wolf.maxHp)
  run(w,land,31)
  assert.equal(wolf.hp,wolf.maxHp)
  run(w,land,4)
  assert.equal(wolf.hp,0)
  assert.equal(w.kills,0)
  assert.equal(h.hp,h.maxHp)
  assert.equal(deer.hp,deer.maxHp)
  assert.equal(rain.hits,1)
  const mid=restore(encode({w,known}))
  run(w,land,135);run(mid.w,mid.land,135)
  assert.equal(rain.hits,7)
  assert.deepEqual(mid.w,w)
  assert.equal(w.divine.rain,null)
  assert.ok(w.mind.memories.some(e=>e.kind==='miracle'))
})
test('石道改变通路并可迁移，不能重复扣费；神力用尽后按模拟时间恢复',()=>{
  const {w,land}=fresh()
  const at=fordSite(land,0)
  const before=structuredClone(w.hero)
  assert.ok(!walkable(land,at.x,at.z))
  assert.ok(cast(w,land,{kind:'ford',id:0}))
  assert.deepEqual(w.hero,before)
  assert.ok(walkable(land,at.x,at.z))
  const snapshot=encode({w,known})
  assert.ok(!cast(w,land,{kind:'ford',id:0}))
  assert.equal(encode({w,known}),snapshot)
  const loaded=restore(snapshot)
  assert.ok(walkable(loaded.land,at.x,at.z))
  assert.ok(cast(w,land,{kind:'bless'}))
  assert.ok(cast(w,land,{kind:'rain',x:0,z:0}))
  assert.equal(w.divine.light,0)
  assert.ok(!cast(w,land,{kind:'ford',id:1}))
  run(w,land,30*46)
  assert.equal(w.divine.light,3)
  assert.ok(cast(w,land,{kind:'ford',id:1}))
})
test('存档迁移和重演不泄漏地形，非法目标、篡改的神力和落点均被拒绝',()=>{
  const {w,land}=fresh()
  const old=JSON.parse(encode({w,known}))
  old.known=Array(384).fill(0);old.w.sites=old.w.sites.slice(0,13)
  old.w.actors=old.w.actors.slice(0,13)
  delete old.w.divine;delete old.w.village;old.version=3
  assert.deepEqual(restore(JSON.stringify(old)).w,w)
  for(const x of [NaN,Infinity,46])assert.ok(!cast(w,land,{kind:'rain',x,z:0}))
  assert.ok(!cast(w,land,{kind:'ford',id:3}))
  assert.equal(w.divine.light,8)
  run(w,land,119)
  cast(w,land,{kind:'rain',x:1.234,z:-2.156})
  run(w,land,8)
  cast(w,land,{kind:'ford',id:2})
  cast(w,land,{kind:'bless'})
  for(const change of [{light:9},{fords:[-1,0,99]},{rain:{...w.divine.rain,hits:4}},{blessedAt:-10}]){
    const raw=JSON.parse(encode({w,known}))
    Object.assign(raw.w.divine,change)
    assert.throws(()=>restore(JSON.stringify(raw)))
  }
  run(w,land,420)
  const input=makeLand(42)
  const again=replay(input,w.mind.records,547)
  assert.deepEqual(again,w)
  assert.equal(input.fordMask,0)
  assert.ok(dist(again.hero,w.hero)<.01)
})

test('天火击毁哨营，补给和复员一起中断，不向远处洛安泄漏未探索地标',()=>{
  const {w,land}=fresh()
  const camp=land.sites[1]
  const archer=w.actors.find(a=>a.kind==='archer'&&dist(a.spawn,camp)<3)!
  Object.assign(archer,{action:'down',hp:0,respawnAt:3})
  assert.ok(cast(w,land,{kind:'rain',x:camp.x,z:camp.z-2}))
  run(w,land,100)
  assert.ok(w.sites[1].readyAt>w.time+60)
  assert.ok(w.divine.events[0].camp&&!w.divine.events[0].hero)
  assert.ok(!w.sites[1].seen&&!w.mind.memories.some(m=>m.text.includes(camp.name)))
  assert.equal(archer.hp,0)
  assert.ok(archer.respawnAt>=w.sites[1].readyAt)
  assert.deepEqual(restore(encode({w,known})).w,w)
})

test('动物察觉附近的星火后逃开，雨中不会再次起火',()=>{
  const {w,land}=fresh()
  const forest=land.sites[3],deer=w.actors.find(a=>a.kind==='deer')!
  const center={x:forest.x,z:forest.z}
  for(const a of w.actors)if(a!==deer)Object.assign(a,{hp:0,action:'down',respawnAt:999})
  Object.assign(deer,center,{nextAt:30})
  w.restUntil=50
  cast(w,land,{kind:'rain',...center})
  run(w,land,40)
  assert.equal(deer.action,'run')
  assert.ok(dist(center,deer)>.2)
  cast(w,land,{kind:'shower',...center})
  run(w,land,80)
  assert.equal(w.divine.fires.length,0)
  assert.equal(deer.hp,deer.maxHp)
})
