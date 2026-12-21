import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {cast,invalidTarget,aimStroke,miracleInput} from '../src/living/divine'
import {clearLine,dist,ground,isWater,makeLand,refreshLand,route,walkable,KNOWN_CELLS,type Land,type Point} from '../src/living/map'
import {encode,restore} from '../src/living/save'
import {replay} from '../src/living/cognition'

const known=Array(KNOWN_CELLS).fill(0)
const at=(x:number,z:number)=>({x,z})
const openLine=[at(-18,10),at(-15,10),at(-12,10)]
const raw=(kind:string,points:Point[],radius:number,strength:number)=>({kind,points,radius,strength} as any)

test('连续山脉叠加成形，坡度阻挡并迫使路线绕行，局部图重建与全量一致',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const base=ground(l,-15,10),before=structuredClone(l)
  const action=aimStroke('ridge',openLine,2.5,2)
  assert.equal(invalidTarget(w,l,action),'')
  assert.ok(cast(w,l,action))
  assert.equal(w.divine.strokes.length,1);assert.equal(l.strokes.length,1)
  const peak=ground(l,-15,10)
  assert.ok(peak>base+1.1,peak-base+' 应显著隆起')
  assert.ok(ground(l,-15,11.7)>base&&ground(l,-15,11.7)<peak,'山脚应连续过渡')
  assert.equal(ground(l,-15,13),ground(before,-15,13))
  assert.ok(!walkable(l,-15,10))
  assert.ok(!clearLine(l,at(-15,6),at(-15,14)))
  const path=route(l,at(-15,6),at(-15,14))
  assert.ok(path.length>0&&dist(path.at(-1)!,at(-15,14))<.01)
  assert.ok(path.some(p=>Math.abs(p.x+15)>1.2),'应绕开陡坡')
  assert.ok(path.every((p,i)=>walkable(l,p.x,p.z)&&(i===0?clearLine(l,at(-15,6),p):clearLine(l,path[i-1],p))))
  const clone=structuredClone(l);refreshLand(clone)
  assert.deepEqual(l.edges,clone.edges);assert.deepEqual(l.costs,clone.costs)
  assert.ok(cast(w,l,aimStroke('ridge',[at(-15,10),at(-15.5,10)],1.5,1)))
  assert.ok(ground(l,-15,10)>peak,'重复叠加应继续增高')
  assert.ok(cast(w,l,{kind:'undo'}))
  assert.ok(Math.abs(ground(l,-15,10)-peak)<1e-6)
  assert.ok(cast(w,l,{kind:'undo'}))
  assert.ok(Math.abs(ground(l,-15,10)-base)<1e-6)
  assert.equal(l.strokes.length,0)
  assert.deepEqual(l.edges,before.edges);assert.deepEqual(l.costs,before.costs)
})

test('半径与强度改变剖面尺度，不合法或受保护的连续笔迹整笔拒绝',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const far=at(-18,14.4),base=ground(l,far.x,far.z)
  assert.ok(cast(w,l,aimStroke('ridge',[at(-18,11)],2.5,1)))
  assert.equal(ground(l,-18,14.4),base)
  assert.ok(cast(w,l,aimStroke('ridge',[at(-18,11)],4,1)))
  assert.ok(ground(l,-18,14.4)>base+.03,'大半径应影响到更远处')
  const low=ground(l,-18,11)
  assert.ok(cast(w,l,aimStroke('ridge',openLine,2.5,3)))
  const high=ground(l,-15,10)
  assert.ok(high>low)
  assert.ok(ground(l,-18,11)>low,'高强度应抬得更高')
  const snapshot=structuredClone(w),rev=snapshot.divine.revision,light=snapshot.divine.light,count=snapshot.divine.strokes.length
  const bads=[
    raw('ridge',[],2.5,1),
    raw('ridge',[at(-15.2,10)],2.5,1),
    raw('ridge',[at(-99,10)],2.5,1),
    raw('ridge',[at(-20,10)],3,1),
    raw('ridge',[at(-20,10)],2.5,4),
    raw('ridge',Array.from({length:49},(_,i)=>at(-20+i*.25,12)),1.5,1),
    raw('ridge',[at(-14,4)],2.5,1),
    raw('ridge',[at(-4,10),at(4,10)],2.5,1)
  ]
  for(const bad of bads){
    assert.notEqual(invalidTarget(w,l,bad),'',bad.kind+' '+JSON.stringify(bad.points).slice(0,60))
    assert.ok(!cast(w,l,bad))
    assert.equal(w.divine.light,light);assert.equal(w.divine.revision,rev)
    assert.equal(w.divine.strokes.length,count)
    assert.deepEqual(w.divine.strokes,snapshot.divine.strokes)
  }
})

test('深渊下切形成陡壁与深水，通行、寻路和撤销保持一致',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const base=ground(l,-15,10)
  assert.ok(cast(w,l,aimStroke('canyon',openLine,2.5,3)))
  const bottom=ground(l,-15,10)
  assert.ok(bottom<base-1.4,'深渊应具有显著高差')
  assert.ok(!walkable(l,-15,10))
  assert.ok(isWater(l,-15,10),'低于水位的深坑应积水')
  assert.ok(!clearLine(l,at(-15,6),at(-15,14)))
  const path=route(l,at(-15,6),at(-15,14))
  assert.ok(path.length>0&&path.some(p=>Math.abs(p.x+15)>1.2))
  assert.ok(path.every((p,i)=>walkable(l,p.x,p.z)&&(i?clearLine(l,path[i-1],p):true)))
  const clone=structuredClone(l);refreshLand(clone)
  assert.deepEqual(l.edges,clone.edges);assert.deepEqual(l.costs,clone.costs)
  assert.ok(cast(w,l,{kind:'undo'}))
  assert.ok(Math.abs(ground(l,-15,10)-base)<1e-6)
  assert.equal(isWater(l,-15,10),false)
  assert.ok(walkable(l,-15,10))
})

test('平滑削缓坡面，局部复原只还原范围内地面，旧地貌可撤销恢复',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const base=ground(l,-15,10)
  assert.ok(cast(w,l,aimStroke('ridge',openLine,2.5,2)))
  const raised=ground(l,-15,10),far=ground(l,-12,10)
  assert.ok(cast(w,l,aimStroke('smooth',[at(-15,10)],2.5,3)))
  const softened=ground(l,-15,10)
  assert.ok(softened<raised-.8&&softened>base+.05)
  assert.ok(Math.abs(ground(l,-12,10)-far)<1e-6,'范围外的山脊不应被抚平')
  assert.ok(cast(w,l,aimStroke('erase',[at(-15,10)],2.5,2)))
  assert.ok(Math.abs(ground(l,-15,10)-base)<.05,'局部复原应恢复原地表')
  assert.ok(ground(l,-12,10)>base+.5,'局部复原不应抹去整条山脉')
  // 旧式山丘可撤销，局部复原也能清掉范围内旧圆笔刷并支持撤销。
  const l2=makeLand(42),w2=createWorld(l2)
  assert.ok(cast(w2,l2,{kind:'creative',enabled:true}))
  const g0=ground(l2,-16,10)
  assert.ok(cast(w2,l2,{kind:'hill',x:-16,z:10,radius:2}))
  const hillTop=ground(l2,-16,10)
  assert.ok(hillTop>g0)
  assert.ok(cast(w2,l2,aimStroke('erase',[at(-16,10)],1.5,1)))
  assert.equal(l2.earth.length,0)
  assert.ok(Math.abs(ground(l2,-16,10)-g0)<.02)
  assert.ok(cast(w2,l2,{kind:'undo'}))
  assert.equal(l2.earth.length,1)
  assert.ok(Math.abs(ground(l2,-16,10)-hillTop)<1e-6)
  assert.ok(cast(w2,l2,{kind:'undo'}))
  assert.equal(l2.earth.length,0)
  assert.ok(Math.abs(ground(l2,-16,10)-g0)<1e-6)
})

test('一笔山脉只扣一次星辉，自由创造可连续免消耗塑形，撤销空栈不生效',()=>{
  const l=makeLand(42),w=createWorld(l)
  const initial=w.divine.light,rev=w.divine.revision
  assert.ok(!cast(w,l,{kind:'undo'}))
  assert.equal(w.divine.light,initial);assert.equal(w.divine.revision,rev)
  assert.ok(cast(w,l,aimStroke('ridge',openLine,1.5,1)))
  assert.equal(w.divine.light,initial-2)
  assert.equal(w.divine.revision,rev+1)
  assert.equal(w.divine.used.ridge,0)
  assert.ok(cast(w,l,aimStroke('canyon',[at(-18,12),at(-16,12)],1.5,1)))
  assert.equal(w.divine.light,initial-4)
  assert.ok(cast(w,l,aimStroke('smooth',[at(-15,10)],1.5,1)))
  assert.equal(w.divine.light,initial-5)
  const light=w.divine.light,count=w.divine.strokes.length
  assert.ok(cast(w,l,{kind:'undo'}))
  assert.equal(w.divine.light,light)
  assert.equal(w.divine.strokes.length,count-1)
  assert.equal(w.divine.used.undo,0)
  const bad=structuredClone(w)
  bad.divine.light=0
  assert.ok(!cast(bad,l,aimStroke('ridge',[at(-18,8)],1.5,1)))
  assert.deepEqual(bad.divine.strokes,w.divine.strokes)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  const freeLight=w.divine.light,freeRev=w.divine.revision
  for(let i=0;i<12;i++)assert.ok(cast(w,l,aimStroke('ridge',openLine,1.5,1)))
  assert.equal(w.divine.light,freeLight)
  assert.equal(w.divine.strokes.length,count+11)
  assert.equal(w.divine.revision,freeRev+12)
  assert.ok(walkable(l,w.hero.x,w.hero.z)&&route(l,l.sites[0],l.sites[1]).length>0)
})

test('连续笔迹与撤销随存档往返、可固定步重放，七版旧档原位迁移并拒绝伪造数据',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  assert.ok(cast(w,l,aimStroke('ridge',openLine,2.5,2)))
  assert.ok(cast(w,l,aimStroke('smooth',[at(-15,10)],2.5,1)))
  assert.ok(cast(w,l,{kind:'undo'}))
  assert.ok(cast(w,l,aimStroke('canyon',[at(-18,8),at(-16,8)],1.5,2)))
  for(let i=0;i<40;i++)step(w,l)
  const rawSave=encode({w,known})
  const parsed=JSON.parse(rawSave)
  assert.equal(parsed.version,11)
  const copy=restore(rawSave)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,l.edges)
  assert.deepEqual(copy.land.costs,l.costs)
  assert.ok(Math.abs(ground(copy.land,-15,10)-ground(l,-15,10))<1e-9)
  const record=w.mind.records.find(r=>r.goal==='miracle-canyon')
  assert.ok(record&&miracleInput(record))
  assert.deepEqual(miracleInput(record),aimStroke('canyon',[at(-18,8),at(-16,8)],1.5,2))
  assert.deepEqual(replay(makeLand(42),w.mind.records,Math.round(w.time*30)),w)
  const bads=[
    (d:any)=>d.strokes[0].kind='lava',
    (d:any)=>d.strokes[0].radius=3,
    (d:any)=>d.strokes[0].strength=4,
    (d:any)=>d.strokes[0].points[0].x=99,
    (d:any)=>d.strokes[0].points[0].x=-15.2,
    (d:any)=>d.strokes[0].points=[],
    (d:any)=>d.strokes[0].points=[{x:-14,z:4}],
    (d:any)=>d.strokes=Array.from({length:97},()=>structuredClone(w.divine.strokes[0])),
    (d:any)=>d.undo=[{kind:'lava'}],
    (d:any)=>d.undo={}
  ]
  for(const patch of bads){
    const bad=JSON.parse(rawSave);patch(bad.w.divine)
    assert.throws(()=>restore(JSON.stringify(bad)))
  }
  // 七版旧档没有笔迹字段，读取后补空并保留旧圆形地貌。
  const oldLand=makeLand(7),oldWorld=createWorld(oldLand)
  assert.ok(cast(oldWorld,oldLand,{kind:'creative',enabled:true}))
  assert.ok(cast(oldWorld,oldLand,{kind:'hill',x:-15,z:10,radius:2}))
  const legacy=JSON.parse(encode({w:oldWorld,known}))
  legacy.version=7
  legacy.w.actors=legacy.w.actors.slice(0,13)
  delete legacy.w.divine.strokes;delete legacy.w.divine.undo
  for(const k of ['ridge','canyon','smooth','erase','undo'])delete legacy.w.divine.used[k]
  const migrated=restore(JSON.stringify(legacy))
  assert.equal(migrated.w.divine.strokes.length,0)
  assert.deepEqual(migrated.w.divine.undo,[])
  assert.equal(migrated.w.divine.terrain.length,1)
  for(const k of ['ridge','canyon','smooth','erase','undo'] as const)assert.equal(migrated.w.divine.used[k],-1)
  assert.ok(ground(migrated.land,-15,10)>originalSafe(oldLand))
})
function originalSafe(l:Land){
  const copy={...l,earth:[],strokes:[]}
  return ground(copy,-15,10)
}
