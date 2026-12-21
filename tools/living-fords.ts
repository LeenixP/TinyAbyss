/** node --import tsx tools/living-fords.ts
 * 连续升降石道，只施加神迹。洛安、行商与野生生灵仍自主选择路线。
 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,DT,step} from '../src/living/adventure'
import {cast,fordMask,validDivine} from '../src/living/divine'
import {clearLine,dist,fordSite,makeLand,nearestLand,river,route,setFords,walkable,type Point,KNOWN_CELLS} from '../src/living/map'
import {chart,encode,restore} from '../src/living/save'

const seconds=220,period=80
function probe(seed:number){
  const land=makeLand(seed),w=createWorld(land),known=Array(KNOWN_CELLS).fill(0)
  const actors=[w.hero,...w.actors,w.society.merchant,w.village.npc]
  const sites=[0,1,2].map(id=>fordSite(land,id))
  const inFord=new Map<number,number>()
  const n={raised:0,sunk:0,blocked:0,restored:0,heroCrossings:0,merchantCrossings:0,wildCrossings:0,trips:0}
  assert.ok(cast(w,land,{kind:'creative',enabled:true}))
  for(let tick=0;tick<seconds/DT;tick++){
    const note='种子 '+seed+'，步 '+tick
    if(tick%period===0){
      const id=tick/period%3,kind=w.divine.fords[id]<0?'ford':'sink'
      if(cast(w,land,{kind,id}))n[kind==='ford'?'raised':'sunk']++
      else{
        assert.equal(kind,'sink',note)
        const p=sites[id]
        assert.ok(actors.some(a=>(!('hp' in a)||a.hp>0)&&Math.abs(a.z-p.z)<=1.1&&Math.abs(a.x-p.x)<2.85),note)
        n.blocked++
      }
      assert.equal(land.fordMask,fordMask(w.divine),note)
      assert.ok(validDivine(w),note)
      if(tick%(period*20)===0){
        const copy=restore(encode({w,known}))
        assert.deepEqual(copy.w,w,note)
        assert.deepEqual(copy.land.costs,land.costs,note)
        assert.deepEqual(copy.land.edges,land.edges,note)
        n.restored++
      }
    }
    step(w,land)
    chart(known,w.hero)
    for(const a of actors){
      if('hp' in a&&!a.hp){inFord.delete(a.id);continue}
      assert.ok(walkable(land,a.x,a.z),note+' 角色越界 '+a.id)
      if(tick%period===0&&a.route.length)assert.ok(clearLine(land,a,a.route[0]),note+' 路径失效 '+a.id)
      // 只有经过浅滩、从另一侧上岸才记一次穿越，折返、驻足或死亡不计。
      const dx=a.x-river(land,a.z)
      if(Math.abs(dx)<2.05){
        if(!inFord.has(a.id)&&sites.some((p,i)=>(land.fordMask&(1<<i))&&Math.abs(a.z-p.z)<=.83))
          inFord.set(a.id,Math.sign(dx))
      }else if(inFord.has(a.id)){
        if(inFord.get(a.id)!==Math.sign(dx))
          n[a===w.hero?'heroCrossings':a===w.society.merchant?'merchantCrossings':'wildCrossings']++
        inFord.delete(a.id)
      }
    }
  }
  n.trips=w.trips
  return n
}

function distances(){
  const land=makeLand(42)
  const length=(start:Point,end:Point)=>{
    let from=start,span=0
    for(const p of route(land,start,end)){span+=dist(from,p);from=p}
    assert.ok(dist(from,end)<.001)
    return Number(span.toFixed(2))
  }
  return [0,1,2].map(id=>{
    const {x,z}=fordSite(land,id)
    const a=nearestLand(land,{x:x-3.4,z}),b=nearestLand(land,{x:x+3.4,z})
    const before=length(a,b)
    setFords(land,1<<id)
    const after=length(a,b)
    setFords(land,0)
    assert.ok(after<before)
    return {id,before,after}
  })
}
const rows=Array.from({length:40},(_,seed)=>probe(seed))
const total=Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((n,row)=>n+row[k as keyof typeof row],0)]))
assert.ok(total.raised&&total.sunk&&total.blocked&&total.heroCrossings&&total.merchantCrossings)
const result={seeds:rows.length,seconds,period,steps:rows.length*seconds/DT,total,seed42:distances()}
console.log(result)
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/ford-stress.json',JSON.stringify({...result,rows},null,2))
