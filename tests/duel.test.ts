import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Duel, touches, TUNING, type Strategy } from '../src/game/duel'
import { createRun, start, step, save, restore, type GameEvent } from '../src/game'
import { IMPACT } from '../src/contracts/visual'

function until(d:Duel, stop:()=>boolean) {
  const events:GameEvent[]=[]
  while(!stop()){
    assert.ok(d.frame<3600 && d.run.phase==='battle','未到预期节点')
    events.push(...d.step())
  }
  return events
}

test('A 逐步状态、事件、候选与可恢复的规则 6 一致，副本互不影响',()=>{
  for (const hero of ['knight','priest']) {
    const d=new Duel(42,hero,'original','class'), base=createRun(42,hero)
    start(base)
    while(base.phase==='battle'){
      assert.deepEqual(d.step(),step(base))
      assert.equal(save(d.run),save(base))
    }
    assert.deepEqual(restore(save(base)),base)
  }
})

test('C 首杀后举弩，起手、离弦和落点分步，耗尽后正常近战',()=>{
  const d=new Duel(42,'knight','limited','nearest')
  until(d,()=>d.stage==='aim')
  assert.ok(d.run.kills>0)
  assert.equal(d.archer.progress,0)
  const aim={...d.archer.aim}
  const events=until(d,()=>!!d.bolt)
  assert.ok(d.archer.progress>=IMPACT)
  assert.deepEqual(d.bolt!.to,aim)
  assert.ok(!events.some(e=>e.type==='hit-result'&&e.move==='quarrel'))
  const hits=until(d,()=>!d.bolt)
  assert.ok(hits.some(e=>e.type==='hit-result'&&e.move==='quarrel'&&e.outcome!=='miss'))
  const rest=until(d,()=>d.run.clearedAt!==null)
  assert.equal(d.shots,TUNING.shots)
  assert.ok(rest.some(e=>e.type==='hit-result'&&e.move==='basic'&&e.source===d.archer.id))
})

test('扫过的弩矢含边界，射线以外、落点以外不追踪，近身也不能穿过身体',()=>{
  const a={x:0,z:0},b={x:1,z:0},r=TUNING.radius
  assert.ok(touches(a,b,{x:.5,z:r}))
  assert.ok(!touches(a,b,{x:.5,z:r+.001}))
  assert.ok(!touches(a,b,{x:1+r+.001,z:0}))
  assert.ok(touches(b,b,b))
  const d=new Duel(42,'priest','limited','nearest')
  until(d,()=>!!d.bolt)
  d.run.actors[0].x+=1.8
  const events=until(d,()=>!d.bolt)
  assert.ok(events.some(e=>e.type==='hit-result'&&e.move==='quarrel'&&e.outcome==='miss'))
})

test('前摇不转目标，减速延长起手，射手先死不发箭，英雄先死不重复扣血',()=>{
  const d=new Duel(42,'knight','limited','threat')
  until(d,()=>d.stage==='aim')
  const a=d.archer,aim={...a.aim}
  a.chill=1
  d.step()
  assert.equal(a.progress,.75/60/a.duration)
  assert.deepEqual(a.aim,aim)
  const h=d.run.actors[0]
  Object.assign(a,{hp:1,progress:IMPACT-.001})
  Object.assign(h,{action:'basic',motion:'attack',target:a.id,progress:IMPACT-.001,duration:.63,x:a.x,z:a.z+1.3})
  d.step()
  assert.equal(a.hp,0)
  assert.equal(d.shots,0)
  assert.equal(d.bolt,null)
  d.step()
  assert.notEqual(d.intentTarget,a.id)
  const b=new Duel(42,'knight','limited','nearest')
  until(b,()=>!!b.bolt)
  const hero=b.run.actors[0]
  Object.assign(hero,{hp:1,shield:0})
  for(const enemy of b.run.actors.slice(1).filter(e=>e.hp&&e.id!==b.archer.id)){
    Object.assign(enemy,{action:'basic',progress:IMPACT-.001,target:0,aim:{x:hero.x,z:hero.z},x:hero.x,z:hero.z+1})
  }
  const events=b.step()
  assert.equal(hero.hp,0)
  assert.equal(events.filter(e=>e.type==='hit-result'&&e.target===0&&e.outcome==='lethal').length,1)
  assert.equal(b.bolt,null)
})

test('手动排队不取消前摇，试验存档仅重演有效命令，停步和三倍速不改变结果',()=>{
  const d=new Duel(42,'priest','limited','class')
  d.setAuto(false)
  d.queue(1)
  d.step()
  const h=d.run.actors[0],target=h.target
  assert.ok(d.queue(0))
  d.step()
  assert.equal(h.target,target)
  assert.equal(h.action,'starlight')
  assert.equal(d.run.queued,0)
  d.setAuto(true)
  for(const stop of [()=>d.stage==='aim',()=>!!d.bolt]){
    until(d,stop)
    const checkpoint=d.checkpoint()
    const clone=Duel.resume(checkpoint)
    assert.equal(clone.checkpoint(),checkpoint)
    assert.deepEqual(clone.run,d.run)
    assert.deepEqual(clone.bolt,d.bolt)
    const replay=Duel.resume(checkpoint)
    for(let i=0;i<3;i++) replay.step()
    for(let i=0;i<3;i++) d.step()
    assert.deepEqual(d.run,replay.run)
    assert.equal(clone.checkpoint(),checkpoint)
    assert.throws(()=>restore(checkpoint))
    assert.throws(()=>Duel.resume(JSON.stringify({...JSON.parse(checkpoint),frame:-1})))
  }
})

test('同房两职业和四种决策不越界、不超时、限次不循环',()=>{
  for(const seed of [42,49,55,185]) for(const hero of ['knight','priest'])
    for(const mode of ['fixed','limited'] as const) for(const strategy of ['nearest','pair','threat','class'] as Strategy[]){
      const d=new Duel(seed,hero,mode,strategy)
      while(d.run.phase==='battle'){
        d.step()
        assert.ok(d.frame<60*40)
        for(const a of d.run.actors) assert.ok(Math.abs(a.x)<=3.8 && Math.abs(a.z)<=3.8)
      }
      if(mode==='limited') assert.ok(d.shots<=TUNING.shots)
    }
})

test('同一份入场：42 骑士正面承箭、祭司离开瞄线，55 治疗优先，最近目标不侧移',()=>{
  for(const hero of ['knight','priest']){
    const base=save(new Duel(42,hero,'original','nearest').run)
    for(const formation of ['fixed','limited'] as const) assert.equal(save(new Duel(42,hero,formation,'class').run),base)
    const d=new Duel(42,hero,'limited','class')
    until(d,()=>d.stage==='aim')
    const aim={...d.archer.aim}
    const events=until(d,()=>d.shots>0 && !d.bolt)
    assert.deepEqual(d.archer.aim,aim)
    const hit=events.find(e=>e.type==='hit-result'&&e.move==='quarrel')
    assert.ok(hit && hit.type==='hit-result')
    if(hero==='knight') assert.ok(hit.absorbed>0)
    else assert.equal(hit.outcome,'miss')
  }
  for(const [seed,strategy] of [[55,'class'],[42,'nearest']] as const){
    const d=new Duel(seed,'priest','limited',strategy)
    const events=until(d,()=>d.shots>0 && !d.bolt)
    assert.ok(events.some(e=>e.type==='hit-result'&&e.move==='quarrel'&&e.outcome!=='miss'))
  }
})

test('射击后源死亡不追踪，不再反伤死者，接近到剑距不举弩',()=>{
  const d=new Duel(42,'knight','limited','nearest')
  until(d,()=>!!d.bolt)
  const a=d.archer
  Object.assign(a,{hp:0,action:'',motion:'death'})
  d.run.actors[0].shield=40
  d.run.upgrades.push('amber')
  const events=until(d,()=>!d.bolt)
  assert.ok(events.some(e=>e.type==='hit-result'&&e.move==='quarrel'&&e.outcome==='blocked'))
  assert.ok(!events.some(e=>e.type==='hit-result'&&e.target===a.id))
  const close=new Duel(42,'knight','limited','nearest')
  until(close,()=>close.stage==='retreat')
  const h=close.run.actors[0]
  Object.assign(h,{x:close.archer.x,z:close.archer.z+1})
  close.stage='ready'
  close.step()
  assert.equal(close.stage,'spent')
  assert.equal(close.shots,0)
})
