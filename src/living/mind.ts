import type { World, Stock } from './adventure'
import { dist, LEGACY_SITE_COUNT, nearestLand, regionAt, type Land, type Point } from './map'
import { localProvider } from './decision'
import { strategyRequest } from './perception'
import { merchantGoal, nextFacility } from './society'
import { keepHero,keepOutcome } from './chronicle'

export const goals={
  home:'安顿家园', survey:'绘制谷地图', relic:'寻回星枝弓', watch:'守护双桥',
  rescue:'接应遇险商人', trade:'互通有无', vigil:'点燃守夜星灯'
}
export type Goal=keyof typeof goals
export const kinds=['danger','discovery','promise','achievement','friend','fall','lesson','gift','miracle'] as const
type Memory={time:number,text:string,kind:typeof kinds[number],importance:number,site:number}
export const adviceIds=['pledge','home','bold','safe','help','trust','news','wish','survey','relic','watch','vigil','trade'] as const
export type Advice=typeof adviceIds[number]
export type InputRecord={tick:number,task:string,actor:'hero'|'merchant'|'guardian'|'frequency',goal:string,plan:string[],thought:string,message:string,options:string[]}
export type Mind={
  traits:{courage:number,curiosity:number,kindness:number,independence:number},
  needs:{safety:number,home:number,discovery:number,friendship:number},
  mood:string,moodUntil:number,trust:number,memories:Memory[],
  goal:Goal,started:number,plan:string[],thought:string,completed:number,stars:number,lightUntil:number,
  visited:number[],surveyed:number[],returning:boolean,progress:number,reconsider:boolean,
  question:null|{text:string,until:number},unread:number,serial:number,nextAsk:number,
  frequency:'often'|'normal'|'major'|'silent'|'auto',notifications:boolean,quietUntil:number,
  history:{time:number,question:string,choice:string,reply:string}[],
  advice:null|{id:Advice,until:number,goal:Goal,accepted:boolean},
  summary:string,voice:string,voiceUntil:number,options:string[],records:InputRecord[],discarded:number,
  revision:number,event:'dialogue'|'major'|'discovery'|'plan',lastNeed:number,lastDanger:number
}
export function newMind(seed:number):Mind{
  // 单独生成性格，避免改变地形和战斗随机序列。
  let n=seed^0x5a83bf
  const trait=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return 22+(n>>>16)%60}
  const traits={courage:trait(),curiosity:trait(),kindness:trait(),independence:trait()}
  return {traits,trust:55,needs:{safety:0,home:85,discovery:90,friendship:0},
    mood:'好奇',moodUntil:20,memories:[],goal:'survey',started:0,plan:['查看道路','记下新地标','回家绘图'],
    thought:'趁天还亮，去看看谷里的路通向哪里。',completed:0,stars:0,lightUntil:0,
    visited:[],surveyed:[],returning:false,progress:0,reconsider:true,
    question:null,unread:0,serial:0,nextAsk:4,frequency:'normal',notifications:true,quietUntil:0,
    history:[],advice:null,summary:'',voice:'',voiceUntil:0,options:[],records:[],discarded:0,
    revision:0,event:'major',lastNeed:-1,lastDanger:-100}
}
export function record(w:World,entry:Omit<InputRecord,'tick'>){
  const m=w.mind
  m.records.push({tick:Math.round(w.time*30),...entry})
  if(m.records.length>96){m.records.shift();m.discarded++}
}
export function signal(w:World,event:Mind['event']){
  const m=w.mind
  m.revision++
  m.event=event
}
export function mood(w:World,value:string,duration=18){
  w.mind.mood=value
  w.mind.moodUntil=w.time+duration
}
export function remember(w:World,kind:Memory['kind'],text:string,importance:number,site=-1){
  const m=w.mind,events=m.memories
  const i=events.findIndex(x=>x.text===text&&x.kind===kind&&x.site===site)
  if(i>=0)events.splice(i,1)
  events.unshift({time:w.time,text,kind,importance,site})
  keepHero(w,events[0])
  if(events.length>32){
    const score=(a:Memory)=>a.importance*60+a.time+(a.site===w.site?20:0)
    const weakest=events.reduce((a,b)=>score(a)<=score(b)?a:b)
    events.splice(events.indexOf(weakest),1)
  }
  if(importance>=6){
    w.log.unshift({time:w.time,text})
    w.log.length=Math.min(w.log.length,20)
    signal(w,'major')
  }
}
export function dangerAt(w:World,id:number){
  let danger=0
  for(const a of w.mind.memories)if((a.kind==='danger'||a.kind==='fall')&&(id===-1||a.site===id))
    danger=Math.max(danger,a.importance*Math.max(0,1-(w.time-a.time)/360))
  return danger
}
export function closestKnown(w:World,l:Land){
  let id=0
  for(const p of l.sites)if(w.sites[p.id].seen&&dist(w.hero,p)<dist(w.hero,l.sites[id]))id=p.id
  return id
}
export function riskThreshold(w:World){
  const m=w.mind
  return .44-m.traits.courage*.0023+({bold:-.09,safe:.12,balanced:0}[w.stance])+
    (m.mood==='紧张'?.05:m.mood==='自信'?-.03:0)
}
export function building(w:World){
  if(w.level===1)return {name:'驿站木楼',cost:{wood:3,ore:2,herb:0,gold:0}}
  if(w.level===2)return {name:'驿站石塔',cost:{wood:6,ore:4,herb:0,gold:8}}
  return nextFacility(w)
}
export const lampCost={wood:5,ore:4,herb:2,gold:18}
export const resources=['wood','ore','herb','gold'] as const
const labels={wood:'木材',ore:'矿石',herb:'草药',gold:'金币'}
export function missing(w:World,c:Stock,bag=true){
  return resources.filter(k=>w.stock[k]+(bag?w.bag[k]:0)<c[k])
}
export function goalTitle(w:World){
  return w.mind.goal==='home'&&building(w)?'建起'+building(w)!.name:goals[w.mind.goal]
}
export function reflection(w:World){
  const m=w.mind
  if(!w.hero.hp)return '得等人来接我了。下回出门，我想多带一包药。'
  const recent=m.memories[0]
  if(recent?.kind==='miracle'&&w.time-recent.time<9)return recent.text+'。'
  if(m.needs.safety>68)return w.bag.herb?'先把伤包扎好，再走下一段。':'身上没有药了，不能再硬撑。'
  if(m.returning)return '这一路有了收获，先把它平安带回去。'
  if(w.restUntil&&m.memories.length)return '坐在火边，又想起了那一刻。'+m.memories[0].text
  return m.thought
}
export function ask(w:World,text:string,major=true){
  const m=w.mind
  if(m.question||w.time<m.nextAsk||m.frequency==='auto'||m.frequency==='silent'||
     (m.frequency==='major'&&!major))return
  m.question={text,until:w.time+26}
  m.unread=Math.min(99,m.unread+1)
  m.serial++
  m.options=[]
  m.nextAsk=w.time+(m.frequency==='often'?45:m.frequency==='major'?145:85)+(70-m.trust)*.45+m.traits.independence*.22
}
export function updateNeeds(w:World){
  const m=w.mind,t=m.traits
  const b=building(w)
  const old=w.sites.slice(0,LEGACY_SITE_COUNT)
  m.needs={
    safety:Math.min(100,Math.round(100*(1-w.hero.hp/w.hero.maxHp)+dangerAt(w,-1)*2)),
    home:b?Math.round(52+30/w.level+missing(w,b.cost).length*3):0,
    discovery:Math.round(100*old.filter(s=>!s.seen).length/Math.max(1,old.length)),
    friendship:w.society.met?Math.min(100,Math.round(t.kindness*.65+w.society.bond*.4)):0
  }
}
export function closeQuestion(w:World){
  const m=w.mind
  if(!m.question)return
  m.history.unshift({time:w.time,question:m.question.text,choice:'未回应',reply:goalTitle(w)+' · '+w.intent})
  m.history.length=Math.min(m.history.length,24)
  m.question=null;m.serial++;m.options=[]
}
export function upkeep(w:World){
  const m=w.mind
  if(w.time>=m.moodUntil)m.mood='平静'
  if(m.frequency==='silent'&&w.time>=m.quietUntil)m.frequency='normal'
  if(m.question&&m.question.until<=w.time)closeQuestion(w)
  if((m.voice||m.options.length)&&m.voiceUntil<=w.time){m.voice='';m.options=[];m.serial++}
  if(m.advice&&w.time>=m.advice.until)settleAdvice(w,0)
  if(w.time-m.lastNeed>=1){m.lastNeed=w.time;updateNeeds(w)}
}
export function settleAdvice(w:World,delta:number){
  const m=w.mind,a=m.advice
  if(!a)return
  if(delta&&a.accepted){
    keepOutcome(w,a.id,delta)
    m.trust=Math.max(10,Math.min(95,m.trust+delta))
    remember(w,'lesson',delta>0?'照着神谕，平安办到了「'+goals[a.goal]+'」。':'上回听劝去冒险，却带着伤撤了回来。',7)
  }
  m.advice=null
  w.stance='balanced'
}
export function injured(w:World,l:Land,fall=false){
  const m=w.mind,id=closestKnown(w,l)
  if(!fall&&w.time-m.lastDanger<12)return
  m.lastDanger=w.time
  mood(w,fall?'沮丧':'紧张',36)
  m.traits.courage=Math.max(10,m.traits.courage-(fall?3:1))
  remember(w,fall?'fall':'danger',(fall?'倒下了':'被逼退了')+'，离我最近的路标是'+l.sites[id].name,fall?10:8,id)
  if(m.advice?.id==='bold')settleAdvice(w,-4)
  ask(w,'这次伤得不轻。再上路前，要多准备些东西吗？')
}
export function discovered(w:World,l:Land,id:number){
  const m=w.mind,p=l.sites[id]
  w.sites[id].seen=true
  if(m.goal==='survey')m.progress++
  const major=id<=2
  remember(w,'discovery','我在路上发现了'+p.name,major?7:3,id)
  if(!major)signal(w,'discovery')
  if(m.mood!=='紧张')mood(w,'好奇',12)
  if(major)ask(w,id===2?'石门那边有宝箱，也有守卫。值得冒险吗？':'那面赤旗下面有守卫。绕开还是试探一下？')
  else if(p.kind==='ore'||p.kind==='wood')ask(w,'发现了'+p.name+'。该为家园带些材料，还是再走远一点？',false)
}

// 只用道路测绘点探索未知区域。坐标与具体资源的种类、名称、刷新状态无关。
// 后 9 个测绘点位于旧谷之外，把踏勘目标延伸到密林、山脉、湖岸、草原、荒野、营地、城镇与遗庭。
const posts=[[-10,7],[-8,-2],[-18,-5],[-12,-8],[-5,11],[-5,-9],[7,-7],[11,5],[9,10],[18,9],[17,1],[16,-8],
  [-34,-19],[30,-19],[6,-22],[-31,18],[-34,0],[28,-3],[27,-11],[32,13],[35,22]]
export const surveyCount=posts.length
export function frontier(w:World,l:Land){
  const m=w.mind
  let best=Infinity,goal:Point|null=null
  for(const [i,[x,z]] of posts.entries()){
    if(m.surveyed.includes(i))continue
    // 拿到星枝弓、有了远程自保能力之后，踏勘才延伸出旧谷；前期节奏保持原样。
    if(i>=12&&!w.bow)continue
    const p=nearestLand(l,{x,z}),risk=regionAt(l,p)?.danger??1
    const score=dist(p,w.hero)+(x>0?(50-m.traits.curiosity)*.14:0)+(risk-1)*(1.3-m.traits.curiosity*.01)
    if(score<best){best=score;goal=p}
  }
  return goal
}
export function observeRoad(w:World,l:Land){
  const m=w.mind
  for(const [i,[x,z]] of posts.entries())if(!m.surveyed.includes(i)){
    const p=nearestLand(l,{x,z})
    if(Math.hypot(p.x-w.hero.x,p.z-w.hero.z)<1.9)m.surveyed.push(i)
  }
}
export function availableGoals(w:World,l:Land):Goal[]{
  const g:Goal[]=[],m=w.mind
  const social=merchantGoal(w,l)
  if(social)g.push(social)
  if(building(w))g.push('home')
  if(m.needs.safety<75&&w.sites[2].seen&&!w.bow)g.push('relic')
  if(frontier(w,l))g.push('survey')
  if(w.bow&&w.level===3&&w.time>=m.lightUntil&&w.sites[2].seen)g.push('vigil')
  g.push('watch')
  return g
}
export function stages(w:World,g:Goal):string[]{
  switch(g){
    case 'survey':return ['沿路踏勘','记下新地标','回家绘图']
    case 'home':case 'vigil':{
      const b=building(w),c=g==='home'?b?.cost:lampCost
      const plan=c?missing(w,c).map(k=>'筹集'+labels[k]):[]
      return g==='home'?[...plan,'回家建'+(b?.name??'家园')]:[...plan,'去遗庭取星火','回家点灯']
    }
    case 'trade':return ['赴约','交换物资']
    case 'rescue':return ['赶到求救处','清除威胁','确认绮罗安全']
    case 'relic':return ['接近遗庭','寻找宝箱','带弓回家']
    case 'watch':return ['巡视两座桥','驱赶威胁','回家报平安']
  }
}
function motive(w:World,g:Goal){
  const m=w.mind
  switch(g){
    case 'home':return '想在下次天黑前，为家里添一座'+building(w)?.name+'。'
    case 'survey':return m.traits.curiosity>50?'地图还有空白，我想知道路的尽头是什么。':'先认清回家的路，遇险才有退路。'
    case 'watch':return w.society.met?'绮罗下次过桥时，我想让她走得安心些。':'桥边常有狼出没，我去巡一圈。'
    case 'rescue':return w.society.gifts?'她送过我物资，这回轮到我去接她了。':'听见求救声了！我不能把人留在那里。'
    case 'trade':return '趁她还没收摊，把手头的余粮换成路上的保障。'
    case 'relic':return dangerAt(w,2)>0?'遗庭让我吃过苦头。这次我会留一手。':'星陨遗庭的宝箱里，到底藏着什么？'
    case 'vigil':return '取回遗庭的星火，就能让夜路安稳一阵子。'
  }
}
export function adopt(w:World,g:Goal,plan=stages(w,g)){
  const m=w.mind
  if(g!==m.goal||m.reconsider){
    m.started=w.time;m.progress=0;m.returning=false;m.visited=[]
  }
  m.goal=g;m.reconsider=false;m.plan=plan;m.thought=motive(w,g)
  m.options=[];m.serial++
  if(!['attack','shoot','drink','down','gather'].includes(w.hero.action)&&w.site!==0){
    w.goal=null;w.site=-1;w.hero.route=[]
  }
}
export function rankedGoals(w:World,l:Land){
  const m=w.mind,t=m.traits,n=m.needs
  const scores:Record<Goal,number>={
    home:n.home+(100-t.curiosity)*.32, survey:n.discovery*.65+t.curiosity*.7+20,
    trade:55+n.friendship+(building(w)?0:35),rescue:85+t.kindness+n.friendship-n.safety,
    watch:36+t.courage*.35, relic:118+t.curiosity*.36-dangerAt(w,2)*5,
    vigil:96+t.curiosity*.24+(building(w)?-42:0)
  }
  if(m.advice?.accepted)scores[m.advice.goal]+=88
  if(m.completed&&m.goal!=='home')scores[m.goal]-=14
  const candidates=availableGoals(w,l)
  return candidates.sort((a,b)=>scores[b]-scores[a])
}
export function proposal(w:World,l:Land,limit=4){
  const available=rankedGoals(w,l)
  return strategyRequest(w,l,available,Object.fromEntries(available.map(g=>[g,stages(w,g)])),limit)
}
export function decide(w:World,l:Land){
  const m=w.mind
  updateNeeds(w)
  const d=localProvider.decide(proposal(w,l))
  if(!d||d.task!=='strategy')return
  adopt(w,d.goal as Goal,d.plan)
  if(m.event!=='major'||!m.memories[0]||w.time-m.memories[0].time>.5)signal(w,'plan')
}
export function finish(w:World,ok:boolean,text:string){
  const m=w.mind
  if(ok){
    m.completed++
    if(m.goal==='relic'||m.goal==='rescue'&&w.society.rescues%3===1)m.traits.courage=Math.min(90,m.traits.courage+1)
    mood(w,m.goal==='trade'?'感激':'自信')
  }else mood(w,'沮丧',10)
  remember(w,ok?'achievement':'lesson',text,ok?8:5)
  if(m.advice&&!(m.advice.id==='home'&&w.village.project)&&(m.advice.goal===m.goal||m.advice.id==='safe'))settleAdvice(w,ok?3:0)
  m.reconsider=true
  m.returning=false
  m.serial++
}
