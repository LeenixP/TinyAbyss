import {DT,type Actor,type World} from './adventure'
import {clearLine,dist,route,earthAt,type Land,type Point} from './map'
import {blessed,knownBounty} from './divine'
import {ask,closeQuestion,dangerAt,remember,settleAdvice} from './mind'
import {consider,plot,shortage,usable,villageTitle} from './village-plan'
import {door,plotName,type Job,type Motion,type Plot} from './village-types'
import {recordDay,use} from './village-effects'

type Move=(w:World,a:Actor,speed:number,run:boolean)=>void
const forge={x:-16.19,z:2.98}
function motion(w:World,motion:Motion){
  if(w.village.motion!==motion){w.village.motion=motion;w.village.since=w.time}
}
export function pauseJob(w:World,threat=false){
  const v=w.village
  if(threat&&v.job&&['work','haul'].includes(v.job)&&v.motion!=='idle'&&w.time>=v.interrupted){
    v.pauses++
    v.interrupted=w.time+12
    const text='正要'+villageTitle(w)+'，附近忽然有了敌人'
    remember(w,'danger',text,7,0)
    recordDay(w,text)
    ask(w,'工地不太平。是等一等，还是趁空把活做完？')
  }
  motion(w,'idle')
  v.worked=0
}
export function needs(w:World){
  const v=w.village
  v.fatigue=Math.min(100,v.fatigue+DT*(v.motion==='build'?.88:w.hero.target>=0?.75:.54))
  v.hunger=Math.min(100,v.hunger+DT*.46)
  v.fear=Math.max(0,v.fear-DT*.07)
}
function begin(w:World,job:Job){
  const v=w.village
  v.job=job;v.worked=0;w.hero.route=[]
}
function end(w:World){
  w.village.job=null
  pauseJob(w)
  w.hero.action='idle';w.hero.since=w.time
  w.hero.route=[]
}
function assemble(w:World,p:Plot){
  const v=w.village,repair=v.repair
  const title=villageTitle(w)
  v.spent.wood+=p.wood;v.spent.ore+=p.ore
  p.wood=0;p.ore=0;p.stage=4;p.work=0;p.hp=100
  if(repair)v.repairs++
  else {if(p.level)v.raised++;p.level++}
  p.finished=w.time
  const text='洛安'+(repair?'修好了':p.level>1?'扩建成':'建成了')+plotName(p)
  recordDay(w,text)
  remember(w,'achievement',title+'，这回可以用上了',8,0)
  if(w.mind.advice?.id==='home')settleAdvice(w,4)
  if(w.mind.question?.text.startsWith(v.reason))closeQuestion(w)
  v.project=null;v.reason='';v.repair=false
  // 把下一次开工留到下一次外出回来，先使用新设施。
  v.rethink=w.time+Math.max(14,48-w.mind.traits.independence*.3)
  end(w)
}
function loadMaterials(w:World,p:Plot){
  const need=shortage(w,p),v=w.village
  const wood=Math.min(2,need.wood,w.stock.wood),ore=Math.min(2-wood,need.ore,w.stock.ore)
  if(!(wood+ore))return false
  w.stock.wood-=wood;w.stock.ore-=ore
  v.carry={wood,ore}
  return true
}
function selectJob(w:World,l:Land,p?:Plot){
  const v=w.village,m=w.mind,a=m.advice?.id
  if(m.goal==='rescue'||m.goal==='trade'&&w.society.phase==='market')return
  const home=dist(w.hero,l.sites[0])<.2
  const house=usable(w,'house'),bench=usable(w,'bench'),shrine=usable(w,'shrine')
  if(!home&&(w.bag.wood||w.bag.ore||w.bag.gold)&&(v.fatigue>=60||v.hunger>=56||p)){
    w.goal={...w.hero.spawn};w.site=0;w.hero.route=route(l,w.hero,w.goal)
    return
  }
  if(house&&v.fatigue>=60&&(!p||p.stage===0||v.fatigue>88)){begin(w,'sleep');return}
  if(v.food&&v.hunger>=56){begin(w,'eat');return}
  if(shrine&&v.faith>=v.fear+8&&w.time-v.lastPrayer>=150&&w.divine.light<8){begin(w,'pray');return}
  if(bench&&!v.tools&&w.stock.wood>=2&&w.stock.ore>=2&&(!p||w.stock.wood>3&&w.stock.ore>3)){
    begin(w,'craft');return
  }
  if(!p)return
  if(a==='bold'&&w.time-v.started<65&&!p.stage&&!v.carry.wood&&!v.carry.ore)return
  if(a==='safe'&&dangerAt(w,0)>0&&w.time-v.started<50&&!blessed(w))return
  const need=shortage(w,p)
  if(!need.wood&&!need.ore){begin(w,'work');return}
  if(need.wood&&w.stock.wood||need.ore&&w.stock.ore){
    begin(w,'fetch');return
  }
  if(w.bag.wood&&need.wood||w.bag.ore&&need.ore)return
  const known=l.sites.filter(s=>(s.kind==='wood'&&need.wood||s.kind==='ore'&&need.ore)&&
    w.sites[s.id].seen&&w.sites[s.id].readyAt<=w.time)
  const score=(s:Land['sites'][number])=>dist(w.hero,s)+dist(s,l.sites[0])*.35+
    dangerAt(w,s.id)*(1.5-m.traits.courage*.01)-(knownBounty(w,s.id)?12:0)
  for(const s of known.sort((a,b)=>score(a)-score(b))){
    const path=route(l,w.hero,s)
    if(!path.length)continue
    w.goal={x:s.x,z:s.z};w.site=s.id;w.hero.route=path
    return
  }
  // 没有可采材料时，继续原有探路、行商与巡桥计划，绝不在工地空等。
}
function destination(w:World,job:Job,p?:Plot):Point{
  const store=usable(w,'store')
  if(job==='fetch'||job==='store')return store&&store!==p?door(store):w.hero.spawn
  if(job==='sleep')return door(usable(w,'house')!)
  if(job==='eat')return w.hero.spawn
  if(job==='craft')return w.society.built.forge?forge:door(usable(w,'bench')!)
  if(job==='pray')return door(usable(w,'shrine')!)
  return door(p!)
}
const actions:Record<Job,string>={
  fetch:'取施工材料',haul:'搬运建材',work:'施工',sleep:'回屋睡觉',eat:'在火边吃麦饼',craft:'打磨工具',pray:'在神龛前祈愿',store:'调配库存'
}
export function villageStep(w:World,l:Land,move:Move):boolean{
  const v=w.village,h=w.hero
  if(w.goal||w.site>=0||w.mind.returning)return false
  if(w.mind.goal==='rescue'||w.mind.goal==='trade'&&w.society.phase==='market'){
    pauseJob(w);return false
  }
  if(!v.job)consider(w,l)
  const p=plot(w,v.project)
  if(!v.job)selectJob(w,l,p)
  const job=v.job
  if(!job)return false
  if(job==='sleep'&&!usable(w,'house')||job==='craft'&&!usable(w,'bench')||job==='pray'&&!usable(w,'shrine')){
    end(w);return true
  }
  if(['work','haul','fetch'].includes(job)&&v.interrupted>w.time&&!blessed(w)){
    pauseJob(w)
    if(dist(h,h.spawn)>.2){
      w.site=0;w.goal={...h.spawn};h.route=route(l,h,h.spawn)
      w.intent='暂避工地的危险'
      return true
    }
    return false
  }
  const d=destination(w,job,p)
  w.intent=job==='haul'?'给'+plotName(p!)+'送'+(v.carry.wood?'木料':'矿石'):actions[job]
  if(dist(h,d)>.02){
    const endPoint=h.route.at(-1)
    if(!endPoint||dist(endPoint,d)>.01)h.route=route(l,h,d)
    if(!h.route.length){
      v.missed++
      if(job!=='haul')end(w)
      else v.interrupted=w.time+15
      return false
    }
    if(job==='work')w.intent='回到'+plotName(p!)+'工地'
    motion(w,job==='haul'?'carry':'walk')
    move(w,h,job==='haul'?(earthAt(l,h.x,h.z)?.kind==='path'?2.4:1.75):v.fatigue>=90?2:2.6,false)
    return true
  }
  h.route=[];h.facing=Math.PI
  if(h.action!=='idle'){h.action='idle';h.since=w.time}
  if(job!=='work')v.worked+=DT
  if(job==='work'){
    if(!p||shortage(w,p).wood+shortage(w,p).ore>0){end(w);return true}
    const labels=p.kind==='field'?['清理石块','挖出田埂','垒起围边','开垄松土']:['清理地面','垒地基','架木梁','铺屋面']
    w.intent=villageTitle(w)+' · '+labels[p.stage]
    motion(w,p.stage===0?'clear':p.kind==='field'?'sow':'build')
    p.work+=DT*(v.tools?1.32:1)*(blessed(w)?1.25:1)*(v.hunger>85?.82:1)
    if(p.work>=(v.repair?2:p.level?4:3)){
      p.stage++;p.work=0
      if(v.tools)v.tools--
      if(p.stage===4)assemble(w,p)
    }
    return true
  }
  motion(w,job==='fetch'||job==='haul'||job==='store'?'drop':job)
  if(v.worked<({sleep:5,eat:2,fetch:.8,haul:1.25,craft:3.6,pray:3,store:1})[job])return true
  if(job==='fetch'&&p&&loadMaterials(w,p)){
    const store=usable(w,'store')
    if(store&&store!==p)use(w,store)
    begin(w,'haul');return true
  }
  if(job==='haul'&&p){
    p.wood+=v.carry.wood;p.ore+=v.carry.ore
    v.carry={wood:0,ore:0}
  }else if(job==='eat'&&v.food){v.food--;v.hunger=0;v.meals++}
  else if(job==='sleep'){
    const house=usable(w,'house')!
    v.fatigue=house.level===2?0:15;v.rested++
    h.hp=Math.min(h.maxHp,h.hp+20*house.level)
    use(w,house)
    recordDay(w,'洛安第一次在自己的屋檐下睡了个安稳觉')
  }else if(job==='craft'&&w.stock.wood&&w.stock.ore){
    const bench=usable(w,'bench')!
    w.stock.wood--;w.stock.ore--
    v.spent.wood++;v.spent.ore++
    v.tools=3*bench.level+(w.society.built.forge?2:0)
    use(w,bench)
    recordDay(w,'洛安第一次用木料和矿石打制了工具')
  }else if(job==='pray'){
    use(w,usable(w,'shrine')!)
    v.lastPrayer=w.time
    w.divine.light=Math.min(8,w.divine.light+1)
    if(w.divine.light===8)w.divine.next=0
    recordDay(w,'第一束祈愿化成了星辉')
  }
  end(w)
  return true
}
export function lookout(w:World,l:Land){
  const tower=usable(w,'tower')
  if(!tower||dist(tower,w.hero)>10)return false
  if(w.actors.some(a=>a.hp&&a.kind!=='deer'&&a.kind!=='guard'&&a.kind!=='neutral'&&dist(a,tower)<10&&clearLine(l,door(tower),a))){
    if(w.time-tower.usedAt>25)use(w,tower)
    return true
  }
  return false
}
