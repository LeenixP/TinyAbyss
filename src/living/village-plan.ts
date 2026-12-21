import type {World} from './adventure'
import {dist,type Land} from './map'
import {ask,closeQuestion,dangerAt,remember} from './mind'
import {place} from './village-land'
import {names,plotName,type Kind,type Load,type Plot} from './village-types'
import {recordDay} from './village-effects'

export const plot=(w:World,k:Kind|null)=>w.village.plots.find(p=>p.kind===k)
export const usable=(w:World,k:Kind)=>{
  const p=plot(w,k)
  return p?.level&&p.hp>0?p:undefined
}
export const stockCapacity=(w:World)=>16+10*(usable(w,'store')?.level??0)
export const bill=(p:Plot,repair:boolean):Load=>{
  if(repair)return {wood:2,ore:1}
  const [wood,ore]=p.level?[4,3]:({
    house:[3,1],store:[3,2],bench:[2,2],field:[2,0],tower:[5,3],shrine:[2,3],market:[6,3]
  })[p.kind]
  return {wood,ore}
}
export function shortage(w:World,p:Plot){
  const v=w.village,c=bill(p,v.repair)
  return {wood:c.wood-p.wood-v.carry.wood,ore:c.ore-p.ore-v.carry.ore}
}
export function villageTitle(w:World){
  const v=w.village,p=plot(w,v.project)
  return p?v.repair?(p.hp?'修缮':'重建')+plotName(p):(p.level?'扩建':'建造')+names[p.kind][p.level]:''
}
export const villageReason=(w:World)=>w.village.reason
export function projectSteps(w:World){
  const v=w.village,p=plot(w,v.project)
  if(!p)return []
  const c=shortage(w,p),stages=p.kind==='field'?['清理石块','挖田埂','垒围边','开垄']:['清场','垒地基','立梁','收尾']
  const tasks:string[]=[]
  const wood=Math.max(0,c.wood-w.stock.wood-w.bag.wood),ore=Math.max(0,c.ore-w.stock.ore-w.bag.ore)
  if(wood||ore)tasks.push('补齐'+(wood?' 木材 '+wood:'')+(ore?' 矿石 '+ore:''))
  if(c.wood+c.ore+v.carry.wood+v.carry.ore)tasks.push('运到工地')
  return tasks.concat(stages.slice(p.stage),v.repair?'恢复使用':'落成')
}
type Need={kind:Kind,score:number,reason:string}
function priorities(w:World){
  const v=w.village,n=v.npc,m=w.mind,t=m.traits,needs:Need[]=[]
  const prefer=(kind:Kind,score:number,reason:string)=>{
    const p=plot(w,kind)
    if(score<=0||p&&p.level>=names[kind].length)return
    const c=bill(p??{level:0,kind} as Plot,false)
    const expense=Math.max(0,c.wood-w.stock.wood)*1.6+Math.max(0,c.ore-w.stock.ore)*2
    needs.push({kind,score:score-expense,reason})
  }
  const house=plot(w,'house'),field=plot(w,'field'),store=plot(w,'store'),bench=plot(w,'bench')
  const pressure=Math.max(w.stock.wood,w.stock.ore,w.stock.herb)
  if(!house)prefer('house',73+t.independence*.32+dangerAt(w,-1)*2+v.fatigue*.3,'总在篝火旁打盹，我想搭间能挡风的屋子。')
  else if(house.uses>=3&&v.rested>=3)prefer('house',57+v.fatigue*.5+dangerAt(w,-1)*2,'夜里睡着还会冻醒，添堵石墙，再砌个壁炉吧。')
  if(!field&&v.food<=2)prefer('field',62+v.hunger*.73+(2-v.food)*12+n.bond*.12,n.exchanges>=3?'这几趟买粮花了不少钱。和禾音一起开块田，往后就有着落了。':'干粮快见底了。开块田，就不用趟趟去找野菜了。')
  else if(!field&&n.exchanges>=3)prefer('field',48+Math.min(65,n.exchanges*7),
    '这几趟买粮花了不少钱。和禾音一起开块田，往后就有着落了。')
  else if(field&&field.uses>=8&&n.exchanges>=3)prefer('field',44+v.hunger*.4,'禾音已收过好几茬麦子。多垦一畦，还能留些余粮。')
  if(!store&&(pressure>=6||w.trips>=8))prefer('store',43+pressure*4+w.level*6,'木料和矿石越堆越多，搭个棚子才好收拾。')
  else if(store&&store.uses>=6&&(pressure>=15||v.missed))prefer('store',62+pressure,'储物棚快堆满了，该加一层货架了。')
  if(!bench&&(v.plots.length>=1||w.trips>=3))prefer('bench',52+t.curiosity*.27+v.plots.length*4,'光用手劈木头太慢，先做张能修工具的台子。')
  else if(bench&&bench.uses>=3)prefer('bench',53+bench.uses,'小台子摆不下这么多工具，得给刨床腾个位置。')
  if(v.faith>=10&&v.faith>v.fear)prefer('shrine',72+v.faith,'守护神帮过我，想给星灯留个安稳的地方。')
  if(w.society.losses>=2||v.pauses||w.falls)prefer('tower',43+Math.min(42,w.society.losses*5+v.pauses*8+w.falls*10),'再有人走商遇险，我想在高处早些看见。')
  if(n.parcels>=5&&n.bond>=50&&w.society.met&&w.society.trades>=6)
    prefer('market',54+Math.min(30,n.parcels*2),'禾音的饼总能赶上绮罗的商队。搭个粮亭，让她们有地方装货、避雨吧。')
  return needs.filter(a=>a.score>0).sort((a,b)=>b.score-a.score)
}
// 只在回到聚落且能放下行囊时作出承诺。一次仅为一项工程占地。
export function consider(w:World,l:Land){
  const v=w.village
  if(v.project||!w.trips||w.time<v.rethink||dist(w.hero,l.sites[0])>.2)return
  if(w.mind.memories.some(e=>e.kind==='fall'&&w.time-e.time<18))return
  const damage=v.plots.find(p=>p.hp<70)
  const queue=priorities(w)
  if(!damage&&!queue.length){v.rethink=w.time+10;return}
  // 地形改变后首选地块可能已满，仍可升级原地设施。
  let next=queue[0],p=damage
  for(const candidate of queue){
    if(p)break
    next=candidate
    p=plot(w,next.kind)??place(w,l,next.kind)
  }
  if(!p){v.rethink=w.time+35;v.missed++;return}
  v.project=p.kind;v.repair=!!damage;v.started=w.time
  p.stage=0;p.work=0
  v.reason=damage?'天火伤了'+plotName(p)+'。先看看旧地基还能不能用。':next.reason
  remember(w,'promise',v.reason,5)
  if(!p.level)recordDay(w,'洛安选好'+plotName(p)+'的地块 · '+v.reason)
  const m=w.mind
  // 非紧急旧问题被新计划取代时，保留本次问询机会。避免先归档、再被自己的冷却拦截。
  const replace=m.question&&!/伤|求救|哨声|危险|天火/.test(m.question.text)
  const answered=m.history.find(e=>e.choice!=='未回应')
  if(replace)closeQuestion(w)
  if(m.frequency==='normal'&&!p.level&&(!answered||w.time-answered.time>=40))m.nextAsk=w.time
  ask(w,v.reason+'要先把这件事办完吗？')
}
