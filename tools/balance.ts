import { createHash } from 'node:crypto'
import {
  createRun, start, step, choose, eventSkip, shopBuy, shopLeave, SLOTS, DT,
  rules, upgrades, skillsFor, evolutions, rooms,
  type RuleId, type Run
} from '../src/game'

const args=process.argv.slice(2)
const ruleArg=args.find(a=>a==='normal'||a==='hard')
const rule:RuleId=ruleArg?ruleArg as RuleId:'normal'
const countArg=args.find(a=>/^\d+$/.test(a))
const count=Number(countArg??300)
if(!(Number.isInteger(count)&&count>=1&&count<=10000))throw new Error('请提供 1 到 10000 的样本量')
const startSeed=Number(process.env.START??1)
if(!(Number.isInteger(startSeed)&&startSeed>=1&&startSeed<=100000))throw new Error('START 须为 1 到 100000 的整数')
const end=startSeed+count-1
if(!Object.hasOwn(rules,rule))throw new Error('未知规则 '+rule)
const noShopAll=!!process.env.NO_SHOP

const attackWeights:Record<string,number>={atk:4,crit:60,execute:20,chain:6,leech:30,freeze:2,haste:3,def:1,maxHp:.2,retaliate:3,ward:1}
const survivalWeights:Record<string,number>={def:5,maxHp:.6,retaliate:20,ward:15,leech:30,haste:3,atk:1,crit:5,execute:1,chain:1,freeze:1}
interface Strategy { name:string; score:(id:string)=>number; noShop?:boolean }
const strategies:Strategy[]=[
  {name:'首项',score:()=>0},
  {name:'偏攻击',score:id=>Object.entries(upgrades[id].mods).reduce((n,[k,v])=>n+(attackWeights[k]??0)*v,0)},
  {name:'偏生存',score:id=>Object.entries(upgrades[id].mods).reduce((n,[k,v])=>n+(survivalWeights[k]??0)*v,0)},
  {name:'不购物',score:()=>0,noShop:true},
]
const classes=['knight','priest'] as const
const classNames:Record<string,string>={knight:'骑士',priest:'祭司'}
const bossNames:Record<string,string>={forge:'熔火锻王',frostguard:'冰晶守卫'}
const materials=new Set(evolutions.flatMap(e=>e.requires))

function pickIndex(run:Run,st:Strategy){
  let pick=0,best=st.score(run.choices[0])
  for(let i=1;i<run.choices.length;i++){const s=st.score(run.choices[i]);if(s>best){best=s;pick=i}}
  return pick
}
function buyPolicy(run:Run){
  if(!run.shop)return
  shopBuy(run,run.shop.findIndex(o=>o.kind==='upgrade'))
  if(run.actors[0].hp<=run.actors[0].maxHp*0.6)shopBuy(run,run.shop.findIndex(o=>o.kind==='heal'))
  if(!run.affix)shopBuy(run,run.shop.findIndex(o=>o.kind==='affix'))
}
const median=(values:number[])=>{
  if(!values.length)return null
  const a=[...values].sort((x,y)=>x-y),m=Math.floor(a.length/2)
  return a.length%2?a[m]:(a[m-1]+a[m])/2
}
const pct=(n:number,d:number)=>d?n/d*100:0
const fmt=(v:number,d=1)=>v.toFixed(d)
const pad=(s:unknown,w:number)=>String(s).padEnd(w)

interface SuiteResult { wins:number; times:number[]; lossTimes:number[]; losses:number[]; arrivals:number[]; entryHp:number[]; bossWins:Record<string,number>; bossLosses:Record<string,number>; enemyTurns:number; guardFrames:number[]; healFrames:number[]; firstShop:Record<number,{classId:string;seed:number}[]> }
function emptySuite():SuiteResult { return {wins:0,times:[],lossTimes:[],losses:Array(SLOTS).fill(0),arrivals:Array(SLOTS).fill(0),entryHp:Array(SLOTS).fill(0),bossWins:{},bossLosses:{},enemyTurns:0,guardFrames:[],healFrames:[],firstShop:{}} }
function runOne(seed:number,classId:string,st:Strategy,result:SuiteResult,snapshotGold=false){
  const run=createRun(seed,classId,'default',rule)
  start(run)
  const bar=skillsFor(classId)
  const guardSlot=bar.findIndex(s=>s.effect.type==='guard'),healSlot=bar.findIndex(s=>s.effect.type==='heal')
  const visited=new Set<number>()
  let lastRoom=-1,lastEnemyTurns=0,firstShopSeen=false
  let fatalCooldowns: number[] | undefined
  const recordRoom=()=>{
    if(run.room===lastRoom)return
    lastRoom=run.room
    if(!visited.has(run.room)){
      visited.add(run.room);result.arrivals[run.room]++
      const hero=run.actors[0];result.entryHp[run.room]+=hero.hp/hero.maxHp*100
    }
    lastEnemyTurns=0
  }
  const trackEnemyTurns=()=>{
    let sum=0
    for(let i=1;i<run.actors.length;i++)sum+=run.actors[i].turns
    result.enemyTurns+=sum>=lastEnemyTurns?sum-lastEnemyTurns:sum
    lastEnemyTurns=sum
  }
  recordRoom()
  let guard=0
  while((run.phase==='battle'||run.phase==='event'||run.phase==='shop'||run.phase==='choice')&&run.time<180&&guard++<300000){
    if(run.phase==='event'){eventSkip(run);continue}
    if(run.phase==='shop'&&run.shop){
      if(snapshotGold&&!firstShopSeen&&run.room===0){firstShopSeen=true;const g=run.gold;if(g>=27&&g<=32)(result.firstShop[g]??=[]).push({classId,seed})}
      if(!st.noShop&&!noShopAll)buyPolicy(run)
      if(!shopLeave(run))throw new Error('商店离开失败 '+classId+' 种子'+seed)
      recordRoom();continue
    }
    if(run.phase==='choice'){
      if(!choose(run,pickIndex(run,st)))throw new Error('选卡失败 '+classId+' 种子'+seed)
      recordRoom();continue
    }
    if(run.phase!=='battle')break
    step(run)
    // 清场后还有 1.28 秒演出，冷却照常递减。保留致死步的数组快照。
    if (!run.actors[0].hp) fatalCooldowns ??= run.cooldowns
    trackEnemyTurns()
    recordRoom()
  }
  if(run.phase!=='won'&&run.phase!=='lost')throw new Error('样本超时或卡住 · '+st.name+' · '+classId+' · 种子 '+seed)
  const boss=rooms[run.plan[SLOTS-1]].spawns[0].monster
  if(run.phase==='won'){result.wins++;result.times.push(run.time);result.bossWins[boss]=(result.bossWins[boss]??0)+1}
  else{
    result.losses[run.room]++
    result.lossTimes.push(run.time)
    result.bossLosses[boss]=(result.bossLosses[boss]??0)+1
    if(!fatalCooldowns)throw new Error('缺少致死帧')
    if(guardSlot>=0)result.guardFrames.push(Math.max(0,Math.ceil(fatalCooldowns[guardSlot]/DT-1e-9)))
    if(healSlot>=0)result.healFrames.push(Math.max(0,Math.ceil(fatalCooldowns[healSlot]/DT-1e-9)))
  }
}

function measureSuite(opts:{snapshotGold?:boolean}={}){
  const out:Record<string,Record<string,SuiteResult>>={}
  for(const classId of classes){
    out[classId]={}
    for(const st of strategies){
      const result=emptySuite();out[classId][st.name]=result
      for(let seed=startSeed;seed<=end;seed++)runOne(seed,classId,st,result,!!opts.snapshotGold&&st.name==='首项')
    }
  }
  return out
}

interface Branch { seed:number; classId:string; boss:string; card:string; material:boolean; nextLoss:number; won:boolean }
function firstChoice(seed:number,classId:string){
  const run=createRun(seed,classId,'default',rule);start(run)
  let guard=0
  while(run.phase!=='choice'&&run.phase!=='lost'&&run.time<180&&guard++<300000){
    if(run.phase==='event'){eventSkip(run);continue}
    if(run.phase==='shop'&&run.shop){buyPolicy(run);shopLeave(run);continue}
    if(run.phase!=='battle')break
    step(run)
  }
  return run.phase==='choice'?run:null
}
function commitBranch(state:Run,pick:number,boss:string):Branch{
  const run=structuredClone(state),card=run.choices[pick]
  if(!choose(run,pick))throw new Error('分支选卡失败')
  let entryHp:number|null=null,clearHp:number|null=null
  if(run.phase==='shop'&&run.shop){buyPolicy(run);shopLeave(run)}
  if(run.phase==='battle'&&run.room===1)entryHp=run.actors[0].hp
  let guard=0
  while((run.phase==='battle'||run.phase==='event'||run.phase==='shop'||run.phase==='choice')&&run.time<180&&guard++<300000){
    if(run.phase==='event'){eventSkip(run);continue}
    if(run.phase==='shop'&&run.shop){buyPolicy(run);shopLeave(run);continue}
    if(run.phase==='choice'){choose(run,pickIndex(run,strategies[0]));continue}
    if(run.phase!=='battle')break
    step(run)
    if(entryHp===null&&run.room>=1)entryHp=run.actors[0].hp
    if(clearHp===null&&run.room===1&&run.clearedAt!==null)clearHp=run.actors[0].hp
  }
  if(entryHp===null||clearHp===null)throw new Error('分支样本未进入或未清空下一房')
  return {seed:state.seed,classId:state.classId,boss,card,material:materials.has(card),nextLoss:entryHp-clearHp,won:run.phase==='won'}
}
function collectBranches(){
  const branches:Branch[]=[]
  for(const classId of classes){
    for(let seed=startSeed;seed<=end;seed++){
      const state=firstChoice(seed,classId);if(!state)continue
      const boss=rooms[state.plan[SLOTS-1]].spawns[0].monster
      for(let i=0;i<state.choices.length;i++)branches.push(commitBranch(state,i,boss))
    }
  }
  return branches
}

const baseline=measureSuite({snapshotGold:true})
const branches=collectBranches()

type RulePatch={enemyHp:number;enemyAtk:number;roomHeal:number}
const perturbations:[string,(r:RulePatch)=>void][]=[
  ['敌方生命 +2%',r=>{r.enemyHp*=1.02}],
  ['敌方生命 -2%',r=>{r.enemyHp*=0.98}],
  ['敌方攻击 +2%',r=>{r.enemyAtk*=1.02}],
  ['敌方攻击 -2%',r=>{r.enemyAtk*=0.98}],
  ['换房恢复 +5',r=>{r.roomHeal+=5}],
  ['换房恢复 -5',r=>{r.roomHeal-=5}],
]
const perturbed:{label:string;result:Record<string,Record<string,SuiteResult>>}[]=[]
const targetRule=rules[rule]
for(const [label,apply] of perturbations){
  const original={enemyHp:targetRule.enemyHp,enemyAtk:targetRule.enemyAtk,roomHeal:targetRule.roomHeal}
  try{apply(targetRule);perturbed.push({label,result:measureSuite()})}
  finally{Object.assign(targetRule,original)}
}

const digestInput={
  rule,start:startSeed,count,ruleset:createRun(1).ruleset,
  baseline:Object.fromEntries(classes.map(c=>[c,Object.fromEntries(strategies.map(st=>{const x=baseline[c][st.name];return [st.name,{wins:x.wins,times:x.times.slice().sort((a,b)=>a-b),lossTimes:x.lossTimes.slice().sort((a,b)=>a-b),losses:x.losses,arrivals:x.arrivals,bossWins:x.bossWins,bossLosses:x.bossLosses,entryHp:x.entryHp.map(v=>Math.round(v*1000)),enemyTurns:x.enemyTurns,guardFrames:x.guardFrames.slice().sort((a,b)=>a-b),healFrames:x.healFrames.slice().sort((a,b)=>a-b),firstShop:Object.fromEntries(Object.entries(x.firstShop).map(([g,v])=>[g,v.map(x=>x.classId+':'+x.seed)]))}]}))])),
  branches:branches.map(b=>[b.seed,b.classId,b.boss,b.card,b.nextLoss,b.won]),
  perturbed:perturbed.map(p=>[p.label,Object.fromEntries(classes.map(c=>[c,Object.fromEntries(strategies.map(st=>[st.name,p.result[c][st.name].wins]))]))]),
}
const digest=createHash('sha256').update(JSON.stringify(digestInput)).digest('hex').slice(0,16)

console.log('Tiny Abyss 平衡测量 · 规则 '+rules[rule].name+'('+rule+') · 种子 '+startSeed+'–'+end+' · 规则版本 '+digestInput.ruleset+'（新局默认接首招 + 随机流隔离 + 首店预留 + 冷缩分工 + E14 数值校准）· 固定 60Hz 无头模拟')
console.log('说明：固定自动技能、选卡与购物顺序；规则版本 2 起掉金与候选按种子/轮/房/标识独立取值，同房同敌掉金与候选不再随打法漂移，分支差值描述选卡后的整条路线。规则版本 3 在版本 2 基础上重订职业生命、技能与商店/规则数值。旧规则版本 1 保留原随机序列。小样本不用于排名。')
console.log('')
for(const classId of classes){
  console.log('【'+classNames[classId]+'】样本 '+count+' / 策略（自动技能；进房血为各房入场生命百分比加权平均）')
  console.log(pad('策略',8)+pad('通关(率)',14)+pad('平均胜时',9)+pad('胜时中位',9)+pad('敌出手/局',10)+pad('进房血均',9)+pad('致死帧盾/疗剩余冷却帧中位',24)+'阵亡')
  for(const st of strategies){
    const x=baseline[classId][st.name],avgTime=x.times.length?x.times.reduce((a,b)=>a+b,0)/x.times.length:null,medTime=median(x.times),medGuard=median(x.guardFrames),medHeal=median(x.healFrames)
    const entries=x.arrivals.reduce((a,b)=>a+b,0),entryAvg=entries?x.entryHp.reduce((a,b)=>a+b,0)/entries:0,deaths=x.losses.reduce((a,b)=>a+b,0)
    console.log(pad(st.name,8)+pad(x.wins+'/'+count+'('+fmt(pct(x.wins,count))+'%)',14)+pad(avgTime===null?'-':fmt(avgTime)+'s',9)+pad(medTime===null?'-':fmt(medTime)+'s',9)+pad(fmt(x.enemyTurns/count),10)+pad(fmt(entryAvg)+'%',9)+pad((medGuard===null?'-':fmt(medGuard))+' / '+(medHeal===null?'-':fmt(medHeal)),24)+deaths)
  }
  console.log('分房（到达/开局 · 死亡占开局/到达 · 进房血均）：')
  for(const st of strategies){
    const x=baseline[classId][st.name]
    const parts=Array.from({length:SLOTS},(_,r)=>{
      const arr=x.arrivals[r],d=x.losses[r],entry=arr?x.entryHp[r]/arr:0
      return (r+1)+'房 到达'+arr+' 死'+d+'('+fmt(pct(d,count))+'%/'+fmt(pct(d,arr))+'%) 血'+fmt(entry)+'%'
    })
    console.log('  '+st.name+'：'+parts.join(' | '))
  }
  console.log('  分首领胜败与败时（按实际首领归因；同一策略的败局均计入其首领）：')
  for(const st of strategies){
    const x=baseline[classId][st.name]
    const lossAvg=x.lossTimes.length?x.lossTimes.reduce((a,b)=>a+b,0)/x.lossTimes.length:null
    const bossStats=['forge','frostguard'].map(id=>bossNames[id]+' 胜'+(x.bossWins[id]??0)+'/败'+(x.bossLosses[id]??0)).join('；')
    console.log('    '+pad(st.name,8)+pad('败时均 '+(lossAvg===null?'-':fmt(lossAvg)+'s'),16)+pad('败时中位 '+(median(x.lossTimes)===null?'-':fmt(median(x.lossTimes)!)+'s'),16)+bossStats)
  }
  console.log('')
}

console.log('【首店 27–32 金样本（首项基线，首店为第 1 房清场后的行脚商）】')
for(let g=27;g<=32;g++){
  const rows=baseline.knight['首项'].firstShop[g]??[],rows2=baseline.priest['首项'].firstShop[g]??[]
  const list=(arr:{classId:string;seed:number}[])=>arr.length?'['+arr.map(x=>x.seed).join(',')+']':''
  console.log('  '+(g===29||g===30?'★ ':'  ')+g+' 金：骑士 '+rows.length+' 例 '+list(rows)+'；祭司 '+rows2.length+' 例 '+list(rows2))
}
console.log('')

const groups=new Map<string,Branch[]>()
for(const b of branches){const key=b.classId+'|'+b.seed;const arr=groups.get(key);if(arr)arr.push(b);else groups.set(key,[b])}
const branchAgg=new Map<string,{classId:string;card:string;material:boolean;samples:number;loss:number;wins:number;boss:Record<string,number>}>()
for(const b of branches){
  const key=b.classId+'|'+b.card;let a=branchAgg.get(key)
  if(!a){a={classId:b.classId,card:b.card,material:b.material,samples:0,loss:0,wins:0,boss:{}};branchAgg.set(key,a)}
  a.samples++;a.loss+=b.nextLoss;if(b.won)a.wins++;a.boss[b.boss]=(a.boss[b.boss]??0)+1
}
console.log('【首卡三分支比较（同一选卡存档分别选三张；后续统一首项选卡+商店策略）】')
console.log('选卡样本组 '+groups.size+'，分支记录 '+branches.length+'；标记[材料]为进化配方所需强化。同房掉金与候选已与随机流隔离，分支差值只描述选卡后的整条路线。')
for(const classId of classes){
  console.log(classNames[classId])
  console.log('  '+pad('卡牌(材料)',20)+pad('分支数',7)+pad('平均下一房净失血',18)+pad('通关率',8)+'首领分布')
  const rows=[...branchAgg.values()].filter(x=>x.classId===classId).sort((a,b)=>a.card.localeCompare(b.card))
  for(const a of rows){
    const bosses=['forge','frostguard'].filter(k=>a.boss[k]).map(k=>bossNames[k]+'x'+a.boss[k]).join('/')
    console.log('  '+pad(a.card+(a.material?'[材料]':''),20)+pad(a.samples,7)+pad(fmt(a.loss/a.samples),18)+pad(fmt(pct(a.wins,a.samples))+'%',8)+bosses)
  }
}
const anomalies:[string,Branch[]][]=[]
for(const [key,arr] of groups){
  const someWin=arr.some(b=>b.won),someLose=arr.some(b=>!b.won)
  const losses=arr.map(b=>b.nextLoss),swing=Math.max(...losses)-Math.min(...losses)
  if((someWin&&someLose)||swing>=25)anomalies.push([key,arr])
}
anomalies.sort((a,b)=>{const [ac,as]=a[0].split('|'),[bc,bs]=b[0].split('|');return Number(as)-Number(bs)||ac.localeCompare(bc)})
console.log('分支异常种子（同选卡存档出现胜败分歧或下一房净失血差≥25，共 '+anomalies.length+' 组，列出前 12 组可复现）')
for(const [,arr] of anomalies.slice(0,12)){
  const b0=arr[0]
  console.log('  种子 '+b0.seed+' '+classNames[b0.classId]+' 首领='+bossNames[b0.boss]+' | '+arr.map(b=>b.card+(b.material?'(材料)':'')+' 净失血'+fmt(b.nextLoss)+' '+(b.won?'胜':'败')).join(' | '))
}
console.log('')

console.log('【单轴扰动（仅改一项，其余输入不变；样本：两职业各 '+count+' × 四策略；格内为通关率(Δpp 相对同组基准)）】')
const cols=classes.flatMap(c=>strategies.map(st=>classNames[c]+'·'+st.name))
console.log(pad('扰动',14)+cols.map(c=>pad(c,16)).join(''))
for(const p of perturbed){
  const cells=classes.flatMap(c=>strategies.map(st=>{
    const w=p.result[c][st.name].wins,base=baseline[c][st.name].wins
    const delta=(w-base)/count*100
    return pad(fmt(pct(w,count))+'('+(delta>=0?'+':'')+fmt(delta)+'pp)',16)
  }))
  console.log(pad(p.label,14)+cells.join(''))
}
console.log('')
console.log('可复现摘要 SHA-256: '+digest+'（同规则同计数重复运行应一致）')
