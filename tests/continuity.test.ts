import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRun,start,choose,step,restore,save,shopBuy,shopLeave,type Run} from '../src/game'
import {IMPACT} from '../src/contracts/visual'

type V1Sample={name:string;label:string;run:Run;probe:{steps:number;digest:string}}
const fixture=JSON.parse(readFileSync(new URL('./fixtures/v1.json',import.meta.url),'utf8')) as {samples:V1Sample[]}

function digest(r:Run){
  const pick={phase:r.phase,time:r.time,rng:r.rng,room:r.room,roomTime:r.roomTime,bossPhase:r.bossPhase,kills:r.kills,gold:r.gold,upgrades:r.upgrades,choices:r.choices,cooldowns:r.cooldowns,queued:r.queued,actors:r.actors.map(a=>({hp:a.hp,shield:a.shield,x:a.x,z:a.z,chill:a.chill,action:a.action,progress:a.progress,cooldown:a.cooldown,motion:a.motion,target:a.target,turns:a.turns,duration:a.duration,facing:a.facing,aim:a.aim,atk:a.atk,def:a.def,crit:a.crit,maxHp:a.maxHp,id:a.id,model:a.model,name:a.name}))}
  return createHash('sha256').update(JSON.stringify(pick)).digest('hex').slice(0,32)
}

test('v1 兼容样本：前摇、三选一、胜败旧档恢复后下一步一致，未知版本明确拒绝',()=>{
  assert.deepEqual(fixture.samples.map(s=>s.name),['warning','choice','won','lost'])
  for(const sample of fixture.samples){
    const restored=restore(JSON.stringify(sample.run))
    assert.deepEqual(restore(save(restored)),restored,sample.name+' 往返')
    // 数值迁移会按比例换算生命；未迁移的单位保持原血量。
    restored.actors.forEach((a,i)=>{const s=sample.run.actors[i];if(a.maxHp===s.maxHp)assert.equal(a.hp,s.hp,sample.name+' 血量');else assert.ok(Math.abs(a.hp/a.maxHp-s.hp/s.maxHp)<0.01,sample.name+' 血量比例')})
    if(sample.name==='warning'){
      const boss=restored.actors[1]
      assert.equal(boss.action,'slam');assert.ok(boss.progress<IMPACT)
      for(let i=0;i<sample.probe.steps;i++)step(restored)
      assert.equal(digest(restored),sample.probe.digest,'前摇继续 120 帧')
    }else if(sample.name==='choice'){
      assert.equal(restored.phase,'choice');assert.equal(restored.choices.length,3)
      assert.equal(choose(restored,0),true);if((restored.phase as string)==='shop')assert.equal(shopLeave(restored),true);assert.equal(restored.room,1);assert.equal(restored.phase,'battle')
    }else{
      assert.equal(restored.phase,sample.name)
      assert.deepEqual(step(restored),[])
      assert.equal(digest(restored),sample.probe.digest)
    }
  }
  const unknown={...fixture.samples[0].run,version:999}
  assert.throws(()=>restore(JSON.stringify(unknown)),/无效存档/)
  assert.throws(()=>restore(JSON.stringify({...unknown,version:'1'})),/无效存档/)
})


test('锻王前摇断点继续时冲击只结算一次，命中后读档不重复触发',()=>{
  const run=createRun(2)
  start(run)
  for(let i=0;i<7200;i++){
    step(run)
    if(run.phase==='shop'&&run.shop){shopBuy(run,run.shop.findIndex(o=>o.kind==='upgrade'));if(run.actors[0].hp<=run.actors[0].maxHp*0.6)shopBuy(run,run.shop.findIndex(o=>o.kind==='heal'));shopLeave(run)}
    if(run.choices.length)choose(run,0)
    if(run.actors[1].action==='slam')break
  }
  const boss=run.actors[1]
  assert.equal(boss.action,'slam')
  const resumed=restore(save(run))
  let impacts=0
  for(let i=0;i<130;i++){
    const events=step(run)
    assert.deepEqual(step(resumed),events)
    if(events.some(e=>e.type==='fx'&&e.fx==='shock')){
      assert(boss.progress>=IMPACT)
      assert(!step(restore(save(run))).some(e=>e.type==='fx'&&e.fx==='shock'))
      impacts++
    }
  }
  assert.equal(impacts,1)
  assert.deepEqual(resumed,run)
})

test('三选一在读档后保持原序，重复提交不能多领取或额外换房',()=>{
  const run=createRun(2)
  start(run)
  for(let i=0;i<3000&&run.phase==='battle';i++)step(run)
  assert.equal(run.phase,'choice')
  const loaded=restore(save(run))
  assert.deepEqual(loaded.choices,run.choices)
  assert(choose(loaded,1))
  assert(!choose(loaded,1))
  if(loaded.phase==='shop')assert.equal(shopLeave(loaded),true)
  assert.equal(loaded.room,1)
  assert.deepEqual(loaded.upgrades,[run.choices[1]])
})
