/** 望河城与七类中立单位三十分钟长测：经济、关系、人员与存档稳定性。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,walkable,KNOWN_CELLS} from '../src/living/map'
import {relationBetween} from '../src/living/city'
import {encode,restore} from '../src/living/save'

const seeds=[42,7,123],known=Array(KNOWN_CELLS).fill(0),report=[]
for(const seed of seeds){
  const land=makeLand(seed),w=createWorld(land),start=Date.now()
  for(let i=0;i<30*1800;i++)step(w,land)
  const c=w.city
  const guards=w.actors.filter(a=>a.kind==='guard'&&a.hp>0).length
  const neutrals=w.actors.filter(a=>a.kind==='neutral'&&a.hp>0).length
  assert.ok(c.citizens>=5,'城市人口异常: '+c.citizens)
  assert.equal(guards,3,'城卫应可补回至 3 人')
  assert.ok(guards+neutrals>=8,'城市与中立人员不应大量消失')
  assert.ok(c.trades>=10,'长途交易不足: '+c.trades)
  assert.ok(c.deliveries>=50,'城内入库不足: '+c.deliveries)
  assert.ok(c.escorts>=5&&c.incidents>=1,'应有真实护送与遭遇')
  assert.ok(c.facilities.wall>0&&c.facilities.gate>0&&c.facilities.keep>0)
  assert.equal(relationBetween(w,'valley','city'),'neutral')
  assert.equal(relationBetween(w,'city','tribe'),'hostile')
  assert.equal(relationBetween(w,'city','free'),'friendly')
  for(const a of w.actors.slice(34))if(a.hp)assert.ok(walkable(land,a.x,a.z),'城市角色离开可行地面')
  const raw=encode({w,known}),copy=restore(raw)
  assert.deepEqual(copy.w,w)
  assert.deepEqual(copy.land.edges,land.edges)
  const row={seed,ms:Date.now()-start,citizens:c.citizens,guards,neutrals,trades:c.trades,deliveries:c.deliveries,aids:c.aids,escorts:c.escorts,
    migrations:c.migrations,incidents:c.incidents,food:c.food,wood:c.wood,ore:c.ore,goods:c.goods,coins:c.coins,
    facilities:c.facilities,bytes:new TextEncoder().encode(raw).length}
  console.log(JSON.stringify(row))
  report.push(row)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/city-soak.json',JSON.stringify(report,null,2))
console.log('city soak ok')