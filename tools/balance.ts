import {createRun,start,step,choose,SLOTS,upgrades,rules,eventSkip,shopBuy,shopLeave} from '../src/game'
import type {RuleId} from '../src/game'
import assert from 'node:assert/strict'

const args=process.argv.slice(2)
const ruleArg=args.find(a=>a==='normal'||a==='hard')
const rule:RuleId=ruleArg?ruleArg as RuleId:'normal'
const countArg=args.find(a=>/^\d+$/.test(a))
const count=Number(countArg??120)
assert(Number.isInteger(count)&&count>=1&&count<=10000,'请提供 1 到 10000 的样本量')
assert(Object.hasOwn(rules,rule),'未知规则 '+rule)
console.log('规则 '+rules[rule].name+' · 种子 1–'+count+' · '+rules[rule].description)

const attackWeights:Record<string,number>={atk:4,crit:60,execute:20,chain:6,leech:30,freeze:2,haste:3,def:1,maxHp:.2,retaliate:3,ward:1}
const survivalWeights:Record<string,number>={def:5,maxHp:.6,retaliate:20,ward:15,leech:30,haste:3,atk:1,crit:5,execute:1,chain:1,freeze:1}
type Strategy={name:string;score:(id:string)=>number}
const strategies:Strategy[]=[
  {name:'首项',score:()=>0},
  {name:'偏攻击',score:id=>Object.entries(upgrades[id].mods).reduce((n,[k,v])=>n+(attackWeights[k]??0)*v,0)},
  {name:'偏生存',score:id=>Object.entries(upgrades[id].mods).reduce((n,[k,v])=>n+(survivalWeights[k]??0)*v,0)}
]
for(const st of strategies){
  let wins=0,seconds=0
  const losses=Array.from({length:SLOTS},()=>0)
  for(let seed=1;seed<=count;seed++){
    const run=createRun(seed,'knight','default',rule)
    start(run)
    let guard=0
    while((run.phase==='battle'||run.phase==='event'||run.phase==='shop')&&run.time<180&&guard++<200000){
      step(run)
      if(run.phase==='event'){assert(eventSkip(run))}
      if(run.phase==='shop'&&run.shop){
        // 商店策略（NO_SHOP=1 时只离开）：先买强化，生命不足六成再买药剂，最后给空词条槽买词条。
        if(!process.env.NO_SHOP){
          shopBuy(run,run.shop.findIndex(o=>o.kind==='upgrade'))
          if(run.actors[0].hp<=run.actors[0].maxHp*0.6)shopBuy(run,run.shop.findIndex(o=>o.kind==='heal'))
          if(!run.affix)shopBuy(run,run.shop.findIndex(o=>o.kind==='affix'))
        }
        assert(shopLeave(run))
      }
      if(run.choices.length){
        let pick=0,best=st.score(run.choices[0])
        for(let i=1;i<run.choices.length;i++){const s=st.score(run.choices[i]);if(s>best){best=s;pick=i}}
        assert(choose(run,pick))
      }
    }
    assert(run.phase==='won'||run.phase==='lost','检查卡位或超时 · '+st.name+' · 种子 '+seed)
    if(run.phase==='won')wins++
    else losses[run.room]++
    seconds+=run.time
  }
  const rate=(n:number)=>(n/count*100).toFixed(1)+'%'
  console.log(`${st.name} · 通关 ${wins}/${count} · 平均 ${(seconds/count).toFixed(1)} 模拟秒 · 分房失败率 ${losses.map(rate).join(' / ')}`)
}
