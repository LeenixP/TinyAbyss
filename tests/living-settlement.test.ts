import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step,type World} from '../src/living/adventure'
import {aimAt,cast} from '../src/living/divine'
import {dist,makeLand,type Land,KNOWN_CELLS} from '../src/living/map'
import {door} from '../src/living/village-types'
import {bill,plot,shortage,usable} from '../src/living/village-plan'
import {encode,restore} from '../src/living/save'
import {answer,oracle} from '../src/living/oracle'

test('满仓时门前余料随档保留，腾出库容后同一批只回收一次',()=>{
  const {l,w}=start()
  Object.assign(w.stock,{wood:16})
  Object.assign(w.bag,{wood:2,ore:1})
  w.restUntil=0
  step(w,l)
  assert.equal(w.village.cache.wood,2)
  assert.equal(w.stock.wood,16)
  assert.deepEqual(restore(encode({w,known})).w,w)
  w.stock.wood-=4
  // 先核对回收。此时洛安已开始取料，不能把后续转入背负的木头当作丢失。
  step(w,l)
  assert.equal(w.stock.wood,14)
  assert.equal(w.village.cache.wood,0)
  until({w,l},()=>w.village.job==='haul',4)
  assert.equal(w.village.cache.wood,0)
  assert.equal(w.village.carry.wood,2)
  assert.equal(w.stock.wood+w.village.carry.wood,14)
})

test('同一工程的扣款、路上、工地、完工按份记账，帮工不得交付已预留的木料',()=>{
  const {l,w}=start(),v=w.village
  for(let i=0;i<30*980;i++){
    const before=v.project,carry={...v.carry},p=plot(w,before)
    const paid={wood:p?.wood??0,ore:p?.ore??0},spent={...v.spent},job=v.job,stock={...w.stock}
    const helper=v.npc.wood
    step(w,l)
    for(const k of ['wood','ore'] as const){
      if(job==='fetch'&&v.job==='haul'){
        assert.equal(stock[k]-w.stock[k],v.carry[k])
      }else if(p&&job!=='craft'){
        const added=k==='wood'?Math.max(0,helper-v.npc.wood):0
        assert.equal(paid[k]+carry[k]+added,p[k]+v.carry[k]+v.spent[k]-spent[k])
      }
    }
  }
  assert.ok(v.raised&&v.spent.wood&&v.spent.ore)
})

const known=Array(KNOWN_CELLS).fill(0)
test('禾音与绮罗稳定往来才设粮亭，商人换址，干粮必须当面交割',()=>{
  const a=start(),{w,l}=a,v=w.village,n=v.npc,s=w.society
  until(a,()=>v.project==='market',2400)
  assert.ok(n.parcels>=5&&n.bond>=50&&s.trades>=6)
  const booth=plot(w,'market')!
  until(a,()=>booth.level&&s.phase==='market'&&dist(s.merchant,door(booth))<.1,900)
  assert.ok(booth.uses&&v.history.some(e=>e.text.includes('开市')))
  assert.deepEqual(restore(encode({w,known})).w,w)
  for(let i=0;i<18000;i++){
    const before=n.parcels,bread=n.bread
    step(w,l)
    if(n.parcels>before&&dist(n,door(booth))<1){
      assert.ok(dist(s.merchant,n)<1&&s.safeUntil>=s.deadline+16)
      assert.equal(n.bread,bread-1)
      return
    }
  }
  assert.fail('未能在新集市交付干粮')
})
test('同种子同起点，远处神迹须实地发觉，随后改变备料或施工时间',()=>{
  const a=start(),b=start()
  const site=b.l.sites[5]
  assert.ok(cast(b.w,b.l,aimAt(b.w,b.l,'vein',site)))
  assert.equal(b.w.divine.richHero,0)
  let learned=false,changed=false
  for(let i=0;i<18000;i++){
    step(a.w,a.l);step(b.w,b.l)
    learned ||= !!b.w.divine.richHero
    if(!learned)assert.equal(a.w.intent,b.w.intent)
    else if(a.w.village.project!==b.w.village.project||a.w.site!==b.w.site){changed=true;break}
  }
  assert.ok(learned&&changed)
})
function start(seed=42){
  const l=makeLand(seed),w=createWorld(l)
  return {l,w}
}
type Scene={l:Land,w:World}
function until({l,w}:Scene,done:()=>unknown,limit=300){
  for(let i=0;i<limit*30&&!done();i++)step(w,l)
  assert.ok(done(),w.seed+' / '+w.time+' / '+w.intent)
}

test('长期购粮会让有储备的家庭考虑开田，富余粮食在仓库加工并交给过路商人',()=>{
  const a=start(7),v=a.w.village,n=v.npc
  until(a,()=>n.harvests>0,1800)
  assert.ok(v.history.some(e=>e.text.includes('买粮')))
  until(a,()=>n.parcels>0,1600)
  assert.ok(n.coins<=n.exchanges*2-2&&n.food>=1)
  assert.equal(a.w.society.phase,'market')
  assert.ok(dist(n,a.w.society.merchant)<1&&a.w.society.safeUntil>a.w.society.deadline)
  assert.deepEqual(restore(encode({w:a.w,known})).w,a.w)
})

test('真实遇险保留在途和工地材料，恢复施工直到住房有人使用，之后按使用需求升级',()=>{
  const a=start(),{l,w}=a,v=w.village
  until(a,()=>v.project==='house')
  const p=plot(w,'house')!,cost=bill(p,false),seen=new Set<number>()
  let paused=false,carried=false,work=0
  for(let i=0;i<30*450&&!p.level;i++){
    step(w,l)
    if(v.interrupted>w.time)paused=true
    if(v.motion==='carry')carried=true
    if(p.work>0){
      assert.ok(dist(w.hero,door(p))<.03)
      assert.equal(p.wood,cost.wood)
      assert.equal(p.ore,cost.ore)
      assert.ok(p.stage*5+p.work>=work)
      work=p.stage*5+p.work
    }
    seen.add(p.stage)
    if(!p.level){
      const need=shortage(w,p)
      assert.ok(need.wood>=0&&need.ore>=0)
    }
  }
  assert.ok(paused&&carried&&p.level===1&&seen.size===5)
  until(a,()=>v.rested>0)
  until(a,()=>p.level===2,1350)
  assert.ok(p.uses>=3)
})

test('神谕改变决策而不代扣材料，受伤时拒绝冒进，失效的选项不能重放',()=>{
  const a=start(),v=a.w.village
  until(a,()=>v.project)
  const {w,l}=a
  const talk=(word:string)=>oracle(w,l).find(o=>o.id.endsWith('-'+word))!.id
  const id=talk('home'),paid=structuredClone(w.stock)
  assert.ok(w.mind.question)
  answer(w,l,id)
  assert.deepEqual(w.stock,paid)
  assert.equal(w.mind.advice?.id,'home')
  assert.match(answer(w,l,id),/情形变了/)
  w.hero.hp=1
  const reply=answer(w,l,talk('bold'))
  assert.notEqual(w.mind.advice?.id,'bold',reply)
})

test('甘霖推进真实麦田，雷击停产，重建后重新播种，庇护让洛安愿意建龛并祈祷',()=>{
  const a=start(),{w,l}=a,v=w.village
  until(a,()=>v.crop>0)
  const f=usable(w,'field')!,old=v.crop
  assert.ok(cast(w,l,aimAt(w,l,'shower',f)))
  assert.ok(v.crop>old+.4)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  for(let i=0;i<5;i++){
    assert.ok(cast(w,l,aimAt(w,l,'bolt',f)))
    until(a,()=>!w.divine.bolt,2)
  }
  assert.equal(v.crop,0)
  assert.equal(usable(w,'field'),undefined)
  assert.deepEqual(restore(encode({w,known})).w,w)
  until(a,()=>v.repairs>0&&v.crop>0,650)
  assert.equal(f.hp,100)
  assert.ok(cast(w,l,{kind:'creative',enabled:false}))
  until(a,()=>v.fear<5)
  assert.ok(cast(w,l,{kind:'bless'}))
  until(a,()=>usable(w,'shrine'),900)
  until(a,()=>dist(w.hero,w.hero.spawn)<.3)
  assert.ok(cast(w,l,{kind:'bless'}))
  until(a,()=>v.lastPrayer>0)
  assert.ok(usable(w,'shrine')!.uses>0)
  assert.deepEqual(restore(encode({w,known})).w,w)
})
