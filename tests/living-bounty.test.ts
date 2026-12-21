import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {aimAt,cast,consumeBounty,knownBounty,miracleInput} from '../src/living/divine'
import {makeLand,fordSite,KNOWN_CELLS} from '../src/living/map'
import {encode,restore} from '../src/living/save'
import {replay} from '../src/living/cognition'

const known=Array(KNOWN_CELLS).fill(0)
test('丰林和矿脉仅恢复匹配的采集点，亲眼发现后才记住额外产出，三轮耗尽',()=>{
  const land=makeLand(42),w=createWorld(land)
  for(const kind of ['forest','vein'] as const){
    const site=land.sites[kind==='forest'?9:11]
    const {x,z,id}=site
    w.sites[id].readyAt=30
    const before=structuredClone(w)
    assert.ok(!cast(w,land,{kind,x:0,z:0}))
    assert.ok(!cast(w,land,{kind:kind==='forest'?'vein':'forest',x,z}))
    assert.deepEqual(w,before)
    const a=aimAt(w,land,kind,{x:x-.4,z:z+.5})
    assert.ok(cast(w,land,a))
    assert.deepEqual(miracleInput(w.mind.records.at(-1)!),a)
    assert.equal(w.sites[id].readyAt,w.time)
    assert.equal(knownBounty(w,id),false)
    assert.equal(knownBounty(w,id,true),false)
    assert.equal(w.sites[id].seen,false)
    const old={x:w.hero.x,z:w.hero.z}
    Object.assign(w.hero,{x,z})
    step(w,land)
    assert.equal(knownBounty(w,id),true)
    assert.equal(knownBounty(w,id,true),false)
    assert.ok(w.mind.memories.some(m=>m.kind==='miracle'&&m.site===id))
    assert.deepEqual(restore(encode({w,known})).w,w)
    assert.deepEqual(Array.from({length:4},()=>consumeBounty(w,id)),[1,1,1,0])
    assert.equal(knownBounty(w,id),false)
    Object.assign(w.hero,old)
  }
})

test('丰产神力可重演，拒绝非法地标、剩余采集次数和视野标记',()=>{
  const land=makeLand(42),w=createWorld(land)
  assert.ok(cast(w,land,aimAt(w,land,'forest',land.sites[3])))
  assert.ok(cast(w,land,aimAt(w,land,'vein',land.sites[8])))
  for(let i=0;i<120;i++)step(w,land)
  assert.deepEqual(replay(makeLand(42),w.mind.records,120),w)
  for(const change of [{bounties:{3:4}},{bounties:{4:1}},{bounties:{40:1}},{richHero:4},{richNpc:-1}]){
    const raw=JSON.parse(encode({w,known}))
    Object.assign(raw.w.divine,change)
    assert.throws(()=>restore(JSON.stringify(raw)))
  }
})

test('新居民过河时石道不能沉入水中',()=>{
  const land=makeLand(42),w=createWorld(land)
  assert.ok(cast(w,land,{kind:'ford',id:0}))
  w.time=2
  Object.assign(w.village.npc,fordSite(land,0))
  assert.ok(!cast(w,land,{kind:'sink',id:0}))
})
