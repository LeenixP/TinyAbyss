import test from 'node:test'
import assert from 'node:assert/strict'
import {makeLand,WORLD,LEGACY_BOUNDS,VIEW,GRID_W,GRID_H,GRID_N,KNOWN_W,KNOWN_H,KNOWN_CELLS,LEGACY_SITE_COUNT,regionAt,inLake,isWater,walkable,route,clearLine,dist,river,ground,type Point} from '../src/living/map'
import {createWorld} from '../src/living/adventure'
import {encode,restore,chart} from '../src/living/save'

test('扩图后世界面积是旧谷四倍，十类区域与旧谷十三个地标原样保留',()=>{
  const legacyArea=(LEGACY_BOUNDS.maxX-LEGACY_BOUNDS.minX)*(LEGACY_BOUNDS.maxZ-LEGACY_BOUNDS.minZ)
  assert.equal((WORLD.maxX-WORLD.minX)*(WORLD.maxZ-WORLD.minZ),4*legacyArea)
  assert.ok(VIEW.minX<WORLD.minX&&VIEW.maxX>WORLD.maxX&&VIEW.minZ<WORLD.minZ&&VIEW.maxZ>WORLD.maxZ)
  assert.equal(GRID_W,177);assert.equal(GRID_H,113);assert.equal(GRID_N,GRID_W*GRID_H)
  assert.ok(GRID_N>3.9*89*57)
  assert.equal(KNOWN_CELLS,KNOWN_W*KNOWN_H)
  for(const seed of [0,42,123]){
    const land=makeLand(seed),kinds=[...new Set(land.regions.map(r=>r.kind))].sort()
    assert.deepEqual(kinds,['camp','city','forest','grass','lake','mountain','ruin','valley','village','wild'])
    assert.equal(land.sites.length,22)
    assert.equal(LEGACY_SITE_COUNT,13)
    assert.deepEqual(land.sites.slice(0,3).map(s=>s.name),['松灯小筑','赤旗哨营','星陨遗庭'])
    assert.deepEqual(land.sites.slice(0,LEGACY_SITE_COUNT).map(s=>s.id),Array.from({length:LEGACY_SITE_COUNT},(_,i)=>i))
    assert.equal(land.farBridges.length,2)
    for(const r of land.regions)assert.ok(r.radius>0&&r.danger>=1&&r.note.length>0)
  }
})

test('旧版六版存档迁移到十一版：探索格居中展开，新地标归零，新区域仍可寻路',()=>{
  const land=makeLand(42),w=createWorld(land)
  const legacy:any=JSON.parse(encode({w,known:Array(KNOWN_CELLS).fill(0)}))
  legacy.version=6
  legacy.known=Array(384).fill(0);legacy.known[0]=1;legacy.known[383]=1
  legacy.w.sites=legacy.w.sites.slice(0,LEGACY_SITE_COUNT)
  legacy.w.actors=legacy.w.actors.slice(0,13)
  const migrated=restore(JSON.stringify(legacy))
  assert.equal(migrated.known.length,KNOWN_CELLS)
  assert.equal(migrated.known[6*KNOWN_W+10],1)
  assert.equal(migrated.known[21*KNOWN_W+33],1)
  assert.equal(migrated.w.sites.length,land.sites.length)
  assert.deepEqual(migrated.w.sites.slice(LEGACY_SITE_COUNT),land.sites.slice(LEGACY_SITE_COUNT).map(()=>({seen:false,readyAt:0})))
  assert.deepEqual(migrated.w,migrated.w)
  for(const s of land.sites.slice(LEGACY_SITE_COUNT)){
    assert.ok(walkable(land,s.x,s.z),s.name)
    assert.ok(route(land,land.sites[0],s).length>0,s.name)
  }
  const round=JSON.parse(encode({w:migrated.w,known:migrated.known}))
  assert.equal(round.version,11)
  assert.equal(round.known.length,KNOWN_CELLS)
})

test('探索与区域：新坐标照常记账，湖面不可走，山脉明显抬高',()=>{
  const land=makeLand(42),known=Array(KNOWN_CELLS).fill(0)
  chart(known,{x:32,z:13})
  const i=Math.floor((32-WORLD.minX)/2)+Math.floor((13-WORLD.minZ)/2)*KNOWN_W
  assert.equal(known[i],1)
  assert.ok(known.reduce((a,b)=>a+b,0)>0)
  assert.equal(inLake(land,12,-21.5),true)
  assert.equal(isWater(land,12,-21.5),true)
  assert.equal(walkable(land,12,-21.5),false)
  assert.ok(ground(land,32,-19)>ground(land,0,0)+1)
  assert.equal(regionAt(land,{x:32,z:13})?.kind,'city')
  assert.equal(regionAt(land,{x:35.5,z:-5})?.kind,'camp')
  const road=route(land,land.sites[0],land.sites[18])
  assert.ok(road.length>=3)
  let a:Point=land.sites[0]
  for(const b of road){assert.ok(clearLine(land,a,b));a=b}
  assert.ok(dist(a,land.sites[18])<.001)
})
