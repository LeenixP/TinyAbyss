import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { Duel } from '../src/game/duel'
import type { RuleId } from '../src/game'
import { watchRoute } from './observe'

/** 同一套 P01 选卡和消费规则，只有首房试验允许注入额外逻辑。 */
export function pairRoutes(seed:number,hero:string,rule:RuleId){
  const a=new Duel(seed,hero,'original','nearest',rule)
  const b=new Duel(seed,hero,'limited','class',rule)
  assert.deepEqual(a.run,b.run)
  const rng:number[]=[]
  const play=(d:Duel)=>watchRoute(d.run,()=>{
    const events=d.step()
    if(d.run.phase!=='battle') rng.push(d.run.rng)
    return events
  })
  const original=play(a),trial=play(b)
  assert.equal(rng.length,2)
  if(original.rooms[0].hp && trial.rooms[0].hp)
    assert.equal(original.rooms[0].gold,trial.rooms[0].gold)
  return {original,trial,rng}
}

function project({original,trial,rng}:ReturnType<typeof pairRoutes>){
  const result=(g:typeof original)=>[g.rooms.length,g.result,g.rooms.at(-1)?.hp] as const
  const {seed,hero}=original
  const gear=[original,trial].map(g=>g.rooms[3]?.items??[])
  const affix=[original,trial].map(g=>g.rooms[3]?.affix??null)
  const bothBoss=!!(original.rooms[3] && trial.rooms[3])
  return {seed,hero,original:result(original),trial:result(trial),rng,gear,affix,bothBoss,
    hp:[original,trial].map(g=>g.rooms[1]?.start??null),
    sameGear:bothBoss && affix[0]===affix[1] && JSON.stringify(gear[0])===JSON.stringify(gear[1])}
}

function summary(rows:ReturnType<typeof project>[]){
  const count=(fn:(row:typeof rows[number])=>boolean)=>rows.filter(fn).length
  const sides=(['original','trial'] as const).map((key,i)=>{
    const hp=rows.map(r=>r.hp[i]).filter(v=>v!==null)
    return {second:hp.length,start:hp.length?+(hp.reduce((a,b)=>a+b,0)/hp.length).toFixed(2):null,
      diedSecond:count(r=>r[key][0]===2 && r[key][1]==='lost'),won:count(r=>r[key][1]==='won')}
  })
  return {n:rows.length,original:sides[0],trial:sides[1],
    winToLoss:count(r=>r.original[1]==='won' && r.trial[1]==='lost'),
    lossToWin:count(r=>r.original[1]==='lost' && r.trial[1]==='won'),
    rngChanged:count(r=>r.rng[0]!==r.rng[1]),bothBoss:count(r=>r.bothBoss),sameGear:count(r=>r.sameGear)}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=process.env.TINY_ABYSS_DUEL_REPORTS||'.tmp/v11/reports'
  mkdirSync(dir,{recursive:true})
  const summaries:Record<string,ReturnType<typeof summary>>={}
  for(const rule of ['normal','hard'] as const) for(const start of [1,101]){
    const path='.tmp/v11/r6-'+start+'.json'
    const reference=rule==='normal' && existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null
    const batch=[]
    for(const hero of ['knight','priest']){
      const rows=[]
      for(let seed=start;seed<start+100;seed++){
        const pair=pairRoutes(seed,hero,rule)
        if(reference) assert.deepEqual(pair.original,reference[batch.length])
        const row=project(pair)
        rows.push(row)
        batch.push(row)
      }
      const key=[rule,start,hero].join('/')
      summaries[key]=summary(rows)
      console.log(key,JSON.stringify(summaries[key]))
    }
    writeFileSync(dir+'/routes-'+rule+'-'+start+'.json',JSON.stringify(batch))
    if(reference) console.log('已逐字段核对',path)
  }
  writeFileSync(dir+'/routes-summary.json',JSON.stringify(summaries,null,2))
}
