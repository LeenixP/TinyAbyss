import assert from 'node:assert/strict'
import test from 'node:test'
import { createWorld,step,type World } from '../src/living/adventure'
import { applyCandidate,makeRequest,replay } from '../src/living/cognition'
import { markdown } from '../src/living/chronicle'
import { makeLand } from '../src/living/map'
import { answer,oracle } from '../src/living/oracle'
import { perceive } from '../src/living/perception'

function building(){
  const l=makeLand(42),w=createWorld(l)
  for(let n=0;n<30*300&&!w.village.project;n++)step(w,l)
  assert.ok(w.village.project)
  return {l,w}
}
test('在建项目进入洛安的神谕与感知，不传递禾音的私人见闻，也不与行商共享',()=>{
  const {w,l}=building()
  w.village.npc.memory.unshift({time:w.time,text:'只记在禾音心里'})
  const r=perceive(w,l,'hero')
  assert.ok(r.project)
  assert.ok(!JSON.stringify(r).includes('只记在禾音心里'))
  assert.ok(!('project' in perceive(w,l,'merchant')))
  const home=oracle(w,l).find(o=>o.id.endsWith('-home'))
  assert.ok(home&&home.label.includes(r.project))
  const paid=(world:World)=>structuredClone([world.stock,world.bag,world.village.plots])
  const before=paid(w)
  answer(w,l,home.id)
  assert.equal(w.mind.advice?.id,'home')
  assert.deepEqual(paid(w),before)
  assert.equal(w.mind.history[0].choice,home.label)
  assert.ok(markdown(w).includes(r.project))
})
test('换工程后丢弃旧提案，存档中间点仍可重建工地路网并重演',()=>{
  const {l,w}=building(),start=structuredClone(w)
  const r=makeRequest(w,l,'reaction')
  const other=structuredClone(w)
  other.village.project=null
  assert.equal(applyCandidate(other,l,r,{task:'reaction',message:'我想再加把劲。'}),false)
  const advice=oracle(w,l).find(o=>o.id.endsWith('-home'))!
  answer(w,l,advice.id)
  for(let i=0;i<900;i++)step(w,l)
  assert.deepEqual(replay(l,w.mind.records,Math.round(w.time*30),start),w)
})
test('补句不虚构施工成果，不冒名，陌生人不入心声，拒绝连续相同补句',()=>{
  const l=makeLand(42),w=createWorld(l)
  const speak=()=>answer(w,l,oracle(w,l)[0].id)
  speak()
  const req=makeRequest(w,l,'dialogue')
  const result=(message:string)=>({task:'dialogue' as const,message})
  for(const line of ['我建好了麦田。','我就是禾音。','我和禾音约好明天见。','我已经盖好整座谷仓。','我看见远处的禾音在收麦子。']){
    assert.ok(!applyCandidate(w,l,req,result(line)),line)
  }
  const repeated=result('我得留神脚下的碎石。')
  assert.ok(applyCandidate(w,l,req,repeated))
  speak()
  assert.equal(applyCandidate(w,l,makeRequest(w,l,'dialogue'),repeated),false)
})
test('连续两次托付保留意愿，洛安会结合处境作答',()=>{
  const {w,l}=building()
  const trust=()=>answer(w,l,oracle(w,l).find(o=>o.id.endsWith('-trust'))!.id)
  const first=trust(),second=trust()
  assert.notEqual(first,second)
  assert.equal(w.mind.advice,null)
  assert.equal(w.stance,'balanced')
})
