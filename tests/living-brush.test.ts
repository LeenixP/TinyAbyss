import assert from 'node:assert/strict'
import test from 'node:test'
import {createWorld,step} from '../src/living/adventure'
import {cast,aimAt,invalidTarget} from '../src/living/divine'
import {clearLine,ground,makeLand,route,walkable,refreshLand,gridSlot,fordSite,KNOWN_CELLS} from '../src/living/map'
import {encode,restore} from '../src/living/save'
import {replay} from '../src/living/cognition'
import {legalPlot,syncPlots} from '../src/living/village-land'

const known=Array(KNOWN_CELLS).fill(0)
test('种子 123 改地后读档，守望塔清掉的树不再挡住林鹿，塔身仍不可穿越',()=>{
  const l=makeLand(123),w=createWorld(l),deer=w.actors[0]
  assert.ok(cast(w,l,aimAt(w,l,'pond',{x:-17.5,z:10.5},1.5)))
  Object.assign(deer,{x:-11.8,z:9.2})
  assert.ok(!walkable(l,deer.x,deer.z))
  w.village.plots.push({kind:'tower',x:-11,z:10.5,level:1,stage:4,work:0,hp:100,uses:0,
    finished:0,usedAt:0,wood:0,ore:0})
  syncPlots(l,w.village.plots)
  assert.ok(walkable(l,deer.x,deer.z))
  const b=restore(encode({w,known}))
  assert.deepEqual(b.w,w)
  assert.deepEqual(b.land.edges,l.edges)
  Object.assign(deer,{x:-11,z:10.5})
  assert.throws(()=>restore(encode({w,known})))
})
test('种子 7 南滩沉降后保留已倒下的狼，仍要求活物和重生点可通行',()=>{
  const l=makeLand(7),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'ford',id:2}))
  const p=fordSite(l,2),wolf=w.actors.find(a=>a.kind==='wolf')!
  Object.assign(wolf,{x:p.x,z:p.z,route:[],target:-1,action:'idle'})
  assert.ok(walkable(l,wolf.x,wolf.z))
  assert.ok(cast(w,l,{kind:'bolt',x:p.x,z:p.z}))
  for(let i=0;i<32;i++)step(w,l)
  assert.equal(wolf.hp,0)
  assert.ok(cast(w,l,{kind:'sink',id:2}))
  assert.ok(!walkable(l,wolf.x,wolf.z))
  const b=restore(encode({w,known}))
  assert.deepEqual(b.w,w)
  fallenCheck(b.w.actors,wolf.id)
  const forged=structuredClone(w)
  const acting=forged.actors.find(a=>a.id===wolf.id)!
  acting.hp=1;acting.action='idle'
  assert.throws(()=>restore(encode({w:forged,known})))
  for(let i=0;i<990;i++)step(b.w,b.land)
  const revived=b.w.actors.find(a=>a.id===wolf.id)!
  assert.ok(walkable(b.land,revived.x,revived.z))
})
function fallenCheck(actors:Array<{id:number,hp:number}>,id:number){assert.equal(actors.find(a=>a.id===id)!.hp,0)}
test('山丘和池塘改变连续碰撞与通行图，平路减费，恢复地貌不损失旧路',()=>{
  for(const k of ['hill','pond','path'] as const){
    const l=makeLand(42),w=createWorld(l),p={x:-16,z:10},before=structuredClone(l)
    const h=ground(l,p.x,p.z)
    const a=aimAt(w,l,k,p,2)
    const err=invalidTarget(w,l,a)
    assert.equal(err,'')
    assert.ok(cast(w,l,a))
    assert.equal(walkable(l,p.x,p.z),k==='path')
    if(k==='path')assert.equal(l.costs[gridSlot(-16,10)],1)
    else {
      assert.equal(ground(l,p.x,p.z)>h,k==='hill')
      assert.ok(!clearLine(l,{x:-18,z:10},{x:-14,z:10}))
    }
    const full=structuredClone(l);refreshLand(full)
    assert.deepEqual(full.edges,l.edges)
    assert.deepEqual(full.costs,l.costs)
    assert.ok(cast(w,l,aimAt(w,l,'restore',p)))
    assert.deepEqual(l,before)
  }
})
test('拒绝占用与叠放，不扣星辉。笔刷避开工地，读档和神迹重演一致',()=>{
  const l=makeLand(42),w=createWorld(l)
  const old=structuredClone(w)
  for(const p of [w.hero,l.sites[4],l.bridges[0],w.actors[2],{x:43.5,z:-27.5}]){
    assert.ok(!cast(w,l,aimAt(w,l,'hill',p,2)))
  }
  assert.deepEqual(w,old)
  const p={x:-18,z:9}
  assert.ok(legalPlot(l,p,[]))
  const action=aimAt(w,l,'pond',p,1.5)
  assert.equal(invalidTarget(w,l,action),'')
  assert.ok(cast(w,l,action))
  assert.ok(!legalPlot(l,p,[])&&!cast(w,l,aimAt(w,l,'path',p,2)))
  for(let i=0;i<4500;i++)step(w,l)
  assert.deepEqual(replay(makeLand(42),w.mind.records,4500),w)
  const saved=encode({w,known}),b=restore(saved)
  assert.deepEqual(b.land.edges,l.edges)
  for(let i=0;i<3000;i++){step(w,l);step(b.w,b.land)}
  assert.deepEqual(b.w,w)
  for(const s of l.sites)assert.ok(route(l,w.hero.spawn,s).length)
  for(const patch of [{x:0},{radius:50},{kind:'lava'},{z:999}]){
    const bad=JSON.parse(saved)
    Object.assign(bad.w.divine.terrain[0],patch)
    assert.throws(()=>restore(JSON.stringify(bad)))
  }
})
