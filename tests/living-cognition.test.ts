import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {aimAt,cast} from '../src/living/divine'
import {answer,oracle} from '../src/living/oracle'
import {cargoScore,merchantTravelDistance,pathLength} from '../src/living/society'
import {place} from '../src/living/village-land'
import {aliveMembers,damageTribe,facilityPoint,tribeCaps,tribeCrisis} from '../src/living/tribe'
import {dist,makeLand,nearestLand,route,river,KNOWN_CELLS} from '../src/living/map'
import {door} from '../src/living/village-types'
import {encode,restore} from '../src/living/save'

const known=Array(KNOWN_CELLS).fill(0)

test('山脊逼商路绕远，绮罗按真实脚程重估货站且远处洛安并不知情',()=>{
  const l=makeLand(42),w=createWorld(l),m=w.society.merchant
  const before=pathLength(m,m.route)
  assert.ok(before>10)
  const wood0=cargoScore(w,l,'wood')!
  assert.ok(wood0!==null)
  assert.ok(cast(w,l,{kind:'ridge',points:[{x:-6,z:4.5},{x:-6,z:5.5}],radius:1.5,strength:3}))
  const after=pathLength(m,m.route)
  assert.ok(after>before+.4,'山脊应迫使商路绕行，实际 '+before.toFixed(1)+'→'+after.toFixed(1))
  assert.ok(merchantTravelDistance(l,m,m.route.at(-1)!)>dist(m,m.route.at(-1)!)+.5)
  assert.ok(w.society.memory[0]?.text.includes('绕远路'),'绮罗应记下改道')
  assert.ok(w.log.some(e=>e.text.includes('绕远路')))
  assert.ok(cargoScore(w,l,'wood')!<wood0,'绕远应降低该货站评分')
  assert.equal(w.divine.events[0].hero,false)
  assert.equal(w.divine.events[0].merchant,false)
  assert.ok(!w.mind.memories.some(e=>e.text.includes('山脊')),'洛安不在场不应全知')
  assert.deepEqual(restore(encode({w,known})).w,w)
  // 深渊同样会改变商路，并以裂谷记入记忆
  const l2=makeLand(42),w2=createWorld(l2),m2=w2.society.merchant
  const before2=pathLength(m2,m2.route)
  assert.ok(cast(w2,l2,{kind:'canyon',points:[{x:-6,z:4.5},{x:-6,z:5.5}],radius:1.5,strength:3}))
  assert.ok(pathLength(m2,m2.route)>before2+.4)
  assert.ok(w2.society.memory[0]?.text.includes('裂谷'))
})

test('药泉等新水域会改变麦田选址，旧河岸安全距离继续生效',()=>{
  const l=makeLand(42),w=createWorld(l)
  const base=place(w,l,'field')!
  assert.ok(base,'原野应能选到麦田')
  const l2=makeLand(42),w2=createWorld(l2)
  assert.ok(cast(w2,l2,{kind:'pond',x:-18,z:8,radius:1.5}))
  const moved=place(w2,l2,'field')!
  assert.ok(moved)
  assert.ok(moved.x!==base.x||moved.z!==base.z,'新水源应改变选址')
  assert.ok(dist(moved,{x:-18,z:8})<dist(base,{x:-18,z:8}),'麦田应向新水源靠近')
  assert.ok(route(l2,l2.sites[0],door(moved)).length>0)
  assert.ok(Math.abs(moved.x-river(l2,moved.z))>=3.7)
})

test('流星雨破坏部落粮仓后陷入资源危机，优先修粮仓并压缩储备上限',()=>{
  const l=makeLand(42),w=createWorld(l),t=w.tribe
  const caps0=tribeCaps(t)
  t.food=Math.min(caps0.food,20);t.wood=Math.min(caps0.wood,20);t.ore=Math.min(caps0.ore,12)
  const total=damageTribe(w,l,facilityPoint(l,'store'),0.1,80)
  assert.ok(total>0)
  assert.ok(t.facilities.store<=20,'粮仓应被毁')
  assert.equal(tribeCrisis(w),true)
  const caps=tribeCaps(t)
  assert.ok(caps.food<caps0.food)
  assert.ok(t.food<=caps.food&&t.wood<=caps.wood&&t.ore<=caps.ore)
  assert.ok(w.log.some(e=>e.text.includes('资源危机')))
  t.wood=Math.min(caps.wood,8);t.ore=Math.min(caps.ore,4);t.food=Math.min(caps.food,12)
  const repairs=t.repairs,store0=t.facilities.store,wood0=t.wood
  for(let i=0;i<30*20&&t.repairs===repairs;i++)step(w,l)
  assert.ok(t.repairs>repairs,'首领应开始修复')
  assert.ok(t.facilities.store>store0,'危机时应优先修复粮仓')
  assert.ok(t.wood<wood0,'修复消耗了储备木材')
  assert.equal(tribeCrisis(w),false)
  // 真实流星雨轰击粮仓：设施被毁、成员伤亡后幸存者陷入资源危机
  const l2=makeLand(42),w2=createWorld(l2)
  assert.ok(cast(w2,l2,{kind:'creative',enabled:true}))
  assert.ok(cast(w2,l2,aimAt(w2,l2,'rain',facilityPoint(l2,'store'))))
  for(let i=0;i<30*8;i++)step(w2,l2)
  assert.equal(w2.tribe.facilities.store,0,'流星雨应摧毁粮仓')
  assert.equal(tribeCrisis(w2),true)
  assert.ok(aliveMembers(w2).length>0&&aliveMembers(w2).length<8)
  assert.ok(w2.log.some(e=>e.text.includes('资源危机')))
})

test('禾音亲眼见到守护神帮助会更新认识，洛安不在场只能事后听她转述；望河城守卫目击会积累好感',()=>{
  const l=makeLand(42),w=createWorld(l),n=w.village.npc,v=w.village,h=w.hero
  h.x=l.sites[13].x;h.z=l.sites[13].z;h.route=[]
  const before=v.faith
  assert.ok(cast(w,l,aimAt(w,l,'forest',l.sites[3])))
  assert.ok(v.faith>before,'禾音目击应提高信仰')
  assert.ok(n.memory.some(e=>e.text.includes('守护神')),'禾音应记下具体见闻')
  assert.ok(v.history.some(e=>e.text.includes('亲眼看见守护神')))
  assert.ok(!w.mind.memories.some(e=>e.text.includes('听禾音说起')),'洛安不在场不应立刻知道')
  n.bond=20
  const spot=nearestLand(l,{x:n.x+.5,z:n.z})
  Object.assign(h,{x:spot.x,z:spot.z,route:[],target:-1})
  w.restUntil=999
  step(w,l)
  const told=w.mind.memories.filter(e=>e.text.startsWith('听禾音说起：'))
  assert.equal(told.length,1,'洛安应听禾音亲口转述一次')
  step(w,l)
  assert.equal(w.mind.memories.filter(e=>e.text.startsWith('听禾音说起：')).length,1)
  // 望河城守卫目击温和神迹
  const l2=makeLand(42),w2=createWorld(l2)
  const guard=w2.actors.find(a=>a.id===35)!
  assert.ok(cast(w2,l2,aimAt(w2,l2,'shower',{x:guard.x,z:guard.z})))
  assert.ok(w2.city.favor.city>=1,'守卫目击温和神迹应增加好感')
  assert.ok(w2.log.some(e=>e.text.includes('看见守护神的神迹')))
  const l3=makeLand(42),w3=createWorld(l3)
  assert.ok(cast(w3,l3,aimAt(w3,l3,'shower',{x:w3.hero.x,z:w3.hero.z})))
  assert.equal(w3.city.favor.city,0,'远离望河城的神迹不应被城中人得知')
})

test('英雄目睹落雷会紧张并质疑冒进建议，远处神迹不会被他提前知悉',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,aimAt(w,l,'bolt',{x:w.hero.x+2.5,z:w.hero.z})))
  for(let i=0;i<30;i++)step(w,l)
  assert.equal(w.divine.events[0].kind,'bolt')
  assert.equal(w.divine.events[0].hero,true)
  assert.ok(w.mind.memories.some(e=>e.kind==='miracle'))
  assert.equal(w.mind.mood,'紧张')
  const m=w.mind
  m.trust=30;m.traits.courage=20;m.traits.independence=70
  const bold=oracle(w,l).find(o=>o.id.endsWith('-bold'))!
  assert.ok(bold)
  const reply=answer(w,l,bold.id)
  assert.match(reply,/天火|缓一缓/)
  assert.notEqual(m.advice?.id,'bold')
  const l2=makeLand(42),w2=createWorld(l2),m2=w2.mind
  assert.ok(cast(w2,l2,aimAt(w2,l2,'bolt',{x:10,z:0})))
  for(let i=0;i<30;i++)step(w2,l2)
  assert.equal(w2.divine.events[0].hero,false)
  assert.ok(!m2.memories.some(e=>e.kind==='miracle'))
  m2.trust=30;m2.traits.courage=20;m2.traits.independence=70
  const bold2=oracle(w2,l2).find(o=>o.id.endsWith('-bold'))!
  assert.ok(bold2)
  answer(w2,l2,bold2.id)
  assert.equal(m2.advice?.id,'bold')
})

test('长期守护后禾音到星愿龛祭祀，信仰与畏惧改变并随档保留',()=>{
  const l=makeLand(42),w=createWorld(l),v=w.village,n=v.npc,h=w.hero
  w.restUntil=999
  for(const a of w.actors.slice(0,13)){a.hp=0;a.action='down';a.route=[];a.target=-1;a.respawnAt=1e9}
  for(let i=0;i<30*100;i++)step(w,l)
  const shrine=place(w,l,'shrine')!
  assert.ok(shrine)
  Object.assign(shrine,{level:1,stage:4,hp:100,work:0,wood:0,ore:0,finished:w.time-70,usedAt:w.time-90,uses:1})
  v.project=null;v.repair=false;v.faith=25;v.fear=5;v.crop=0
  n.food=4;n.hunger=0;n.fatigue=0;n.fearUntil=0;n.bond=40;n.until=0;n.route=[];n.action='idle';n.site=-1;n.herb=0;n.wood=0;n.bread=0
  h.hp=h.maxHp
  let done=false
  for(let i=0;i<30*60&&!done;i++){
    step(w,l)
    done=v.history.some(e=>e.text.includes('献上新麦'))
  }
  assert.ok(done,'禾音应在神龛前献麦祭祀')
  assert.ok(shrine.uses>1)
  assert.ok(v.faith>25&&v.fear<5)
  assert.ok(n.memory.some(e=>e.text.includes('星愿龛')))
  assert.ok(v.history.some(e=>e.text.includes('感谢守护神照看谷地')))
  assert.deepEqual(restore(encode({w,known})).w,w)
})
