import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Duel } from '../src/game/duel'
import { choose, restore, save, setLanternPlan, shopLeave, step } from '../src/game'
import { advanceBattle } from '../src/game/step'

test('单房重演拒绝缺失职业与多余指令参数，避免恢复时悄悄换人或改写操作',()=>{
  const d=new Duel(42,'priest','limited','class')
  assert.ok(d.queue(1))
  const record=JSON.parse(d.checkpoint())
  assert.throws(()=>Duel.resume(JSON.stringify({...record,classId:undefined})))
  assert.throws(()=>Duel.resume(JSON.stringify({...record,commands:[[0,'queue',1,'extra']]})))
  assert.equal(Duel.resume(d.checkpoint()).checkpoint(),d.checkpoint())
})

test('英雄在退步换弩或瞄准时阵亡，清场立即收起未完成动作，不再倒跑或射击',()=>{
  for(const [hero,formation,strategy] of [
    ['knight','limited','nearest'],['priest','fixed','threat']
  ] as const){
    const d=new Duel(13,hero,formation,strategy)
    d.setAuto(false)
    let stage=d.stage
    while(d.run.clearedAt===null){
      assert.ok(d.frame<3600)
      stage=d.stage
      d.step()
    }
    assert.equal(stage,formation==='limited'?'retreat':'aim')
    assert.equal(d.run.actors[0].hp,0)
    assert.ok(d.archer.hp)
    const count=d.shots
    while(d.run.phase==='battle'){
      assert.ok(d.frame<3700)
      assert.ok(!d.pinned(d.archer))
      assert.equal(d.intentTarget,0)
      assert.equal(d.bolt,null)
      assert.equal(d.shots,count)
      assert.ok(!d.step().some(e=>e.type==='hit-result'))
    }
    assert.equal(d.run.phase,'lost')
    assert.deepEqual(Duel.resume(d.checkpoint()).run,d.run)
  }
})

test('侧移中手动排盾即停步，弩手不跟转，重演保留队列和真实落点',()=>{
  const d=new Duel(42,'priest','limited','class'),r=d.run,h=r.actors[0]
  while(h.motion!=='run'||d.stage!=='aim'||r.cooldowns[2]){
    assert.ok(d.frame<1200)
    d.step()
  }
  const {x,z}=h,aim={...d.archer.aim}
  assert.ok(d.queue(2))
  const replay=Duel.resume(d.checkpoint())
  assert.equal(replay.run.queued,2)
  while(!d.bolt){
    assert.ok(d.frame<1200)
    assert.deepEqual(d.step(),replay.step())
    assert.equal(h.action,'aegis')
    assert.equal(h.target,0)
    assert.equal(d.intentTarget,0)
    assert.equal(d.sidestepping,false)
    assert.equal(h.x,x)
    assert.equal(h.z,z)
  }
  assert.deepEqual(d.bolt.to,aim)
  assert.deepEqual(replay.bolt,d.bolt)
  assert.deepEqual(replay.run,r)
})

test('实箭从弩臂前端离弦，旧试验重演仍用原点并保持原命中步',()=>{
  const d=new Duel(42,'knight','limited','class')
  while(!d.bolt){
    assert.ok(d.frame<900)
    d.step()
  }
  const q=d.bolt,a=d.archer,record=JSON.parse(d.checkpoint())
  assert.ok(Math.abs(Math.hypot(q.pos.x-a.x,q.pos.z-a.z)-.91)<1e-6)
  assert.equal(record.format,'duel-2')
  assert.deepEqual(Duel.resume(d.checkpoint()).bolt,q)
  const old=Duel.resume(JSON.stringify({...record,format:'duel-1'}))
  assert.equal(old.bolt?.pos.x,a.x)
  const impact=(trial:Duel)=>{
    while(trial.bolt){
      assert.ok(trial.frame<900)
      trial.step()
    }
    return trial.frame
  }
  assert.equal(impact(old),490)
  assert.equal(impact(d),484)
})

test('祭司先完成起手星辉，缺 41 生命时祈愿后承箭，缺 39 时保留祈愿并避箭',()=>{
  for(const [seed,missing] of [[55,41],[185,39]]){
    const d=new Duel(seed,'priest','limited','class'),r=d.run,h=r.actors[0]
    while(d.stage!=='aim'){
      assert.ok(d.frame<1200)
      d.step()
    }
    assert.equal(h.action,'starlight')
    const target=h.target
    while(h.action==='starlight'){
      assert.ok(d.frame<1200)
      assert.equal(h.target,target)
      d.step()
    }
    assert.equal(h.maxHp-h.hp,missing)
    assert.equal(d.sidestepping,missing<40)
    assert.equal(h.action,missing<40?'':'benediction')
    const before=h.hp
    for(;;){
      assert.ok(d.frame<1200)
      const bolt=d.step().find(e=>e.type==='hit-result'&&e.move==='quarrel')
      if(!bolt||bolt.type!=='hit-result') continue
      assert.equal(bolt.outcome,missing<40?'miss':'hit')
      assert.equal(h.hp+bolt.hpLoss-before,missing<40?0:40)
      break
    }
  }
})

test('离开试验首房后即使误传首房调度器，追灯和首领锁定仍逐步等同规则 6 读档',()=>{
  const d=new Duel(42,'knight','limited','class'),r=d.run
  while(r.phase==='battle'){
    assert.ok(d.frame<3600)
    d.step()
  }
  assert.ok(setLanternPlan(r,true))
  let locked=false
  for(let room=1;room<=3;room++){
    assert.ok(choose(r,0))
    assert.ok(shopLeave(r))
    assert.equal(r.room,room)
    const control=restore(save(r))
    while(control.phase==='battle'){
      assert.ok(control.roomTime<90)
      assert.deepEqual(advanceBattle(r,d),step(control))
      if(control.guard?.lock) locked=true
    }
    assert.deepEqual(r,control)
    if(room===1) assert.equal(r.lantern?.result,'quenched')
  }
  assert.ok(locked)
})
