/** 无网络、无输入。逐步统计活动与收支，按 5 分钟抽样存档并续算。 */
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,route,walkable,KNOWN_CELLS} from '../src/living/map'
import {door} from '../src/living/village-types'
import {encode,restore} from '../src/living/save'

const seeds=[42,1,7,99,138,987,101,2,3,10,21,17,37,55,64,87,128,456,123,999,11,12,13,14,15,16,18,19,20,22]
const dir='.tmp/v2/reports'
const duration=process.argv.includes('--long')?21600:3600
const fmt=(x:number)=>+x.toFixed(2)
function run(seed:number){
  const l=makeLand(seed),w=createWorld(l),v=w.village,h=w.hero,n=v.npc,known=Array(KNOWN_CELLS).fill(0)
  const actions:Record<string,number>={},farmer:Record<string,number>={},failures:Record<string,number>={}
  const progress:{time:number,kind:string,level:number}[]=[],marks=[] as object[]
  const gathered={wood:0,herb:0,ore:0,gold:0}
  let repeat=0,streak=0,previous='',last=0,maxQuiet=0,restores=0,dead=0,issues=0
  let peak=0,paused=0,longest=0
  for(let i=1;i<=30*duration;i++){
    const project=v.project,old=w.mind.memories[0],before=w.trips,picking=h.action==='gather'
    const {wood,herb,ore,gold}=w.bag
    step(w,l)
    gathered.wood+=Math.max(0,w.bag.wood-wood)
    gathered.ore+=Math.max(0,w.bag.ore-ore)
    if(picking)gathered.herb+=Math.max(0,w.bag.herb-herb)
    gathered.gold+=Math.max(0,w.bag.gold-gold)
    if(before!==w.trips){maxQuiet=Math.max(maxQuiet,w.time-last);last=w.time}
    if(project&&!v.project)progress.push({time:fmt(w.time),kind:project,level:v.plots.find(a=>a.kind===project)!.level})
    const event=w.mind.memories[0]
    if(old!==event&&event?.kind==='lesson')failures[event.text]=(failures[event.text]??0)+1
    const act=v.motion==='idle'?h.action:v.motion
    actions[act]=(actions[act]??0)+1
    farmer[n.action]=(farmer[n.action]??0)+1
    streak=previous===w.intent?streak+1:1;repeat=Math.max(streak,repeat);previous=w.intent
    paused=h.action==='idle'&&!v.job?paused+1:0
    longest=Math.max(longest,paused)
    if(!walkable(l,h.x,h.z)||!walkable(l,n.x,n.z)||!walkable(l,w.society.merchant.x,w.society.merchant.z))issues++
    if(i%9000===0){
      const raw=encode({w,known})
      peak=Math.max(peak,Buffer.byteLength(raw))
      const restored=restore(raw)
      assert.deepEqual(restored.w,w)
      assert.deepEqual(restored.land.edges,l.edges)
      assert.deepEqual(restored.land.costs,l.costs)
      const reference=structuredClone(w)
      for(let k=0;k<90;k++){step(reference,l);step(restored.w,restored.land)}
      assert.deepEqual(reference,restored.w)
      restores++
      for(const target of [...v.plots.map(door),...l.sites])if(!route(l,h.spawn,target).length)dead++
      marks.push({minutes:i/1800,plots:v.plots.map(p=>[p.kind,p.level,p.uses]),trips:w.trips,
        goals:w.mind.completed,kills:w.kills,harvests:n.harvests,met:n.bond,exchanges:n.exchanges,
        stock:{...w.stock},tools:v.tools,food:v.food,history:v.history.length})
    }
  }
  maxQuiet=Math.max(maxQuiet,w.time-last)
  const report={seed,duration,parcels:n.parcels,coins:n.coins,cache:v.cache,stock:w.stock,lastIntent:w.intent,first:progress[0]?.time,progress,marks,actions,farmer,failures,gathered,spent:v.spent,
    goals:w.mind.completed,falls:w.falls,beacon:w.society.built.beacon,meals:v.meals,upgrades:v.raised,
    pauses:v.pauses,helps:n.helps,exchanges:n.exchanges,harvests:n.harvests,trade:w.society.trades,
    longestIdle:fmt(longest/30),maxQuiet:fmt(maxQuiet),maxIntent:fmt(repeat/30),dead,issues,peak,restores,
    plots:v.plots.map(({kind,uses,level,x,z})=>({kind,uses,level,x,z})),history:v.history}
  return report
}
await mkdir(dir,{recursive:true})
const long=duration>3600
const samples=[]
for(const seed of long?[42]:seeds){
  try{
    const r=run(seed)
    console.log(seed,r.first,r.progress.map(p=>p.kind[0]).join(''),r.upgrades,r.exchanges,r.maxQuiet,r.longestIdle)
    samples.push(r)
    await writeFile(dir+(long?'/growth-long.json':'/growth.json'),JSON.stringify(samples,null,2))
  }catch(e){
    console.error('种子',seed,e);process.exitCode=1
  }
}
for(const s of samples){
  assert.ok(!s.issues&&!s.dead&&s.longestIdle<45&&s.beacon&&s.exchanges>0&&s.harvests>0&&s.parcels>0,'种子 '+s.seed)
  for(const k of ['house','store','bench','field','market'])assert.ok(s.plots.some(p=>p.kind===k&&p.uses>0),s.seed+' '+k)
}
