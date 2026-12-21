import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,dist,KNOWN_CELLS} from '../src/living/map'
import {cityCaps,cityHousing,cityFacilityPoint,qimuDemand} from '../src/living/city'
import {tribeCaps} from '../src/living/tribe'
import {usable} from '../src/living/village-plan'
import {door} from '../src/living/village-types'
import {homecoming} from '../src/living/expedition'
import {encode,restore} from '../src/living/save'

const known=Array(KNOWN_CELLS).fill(0)

test('望河城按需修缮设施，民居粮仓达标且满仓时才有新住户，人口受民居上限约束',()=>{
  const l=makeLand(42),w=createWorld(l),c=w.city
  c.food=cityCaps(c).food;c.nextMeal=0
  step(w,l)
  assert.equal(c.citizens,6,'设施未达标时不应添丁')
  c.facilities.houses=96;c.facilities.granary=96;c.food=cityCaps(c).food;c.nextMeal=0
  step(w,l)
  assert.equal(c.citizens,7,'民居粮仓达标且满仓时应迁入新住户')
  assert.ok(w.log.some(e=>e.text.includes('新住户')))
  assert.equal(cityHousing(c),7)
  c.food=cityCaps(c).food;c.nextMeal=0;step(w,l)
  assert.equal(c.citizens,7,'人口达到民居上限后不再增长')
  c.facilities.houses=100;c.facilities.granary=100;c.food=cityCaps(c).food;c.nextMeal=0;step(w,l)
  assert.equal(c.citizens,8)
  c.food=cityCaps(c).food;c.nextMeal=0;step(w,l)
  assert.equal(c.citizens,8)
  // 工匠用备料逐步维护设施
  const l2=makeLand(42),w2=createWorld(l2),c2=w2.city,sum0=Object.values(c2.facilities).reduce((a,b)=>a+b,0)
  for(let i=0;i<30*90;i++)step(w2,l2)
  assert.ok(c2.repairs>0,'工匠应开始修缮设施')
  assert.ok(Object.values(c2.facilities).reduce((a,b)=>a+b,0)>sum0,'设施耐久应被真实修高')
})

test('望河城与栖木集按需运输：满仓不计无效入库，无需求不空跑，栖木集货物与金币受控',()=>{
  const l=makeLand(42),w=createWorld(l),c=w.city
  const caps=cityCaps(c),farmer=w.actors.find(a=>a.id===41)!,fp=c.people.find(p=>p.id===41)!
  c.food=caps.food
  Object.assign(farmer,{x:cityFacilityPoint('granary').x,z:cityFacilityPoint('granary').z,route:[],action:'idle',nextAt:0})
  fp.carry=2;fp.carryKind='food';fp.home='city'
  const deliveries=c.deliveries
  step(w,l)
  assert.equal(c.deliveries,deliveries,'粮仓满时交付不计入库')
  assert.equal(c.food,caps.food)
  // 没有货物/粮木需求时行商原地歇脚
  const trader=w.actors.find(a=>a.id===38)!,tp=c.people.find(p=>p.id===38)!
  c.qimu.goods=6;c.wood=caps.wood;c.food=caps.food;c.ore=caps.ore;c.qimu.wood=24;c.qimu.food=24
  tp.carry=0;tp.carryKind=null
  Object.assign(trader,{x:cityFacilityPoint('market').x,z:cityFacilityPoint('market').z,route:[],action:'idle',nextAt:0})
  const p0={x:trader.x,z:trader.z}
  for(let i=0;i<60;i++)step(w,l)
  assert.ok(dist(trader,p0)<.6,'无需求时行商不应空跑往返')
  // 栖木集缺货时取货出发
  c.qimu.goods=0;c.goods=6;tp.carry=0;tp.carryKind=null
  Object.assign(trader,{x:cityFacilityPoint('market').x,z:cityFacilityPoint('market').z,route:[],action:'idle',nextAt:0})
  for(let i=0;i<30*6&&!tp.carry;i++)step(w,l)
  assert.ok(tp.carry>0&&tp.carryKind==='goods','栖木集缺货时行商应取货')
  // 栖木集日常消耗与公共开销，长测中库存不积压、城市金币不断流
  const l2=makeLand(7),w2=createWorld(l2),c2=w2.city
  c2.qimu.goods=10;c2.qimu.coins=100;c2.nextMeal=0
  step(w2,l2)
  assert.equal(c2.qimu.goods,9)
  assert.ok(c2.qimu.coins<100,'栖木集开销会回收多余金币')
  assert.ok(qimuDemand(42)!==qimuDemand(7),'不同种子有不同货物需求')
  for(let i=0;i<30*600;i++)step(w2,l2)
  assert.ok(c2.qimu.goods<=16,'栖木集货物不应无限积压')
  assert.ok(c2.coins>0,'市场与商路应让城市保有金币')
  assert.ok(c2.repairs>0)
  assert.deepEqual(restore(encode({w:w2,known})).w,w2)
})

test('同起点不同种子形成不同的城市维护与部落营地状态',()=>{
  const a=createWorld(makeLand(42)),b=createWorld(makeLand(123))
  assert.notDeepEqual({food:a.tribe.food,wood:a.tribe.wood,ore:a.tribe.ore},{food:b.tribe.food,wood:b.tribe.wood,ore:b.tribe.ore})
  assert.notDeepEqual(a.tribe.facilities,b.tribe.facilities)
  const la=makeLand(42),lb=makeLand(7),wa=createWorld(la),wb=createWorld(lb)
  for(let i=0;i<30*170;i++){step(wa,la);step(wb,lb)}
  assert.notDeepEqual(wa.city.facilities,wb.city.facilities,'风雨损耗应按种子落在不同设施上')
  assert.deepEqual(restore(encode({w:wa,known})).w,wa)
})

test('部落按储备缺口采集，满仓不空采，口粮不足时优先采食，并随种子变化',()=>{
  const l=makeLand(42),w=createWorld(l),t=w.tribe,caps=tribeCaps(t)
  t.food=caps.food;t.wood=caps.wood;t.ore=caps.ore
  for(let i=0;i<30*6;i++)step(w,l)
  assert.equal(t.gathered,0,'储备已足时采集者不应继续空采计入产出')
  assert.ok(t.food<=caps.food&&t.wood<=caps.wood&&t.ore<=caps.ore)
  const l2=makeLand(42),w2=createWorld(l2),t2=w2.tribe,caps2=tribeCaps(t2)
  t2.food=2;t2.wood=caps2.wood;t2.ore=caps2.ore
  for(let i=0;i<30*40;i++)step(w2,l2)
  assert.ok(t2.food>2,'口粮不足时应优先采集食物')
  assert.ok(t2.gathered>0)
  assert.ok(t2.food<=caps2.food)
})

test('禾音收割不卡在满袋，无工程时木料归库，避险不再逐帧抖动',()=>{
  // 无工程时把手里木料归入公用棚
  const l=makeLand(42),w=createWorld(l),n=w.village.npc
  w.restUntil=999
  for(const a of w.actors){a.hp=0;a.action='down';a.route=[];a.respawnAt=1e9}
  n.wood=1;n.until=0;n.route=[];n.action='idle';n.site=-1;n.food=1;n.hunger=0;n.fearUntil=0
  const wood0=w.stock.wood
  for(let i=0;i<30*8&&n.wood;i++)step(w,l)
  assert.equal(n.wood,0,'无工程时禾音应把木料归入公用棚')
  assert.equal(w.stock.wood,wood0+1)
  // 作物熟了且粮食未满时正常收割
  const l2=makeLand(42),w2=createWorld(l2),v2=w2.village,n2=v2.npc
  for(let i=0;i<30*400&&!usable(w2,'field');i++)step(w2,l2)
  const f=usable(w2,'field')!
  assert.ok(f,'应已建成麦田')
  w2.restUntil=999
  for(const a of w2.actors){a.hp=0;a.action='down';a.route=[];a.respawnAt=1e9}
  const harvests=n2.harvests
  v2.crop=1;n2.food=7;n2.until=0;n2.action='idle';n2.site=-1;n2.route=[]
  n2.hunger=0;n2.fearUntil=0;n2.fatigue=0
  Object.assign(n2,door(f))
  for(let i=0;i<30*10&&n2.harvests===harvests;i++)step(w2,l2)
  assert.ok(n2.harvests>harvests,'麦子成熟且余粮未满时应收割')
  assert.equal(v2.crop,0)
  assert.ok(n2.food<=8)
  // 避险修复后意图切换显著减少
  const l3=makeLand(123),w3=createWorld(l3),n3=w3.village.npc
  let changes=0,last=n3.intent
  for(let i=0;i<30*300;i++){step(w3,l3);if(n3.intent!==last){changes++;last=n3.intent}}
  assert.ok(changes<400,'禾音意图切换应稳定，实际 '+changes)
})

test('家园扩建完成后 home 目标正常收尾，尚有设施时不提前结束',()=>{
  const l=makeLand(42),w=createWorld(l),m=w.mind
  w.level=3
  for(const k of ['forge','alchemy','beacon'] as const)w.society.built[k]=true
  m.goal='home';m.completed=0;m.reconsider=false;m.advice=null;m.returning=false
  w.village.project=null
  Object.assign(w.hero,{x:w.hero.spawn.x,z:w.hero.spawn.z})
  homecoming(w,()=>false)
  assert.equal(m.completed,1,'全部扩建完成后应结束 home 目标')
  assert.equal(m.reconsider,true)
  assert.ok(m.memories[0]?.text.includes('安顿'))
  const l2=makeLand(42),w2=createWorld(l2),m2=w2.mind
  w2.level=3;m2.goal='home';m2.completed=0;m2.reconsider=false;m2.advice=null;m2.returning=false
  Object.assign(w2.hero,{x:w2.hero.spawn.x,z:w2.hero.spawn.z})
  homecoming(w2,()=>false)
  assert.equal(m2.completed,0,'尚有可建驿站设施时不应提前收尾')
})
