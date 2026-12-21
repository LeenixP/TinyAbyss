/** 松灯谷 S07 聚落认知、神力改道与神龛祭祀长测：真实目击、交流、资源危机与存档往返。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {aimAt,cast} from '../src/living/divine'
import {answer,oracle} from '../src/living/oracle'
import {pathLength} from '../src/living/society'
import {place} from '../src/living/village-land'
import {aliveMembers,facilityPoint,tribeCrisis,tribeRoleOf} from '../src/living/tribe'
import {makeLand,dist,walkable,KNOWN_CELLS} from '../src/living/map'
import {usable} from '../src/living/village-plan'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report:any[]=[]
for(const seed of seeds){
  const l=makeLand(seed),w=createWorld(l),v=w.village,n=v.npc,c=w.city,t=w.tribe
  const start=Date.now(),favor0=c.favor.city
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  let heals=0,nextIdx=0
  const castTimes=[1,14,27,40]
  for(let i=0;i<30*55;i++){
    step(w,l)
    while(nextIdx<castTimes.length&&w.time>=castTimes[nextIdx]){
      if(cast(w,l,aimAt(w,l,'shower',{x:n.x,z:n.z})))heals++
      nextIdx++
    }
  }
  assert.ok(cast(w,l,{kind:'creative',enabled:false}))
  for(let i=0;i<30*25;i++)step(w,l)
  if(cast(w,l,aimAt(w,l,'shower',{x:n.x,z:n.z})))heals++
  for(let i=0;i<30*22;i++)step(w,l)
  const guard=w.actors.find(a=>a.id===35)!
  assert.ok(cast(w,l,aimAt(w,l,'shower',{x:guard.x,z:guard.z})),'城卫应能目击甘霖')
  assert.ok(c.favor.city>favor0,'守卫见证温和神迹应增加好感')
  assert.ok(w.log.some(e=>e.text.includes('看见守护神的神迹')))
  let nextGentle=w.time+35
  while(w.time<900){
    step(w,l)
    if(w.time>=nextGentle){
      if(cast(w,l,aimAt(w,l,'shower',{x:n.x,z:n.z})))heals++
      nextGentle=w.time+35
    }
  }
  const shrine=usable(w,'shrine')
  assert.ok(shrine,'长期守护后应建成星愿龛，当前 faith='+v.faith)
  assert.ok(v.history.some(e=>e.text.includes('献上新麦')),'禾音应到神龛祭祀献麦')
  assert.ok(v.faith>=18&&v.faith>v.fear)
  assert.ok(n.memory.some(e=>e.text.includes('守护神')))
  assert.ok(v.history.some(e=>e.text.includes('亲眼看见守护神')))
  const sacrifice=v.history.filter(e=>e.text.includes('献上新麦')).length
  // 流星雨会造成的设施破坏：连续落雷打击粮仓与周边设施，触发资源危机
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const storePoint=facilityPoint(l,'store')
  let bolts=0
  for(let k=0;k<3;k++){
    if(cast(w,l,aimAt(w,l,'bolt',storePoint)))bolts++
    for(let i=0;i<30*2;i++)step(w,l)
  }
  assert.equal(bolts,3)
  assert.ok(w.log.some(e=>e.text.includes('资源危机')),'粮仓被毁应记录资源危机')
  assert.ok(t.facilities.store<=20,'连续落雷应重创粮仓')
  assert.ok(tribeCrisis(w)||t.collapsed)
  const storeAfterHit=t.facilities.store,repairs0=t.repairs,alive0=aliveMembers(w).length
  for(let i=0;i<30*90&&!t.collapsed&&t.facilities.store<=storeAfterHit;i++)step(w,l)
  const storeRecovered=t.facilities.store>storeAfterHit
  const alive=aliveMembers(w).length
  assert.ok(t.collapsed||storeRecovered,'危机后应优先修复粮仓，实际 '+storeAfterHit+'→'+t.facilities.store)
  assert.equal(t.repairs>repairs0||t.collapsed,true)
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,l.edges)
  for(const a of [...aliveMembers(w),w.hero,...w.actors])if(a.hp)assert.ok(walkable(l,a.x,a.z),'角色离开可行地面')
  const row={seed,ms:Date.now()-start,heals,faith:v.faith,fear:v.fear,shrineUses:shrine?.uses??0,sacrifice,
    heroMiracles:w.mind.memories.filter(e=>e.kind==='miracle').length,
    cityFavor:c.favor.city,tribe:{alive0,alive,bolts,storeAfterHit,storeAfter:t.facilities.store,repairs:t.repairs-repairs0,crisis:!!tribeCrisis(w),collapsed:t.collapsed},
    bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
// 改道、水域选址与英雄质疑的确定性校验
const dl=makeLand(42),dw=createWorld(dl),dm=dw.society.merchant
const before=pathLength(dm,dm.route)
assert.ok(cast(dw,dl,{kind:'ridge',points:[{x:-6,z:4.5},{x:-6,z:5.5}],radius:1.5,strength:3}))
assert.ok(pathLength(dm,dm.route)>before+.4)
assert.ok(dw.society.memory[0]?.text.includes('绕远路'))
const water:any[]=[]
for(const seed of seeds){
  const aL=makeLand(seed),aW=createWorld(aL),base=place(aW,aL,'field')!
  const bL=makeLand(seed),bW=createWorld(bL)
  assert.ok(cast(bW,bL,{kind:'pond',x:-18,z:8,radius:1.5}))
  const moved=place(bW,bL,'field')!
  assert.ok(moved&&dist(moved,{x:-18,z:8})<dist(base,{x:-18,z:8}))
  water.push({seed,base:[base.x,base.z],moved:[moved.x,moved.z]})
}
const sl=makeLand(42),sw=createWorld(sl)
assert.ok(cast(sw,sl,aimAt(sw,sl,'bolt',{x:sw.hero.x+2.5,z:sw.hero.z})))
for(let i=0;i<30;i++)step(sw,sl)
assert.equal(sw.divine.events[0].hero,true)
const sm=sw.mind
sm.trust=30;sm.traits.courage=20;sm.traits.independence=70
const bold=oracle(sw,sl).find(o=>o.id.endsWith('-bold'))!
const reply=answer(sw,sl,bold.id)
assert.match(reply,/天火|缓一缓/)
assert.notEqual(sm.advice?.id,'bold')
const checks={detour:{before:+before.toFixed(1),after:+pathLength(dm,dm.route).toFixed(1),memory:dw.society.memory[0].text},water,shock:{reply,mood:sm.mood}}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/cognition-soak.json',JSON.stringify({runs:report,checks},null,2))
console.log(JSON.stringify(checks))
console.log('cognition soak ok')
