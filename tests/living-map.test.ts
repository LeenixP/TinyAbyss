import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLand, walkable, route, dist, clearLine, height, river } from '../src/living/map'

test('生成可重放，所有地标都能走到，过河只能走桥面',()=>{
  for(let seed=0;seed<40;seed++){
    const land=makeLand(seed), home=land.sites[0]
    assert.deepEqual(makeLand(seed).trees,land.trees)
    assert.equal(walkable(land,river(land,0),0),false)
    for(const p of land.bridges) assert.equal(height(land,p.x,p.z),.46)
    for(const end of land.sites.slice(1)){
      assert.ok(walkable(land,end.x,end.z))
      let a={x:home.x,z:home.z}, crossed=false
      for(const b of route(land,a,end)){
        assert.ok(clearLine(land,a,b))
        for(let j=0;j<=100;j++){
          const x=a.x+(b.x-a.x)*j/100,z=a.z+(b.z-a.z)*j/100
          if(Math.abs(x-river(land,z))<1.45){
            crossed=true
            assert.ok([...land.bridges,...land.farBridges].some(c=>Math.abs(c.z-z)<1.2))
          }
        }
        a=b
      }
      assert.ok(dist(a,end)<.001,seed+' '+end.name)
      if(end.x>4) assert.ok(crossed)
    }
  }
})
test('非法目的地就近上岸，建筑、树干与山石不可穿越',()=>{
  const land=makeLand(42)
  for(const p of [...land.rocks,...land.trees,{x:-14,z:1.85}])assert.ok(!walkable(land,p.x,p.z))
  for(const p of [{x:river(land,0),z:0},{x:-14,z:1.85},{x:50,z:-10}]){
    const end=route(land,land.sites[0],p).at(-1)!
    assert.ok(walkable(land,end.x,end.z))
  }
})

test('斜切南桥出口即使两个端点可达也不能越过栏杆',()=>{
  const land=makeLand(42),z=5.83,x=river(land,z)+2.04
  const a={x:x-.03,z:z-.03},b={x:x+.04,z:z+.04}
  assert.ok(walkable(land,a.x,a.z)&&walkable(land,b.x,b.z))
  assert.equal(clearLine(land,a,b),false)
})
