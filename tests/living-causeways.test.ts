import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {causeways} from '../src/living/causeways'
import {clearLine,dist,fordSite,ground,height,makeLand,nearestLand,river,route,setFords,walkable,type Land,type Point} from '../src/living/map'

function length(land:Land,start:Point,end:Point){
  let n=0,a=start
  for(const b of route(land,start,end)){
    assert.ok(clearLine(land,a,b))
    for(let i=0;i<=100;i++)assert.ok(walkable(land,a.x+(b.x-a.x)*i/100,a.z+(b.z-a.z)*i/100))
    n+=dist(a,b)
    a=b
  }
  assert.ok(dist(a,end)<.001)
  return n
}

test('40 个种子的三处石道都能各自缩短跨河路径，撤销恢复原通行图',()=>{
  for(let seed=0;seed<40;seed++){
    const l=makeLand(seed)
    const before=structuredClone(l)
    assert.equal(l.fordMask,0)
    for(const [id,z] of [-1,-12,11].entries()){
      const {x}=fordSite(l,id)
      assert.equal(x,river(l,z))
      assert.equal(height(l,x,z),ground(l,x,z))
      const a=nearestLand(l,{x:x-3.4,z}),b=nearestLand(l,{x:x+3.4,z})
      const detour=length(l,a,b)
      assert.ok(!clearLine(l,a,b))
      setFords(l,1<<id)
      assert.equal(height(l,x,z),.46)
      assert.equal(l.bridges.length,2)
      assert.ok(length(l,a,b)<detour-1,'石道未生效 '+seed+' / '+id)
      assert.ok(clearLine(l,{x:x-2.1,z},{x:x+2.1,z}))
      for(const j of [0,1,2]){
        const p=fordSite(l,j)
        assert.equal(walkable(l,p.x,p.z),j===id)
      }
      for(const side of [-1,1]){
        const v=z+side*.83,u=river(l,v)+2.04
        const inner={x:u-.03,z:v-side*.03},outer={x:u+.04,z:v+side*.04}
        assert.ok(walkable(l,inner.x,inner.z)&&walkable(l,outer.x,outer.z))
        assert.ok(!clearLine(l,inner,outer)&&!clearLine(l,outer,inner))
      }
      setFords(l,0)
      assert.deepEqual(l,before)
    }
  }
})

test('一次恢复与逐次施放结果一致，拒绝非法河段与位掩码',()=>{
  const l=makeLand(42),copy=makeLand(42)
  setFords(l,2)
  setFords(l,6)
  setFords(l,7)
  setFords(copy,7)
  setFords(copy,7)
  assert.deepEqual(copy,l)
  for(const id of [-1,3,NaN,.5])assert.throws(()=>fordSite(l,id))
  for(const mask of [-1,8,NaN,.5])assert.throws(()=>setFords(l,mask))
  assert.deepEqual(copy,l)
})

test('反复升降、交错恢复三处石道，所有保留段与双桥通行不变',()=>{
  const l=makeLand(42)
  for(const mask of [1,3,7,5,4,6,2,7,0,5,7,6,3,1,0]){
    setFords(l,mask)
    const fresh=makeLand(42)
    setFords(fresh,mask)
    assert.deepEqual(l,fresh)
    for(const b of l.bridges)assert.ok(walkable(l,b.x,b.z))
    for(const i of [0,1,2]){
      const {x,z}=fordSite(l,i)
      const active=!!(mask&(1<<i))
      assert.equal(walkable(l,x,z),active)
      assert.equal(clearLine(l,{x:x-2.1,z},{x:x+2.1,z}),active)
    }
  }
})

test('石道、浪花和药花仅消费当前模拟状态，多次升降和补充药草不堆叠资源',()=>{
  const l=makeLand(42),root=new Group(),render=causeways(root,l)
  const frame:Parameters<typeof render>[0]={
    time:0,divine:{fords:[-1,-1,-1],sunkAt:[-1,-1,-1],groves:[]}
  }
  const {fords,sunkAt,groves}=frame.divine
  const visible=()=>{
    render(frame,false)
    let n=0
    root.traverseVisible(obj=>{if(obj instanceof Mesh)n++})
    return n
  }
  assert.equal(visible(),0)
  for(let i=0;i<10;i++){
    fords[0]=frame.time
    frame.time++
    assert.ok(visible()>0)
    fords[0]=-1
    sunkAt[0]=frame.time
    frame.time+=.4
    assert.ok(visible()>0)
    frame.time++
    assert.equal(visible(),0)
  }
  assert.equal(l.fordMask,0)
  groves.push({x:-11,z:4,charges:3,start:0,next:0,regrow:0})
  const before=structuredClone(frame)
  const flowers=visible()
  groves[0].charges=0
  const grass=visible()
  assert.ok(grass>0&&grass<flowers)
  groves[0].charges=3
  assert.equal(visible(),flowers)
  assert.deepEqual(frame,before)
  groves.pop()
  assert.equal(visible(),0)
})
