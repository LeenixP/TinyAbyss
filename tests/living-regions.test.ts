import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step,LEGACY_ACTOR_COUNT} from '../src/living/adventure'
import {makeLand,route,walkable,regionAt,siteYield,KNOWN_CELLS,LEGACY_BOUNDS,dist,type Land} from '../src/living/map'
import {encode,restore} from '../src/living/save'
import {frontier,observeRoad,surveyCount} from '../src/living/mind'

const known=Array(KNOWN_CELLS).fill(0)

test('外层区域生成各自活动的生灵，镜头无关的固定步仍持续推进',()=>{
  const l=makeLand(42),w=createWorld(l)
  assert.equal(LEGACY_ACTOR_COUNT,13)
  assert.ok(w.actors.length>LEGACY_ACTOR_COUNT)
  const outer=w.actors.slice(LEGACY_ACTOR_COUNT)
  const regions=new Set(outer.map(a=>regionAt(l,a.spawn)?.kind))
  for(const kind of ['forest','mountain','lake','grass','wild','camp','ruin'] as const)assert.ok(regions.has(kind),'缺少外层活动区域 '+kind)
  const kinds=new Set(outer.map(a=>a.kind))
  for(const kind of ['deer','wolf','goblin','archer'] as const)assert.ok(kinds.has(kind),'缺少外层生灵 '+kind)
  const before=outer.map(a=>({x:a.x,z:a.z,action:a.action,hp:a.hp,route:a.route.length}))
  for(let i=0;i<30*45;i++)step(w,l)
  const active=outer.filter((a,i)=>dist(a,before[i])>.6||a.action!==before[i].action||a.hp!==before[i].hp||a.route.length!==before[i].route).length
  assert.ok(active>=3,'外层生灵应持续自主活动，实际 '+active)
  for(const a of w.actors)if(a.hp)assert.ok(walkable(l,a.x,a.z),a.kind+' 离开可通行地面')
})

test('区域地标按地貌提供真实产出加成，旧谷地标保持原产出',()=>{
  const l=makeLand(42)
  assert.ok(surveyCount>12)
  const bonus=(id:number)=>{const y=siteYield(l,l.sites[id]);return [y.bonus,y.region?.kind]}
  assert.deepEqual(bonus(3),[0,undefined])
  assert.deepEqual(bonus(13),[2,'forest'])
  assert.deepEqual(bonus(14),[2,'mountain'])
  assert.deepEqual(bonus(20),[2,'lake'])
  assert.deepEqual(bonus(15),[1,'grass'])
  assert.deepEqual(bonus(18),[1,'village'])
  assert.deepEqual(bonus(16),[3,'ruin'])
  const gather=(siteId:number,kind:'wood'|'ore'|'herb'|'gold')=>{
    const land=makeLand(42),w=createWorld(land),site=land.sites[siteId]
    for(const a of w.actors){a.hp=0;a.action='down';a.target=-1;a.route=[];a.respawnAt=999}
    w.sites[siteId].seen=true;w.sites[siteId].readyAt=0
    Object.assign(w.hero,{x:site.x,z:site.z,action:'gather',since:w.time-2,target:-1,route:[]})
    w.site=siteId;w.goal={x:site.x,z:site.z};w.restUntil=0
    step(w,land)
    return w.bag[kind]
  }
  assert.equal(gather(13,'wood')-gather(3,'wood'),2,'密林古木应比旧谷多产 2 份')
  assert.equal(gather(14,'ore')-gather(8,'ore'),2,'霜脊矿坑应多产 2 份矿石')
  assert.equal(gather(20,'herb')-gather(4,'herb'),2,'月镜药岸应多产 2 份草药')
})

test('踏勘延伸到外层区域，真实抵达后记入测绘并发现外层地标',()=>{
  const l=makeLand(42),w=createWorld(l)
  w.mind.surveyed=Array.from({length:12},(_,i)=>i)
  assert.equal(w.bow,false)
  assert.equal(frontier(w,l),null,'未取得星枝弓前不贸然踏出旧谷')
  w.bow=true
  const next=frontier(w,l)
  assert.ok(next,'旧谷踏遍后仍应有外层踏勘点')
  const inLegacy=next.x>=LEGACY_BOUNDS.minX&&next.x<=LEGACY_BOUNDS.maxX&&next.z>=LEGACY_BOUNDS.minZ&&next.z<=LEGACY_BOUNDS.maxZ
  assert.equal(inLegacy,false,'外层踏勘点应位于旧谷之外')
  const path=route(l,w.hero,next)
  assert.ok(path.length>0&&dist(path.at(-1)!,next)<.01)
  assert.ok(path.some(p=>Math.abs(p.x)>LEGACY_BOUNDS.maxX||Math.abs(p.z)>LEGACY_BOUNDS.maxZ),'跨区路线应实际走出旧谷')
  Object.assign(w.hero,{x:next.x,z:next.z,action:'idle',target:-1,route:[]})
  observeRoad(w,l)
  assert.ok(w.mind.surveyed.length>=13,'抵达外层踏勘点应记入测绘')
  const far=l.sites[13]
  w.sites[13].seen=false
  Object.assign(w.hero,{x:far.x,z:far.z,action:'idle',target:-1,route:[],since:w.time})
  step(w,l)
  assert.equal(w.sites[13].seen,true,'走到外层地标附近应真正发现它')
})

test('新版存档保存外层生灵与活动，八版旧档原位迁移并补齐角色',()=>{
  const l=makeLand(42),w=createWorld(l)
  for(let i=0;i<120;i++)step(w,l)
  const raw=encode({w,known}),parsed=JSON.parse(raw)
  assert.equal(parsed.version,10)
  const copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.equal(copy.w.actors.length,w.actors.length)
  const legacy=JSON.parse(raw)
  legacy.version=8
  legacy.w.actors=legacy.w.actors.slice(0,LEGACY_ACTOR_COUNT)
  const migrated=restore(JSON.stringify(legacy))
  assert.equal(migrated.w.actors.length,w.actors.length)
  assert.deepEqual(migrated.w.actors.slice(0,LEGACY_ACTOR_COUNT),w.actors.slice(0,LEGACY_ACTOR_COUNT))
  const added=migrated.w.actors.slice(LEGACY_ACTOR_COUNT)
  assert.ok(added.some(a=>!['valley'].includes(regionAt(migrated.land,a.spawn)?.kind??'')))
  const bad=JSON.parse(raw);bad.w.actors.pop()
  assert.throws(()=>restore(JSON.stringify(bad)))
  const forged=JSON.parse(raw);forged.w.actors[LEGACY_ACTOR_COUNT].spawn.x=0
  assert.throws(()=>restore(JSON.stringify(forged)))
})
