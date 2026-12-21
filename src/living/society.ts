import {stockCapacity,usable,plot} from './village-plan'
import {door} from './village-types'
import {recordDay,use} from './village-effects'
import { DT, type Stock, type World } from './adventure'
import { clearLine, dist, route, walkable, type Land, type Point } from './map'
import {keepMerchant,routeLosses,type MerchantEvent} from './chronicle'

type Facility='forge'|'alchemy'|'beacon'
export const stockLimit:Stock={wood:36,ore:36,herb:36,gold:120}
export const facilities:readonly {id:Facility,name:string,cost:Stock,effect:string}[]=[
  {id:'forge',name:'锻星炉',cost:{wood:5,ore:8,herb:0,gold:15},effect:'淬火刀箭，攻击 +3'},
  {id:'alchemy',name:'露华药台',cost:{wood:7,ore:3,herb:7,gold:20},effect:'草药恢复量 +16'},
  {id:'beacon',name:'回声烽灯',cost:{wood:10,ore:8,herb:3,gold:28},effect:'全谷接收绮罗的求援信号'}
]
const goods=['wood','ore','herb'] as const
type Cargo=typeof goods[number]
const names={wood:'木材',ore:'矿石',herb:'草药'}
// 绮罗常走的三座货站。她只认识这些驿点和交易地，不共享洛安的地图。
const stop={wood:9,ore:8,herb:10}
const stall=(l:Land)=>({x:l.sites[0].x+1.44,z:l.sites[0].z+.92})
export type Merchant=Point & {
  id:100,action:'walk'|'run'|'idle'|'rest',since:number,route:Point[],facing:number
}
export type Society={
  merchant:Merchant,phase:'travel'|'market'|'ambush'|'retreat',personality:'谨慎'|'果敢',
  cargo:Cargo,returning:boolean,stocked:boolean,plan:Cargo|null,demand:Cargo|null,
  danger:Record<Cargo,number>,deadline:number,safeUntil:number,lastThreat:number,
  met:boolean,bond:number,rescues:number,losses:number,trades:number,gifts:number,
  revision:number,memory:{time:number,text:string}[],
  built:Record<Facility,boolean>,ward:number,lamps:number,shipments:number
}
export function createSociety(l:Land):Society {
  const cargo=goods[l.seed%goods.length],{x,z}=l.sites[stop[cargo]]
  return {
    merchant:{id:100,x,z,action:'idle',since:0,facing:0,route:route(l,{x,z},stall(l))},
    personality:l.seed%2?'谨慎':'果敢',phase:'travel',cargo,returning:true,stocked:true,plan:null,demand:null,
    danger:{wood:0,ore:0,herb:0},deadline:0,safeUntil:0,lastThreat:0,
    met:false,bond:0,rescues:0,losses:0,trades:0,gifts:0,revision:0,memory:[],
    built:{forge:false,alchemy:false,beacon:false},ward:0,lamps:0,shipments:0
  }
}

function record(w:World,text:string){
  w.log.unshift({time:w.time,text})
  w.log.length=Math.min(w.log.length,20)
}
export function pathLength(from:Point,path:Point[]){
  let total=0,last=from
  for(const p of path){total+=dist(last,p);last=p}
  return total
}
// 未改地时沿用直线距离，保住旧谷原有随机与节奏；有山脊/裂谷/土丘后按真实绕路长度估价。
export function merchantTravelDistance(l:Land,from:Point,dest:Point){
  if(!(l.strokes?.length||l.earth?.length))return dist(from,dest)
  const path=route(l,from,dest)
  return path.length?pathLength(from,path):Infinity
}
export function merchantDetour(w:World,what:string){
  const s=w.society
  const line=what+'挡在前面，去货站只能绕远路'
  if(s.memory.some(e=>e.text===line))return
  remember(w,line,'miracle')
}
function remember(w:World,text:string,event?:MerchantEvent,site=-1){
  const s=w.society
  if(event)keepMerchant(w,event,text,site)
  s.memory.unshift({time:w.time,text})
  if(s.memory.length>12)s.memory.pop()
  s.revision++
  record(w,'绮罗 · '+text)
}
export function merchantWitness(w:World,text:string,violent:boolean){
  const s=w.society
  if(violent){
    s.danger[s.cargo]=Math.max(s.danger[s.cargo],w.time+45)
    if(s.plan===s.cargo)s.plan=null
  }
  remember(w,text,'miracle')
}
export function nextFacility(w:World){
  if(w.level<3)return null
  return facilities.find(f=>!w.society.built[f.id])??null
}
const keys=[...goods,'gold'] as const
function pay(w:World,price:Stock){
  if(!keys.every(k=>w.stock[k]>=price[k]))return false
  for(const k of keys)w.stock[k]-=price[k]
  return true
}
export function buildFacility(w:World){
  const f=nextFacility(w)
  if(!f||!w.hero.hp||dist(w.hero,w.hero.spawn)>2.5||!pay(w,f.cost))return false
  w.society.built[f.id]=true
  record(w,'建成'+f.name+' · '+f.effect)
  return true
}

// 货站优先按最近一次见面得知的缺口采购。走过险路后会先换一条。
function routes(w:World,l:Land){
  const s=w.society
  if(s.phase!=='market'||s.deadline<=w.time||s.plan!==null)return []
  return goods.filter(k=>s.danger[k]<=w.time&&route(l,s.merchant,l.sites[stop[k]]).length>0)
}
export function merchantContext(w:World,l:Land){
  const s=w.society
  return {
    name:'绮罗',role:'行商',personality:s.personality,location:s.phase==='market'?'松灯小筑':'商路',
    intent:merchantIntent(w,l),request:s.demand,relationship:s.met?s.bond:null,
    memories:s.memory.slice(0,4).map(m=>m.text),availableGoals:routes(w,l) as string[]
  }
}
export function applyMerchant(w:World,l:Land,goal:string){
  const choice=routes(w,l).find(k=>k===goal)
  if(!choice)return false
  w.society.plan=choice
  remember(w,'下一趟去'+l.sites[stop[choice]].name+'进货')
  return true
}
export function merchantIntent(w:World,l:Land){
  const s=w.society
  if(s.phase==='ambush')return '遇袭，守护货箱'
  if(s.phase==='retreat')return '弃货撤回小筑'
  if(s.phase==='market')return s.plan?'准备去'+l.sites[stop[s.plan]].name:s.stocked?'摆摊出售'+names[s.cargo]:'在小筑歇脚'
  return s.returning?'运送'+names[s.cargo]+'回小筑':'去'+l.sites[stop[s.cargo]].name+'进货'
}
export function cargoScore(w:World,l:Land,k:Cargo){
  const s=w.society,dest=l.sites[stop[k]],terrain=!!(l.strokes?.length||l.earth?.length)
  const travel=merchantTravelDistance(l,s.merchant,dest)
  if(!Number.isFinite(travel))return null
  // 近期危险解除后，丢过货的路仍稍有顾虑，紧缺的委托可以盖过这点犹豫；改地后更看重实际绕路脚程。
  return (k===s.cargo?-4:0)+(k===s.demand?6:0)-Math.max(0,s.danger[k]-w.time)
    -Math.min(3,routeLosses(w,stop[k]))*(s.personality==='谨慎'?.8:.4)
    -travel*(terrain?(s.personality==='谨慎'?.22:.1):(s.personality==='谨慎'?.14:.03))
    +(k===goods[(w.seed+s.revision)%3]?2:0)
}
function depart(w:World,l:Land){
  const s=w.society
  let next:Cargo|null=s.plan
  const terrain=!!(l.strokes?.length||l.earth?.length)
  if(next&&terrain&&!route(l,s.merchant,l.sites[stop[next]]).length){
    remember(w,'原定的货站被改道阻断，只好另选一趟')
    next=null
  }
  if(!next){
    let best=-Infinity,pick:Cargo|null=null
    for(const k of goods){
      const score=cargoScore(w,l,k)
      if(score===null)continue
      if(score>best){best=score;pick=k}
    }
    if(!pick){
      s.plan=null
      s.deadline=w.time+15
      remember(w,'山脊或深谷把去货站的路都隔断了，只好留在谷里等路通')
      return
    }
    next=pick
  }
  s.cargo=next
  s.plan=null
  s.returning=s.stocked=false
  s.phase='travel'
  s.merchant.route=route(l,s.merchant,l.sites[stop[s.cargo]])
  remember(w,'启程去'+l.sites[stop[s.cargo]].name+'采购'+names[s.cargo])
}

export const roadPrice:Stock={wood:3,ore:2,herb:2,gold:14}
function offer(w:World){
  const s=w.society
  if(s.phase!=='market'||!s.stocked||w.time>=s.deadline)return null
  if(s.built.beacon&&(s.lamps<2||s.ward<=2)&&keys.every(k=>w.stock[k]>=roadPrice[k]))return 'road'
  if(w.stock[s.cargo]<8&&w.stock.gold>=(s.bond>=30?5:8))return 'goods'
  return null
}
function trade(w:World){
  const s=w.society,deal=offer(w)
  if(!deal)return
  if(deal==='road'){
    if(!pay(w,roadPrice))return
    s.shipments++
    const lamps=Math.min(2,Math.floor(s.shipments/3))
    s.ward=Math.min(8,s.ward+5)
    remember(w,lamps>s.lamps?'和洛安点亮'+(lamps===1?'南桥':'北桥')+'的守路灯':'收下建材与路费，赠洛安护符',
      lamps>s.lamps?'lamp':'trade')
    if(lamps>s.lamps)recordDay(w,(lamps===1?'南桥':'北桥')+'亮起守路灯，绮罗可以安心过桥了')
    s.lamps=lamps
  }else{
    const price=s.bond>=30?5:8
    w.stock.gold-=price
    w.stock[s.cargo]+=3
    remember(w,'向洛安出售 3 份'+names[s.cargo]+'，收取 '+price+' 金币','trade')
  }
  s.bond=Math.min(100,s.bond+3)
  s.trades++
  s.stocked=false
}
function visible(w:World,l:Land,range:number){
  const m=w.society.merchant
  return w.hero.hp>0&&dist(w.hero,m)<range&&clearLine(l,w.hero,m)
}
export function merchantGoal(w:World,l:Land):'rescue'|'trade'|null {
  const s=w.society
  if(!w.hero.hp||s.deadline<=w.time)return null
  if(s.phase==='ambush'&&(s.built.beacon||visible(w,l,7)||s.met&&dist(w.hero,s.merchant)<17))return 'rescue'
  if(offer(w)&&(s.met||visible(w,l,7)))return 'trade'
  return null
}
function returnStall(w:World,l:Land){
  const market=usable(w,'market')
  return market&&w.society.stocked&&w.society.bond>=25?door(market):stall(l)
}
function arrive(w:World,l:Land){
  const s=w.society
  if(!s.returning){
    s.returning=s.stocked=true
    s.merchant.route=route(l,s.merchant,returnStall(w,l))
    remember(w,'在'+l.sites[stop[s.cargo]].name+'补齐货物')
    return
  }
  s.phase='market'
  s.deadline=w.time+(s.stocked?18:10)
  const market=usable(w,'market')
  if(market&&dist(s.merchant,door(market))<.1){
    use(w,market)
    recordDay(w,'风铃粮亭第一次开市，松灯集有了固定的商路')
    remember(w,'在风铃粮亭卸下'+names[s.cargo]+'，这趟不必露天摆摊了')
  }else remember(w,s.stocked?'回谷摆摊，带来了'+names[s.cargo]:'回到小筑清点损失')
  if(s.stocked&&s.rescues>s.gifts&&w.stock.ore<stockCapacity(w)){
    const n=Math.min(2,stockCapacity(w)-w.stock.ore)
    w.stock.ore+=n
    s.gifts++
    remember(w,'为答谢洛安解围，留下 '+n+' 份矿石','gift')
  }
}

function motion(w:World,action:Merchant['action']){
  const m=w.society.merchant
  if(m.action!==action){m.action=action;m.since=w.time}
}
function travel(w:World,l:Land){
  const s=w.society,m=s.merchant,next=m.route[0]
  if(!next){arrive(w,l);return}
  const running=s.phase==='retreat'
  motion(w,running?'run':'walk')
  const d=dist(m,next),pace=(running?3.6:1.69)*DT
  if(d>.001)m.facing=Math.atan2(next.x-m.x,next.z-m.z)
  if(d>pace){
    m.x+=(next.x-m.x)*pace/d
    m.z+=(next.z-m.z)*pace/d
  }else{
    m.x=next.x;m.z=next.z
    m.route.shift()
    if(!m.route.length)arrive(w,l)
  }
}

// 野兽与哨兵造成的是商路风险，不绕过战斗层额外制造伤害。
function threat(w:World,l:Land){
  const s=w.society,m=s.merchant
  if(dist(m,l.sites[0])<4||l.bridges.some((b,i)=>i<s.lamps&&dist(m,b)<6))return false
  return w.actors.some(a=>a.hp&&a.kind!=='deer'&&a.kind!=='guard'&&a.kind!=='neutral'&&dist(m,a)<3&&clearLine(l,m,a))
}
export function stepSociety(w:World,l:Land){
  const s=w.society,m=s.merchant
  if(!s.met&&visible(w,l,4.5)){
    s.met=true
    remember(w,'在谷中结识洛安','meet')
  }
  if(s.phase==='market'){
    motion(w,'rest')
    if(w.time>=s.deadline){depart(w,l);return}
    if(visible(w,l,2.4)){
      trade(w)
      s.demand=goods.reduce((min,k)=>w.stock[k]<w.stock[min]?k:min)
    }
    return
  }
  if(s.phase==='retreat'||w.time<s.safeUntil){travel(w,l);return}
  const blocked=threat(w,l)
  if(blocked){
    s.lastThreat=w.time
    if(s.phase!=='ambush'){
      s.phase='ambush'
      s.deadline=w.time+(s.personality==='谨慎'?13:18)
      motion(w,'idle')
      remember(w,'在'+(m.z<0?'北':'南')+'路遇袭，吹哨求援')
    }
  }
  if(s.phase==='ambush'){
    if(!blocked&&visible(w,l,3.5)){
      s.rescues++
      s.bond=Math.min(100,s.bond+18)
      s.phase='travel'
      // 结伴脱围后保留一段通畅商路，避免离开又在同一趟回程反复呼救。
      s.safeUntil=w.time+25
      remember(w,'洛安护我脱险，回程要留一份谢礼','rescue')
    }else if(!blocked&&w.time-s.lastThreat>4){
      s.phase='travel'
      s.safeUntil=w.time+13
      remember(w,'敌人散去，货箱保住了')
    }else if(w.time>=s.deadline){
      s.losses++
      s.stocked=false
      s.returning=true
      s.phase='retreat'
      s.danger[s.cargo]=w.time+(s.personality==='谨慎'?110:62)
      m.route=route(l,m,stall(l))
      remember(w,'丢下货箱逃回小筑，暂避'+l.sites[stop[s.cargo]].name,'loss',stop[s.cargo])
    }
    return
  }
  travel(w,l)
}

export function validSociety(w:World,l:Land):boolean{
  const s=w.society,m=s?.merchant
  const count=(v:number,max=0xffffffff)=>Number.isInteger(v)&&v>=0&&v<=max
  const timer=(v:number,max=w.time+120)=>Number.isFinite(v)&&v>=0&&v<=max
  const point=(p:Point)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&walkable(l,p.x,p.z)
  if(!s||!point(m)||m.id!==100||!timer(m.since,w.time)||!Number.isFinite(m.facing)||Math.abs(m.facing)>Math.PI||
    !['walk','run','idle','rest'].includes(m.action)||!Array.isArray(m.route)||m.route.length>256||
    !m.route.every((p,i)=>point(p)&&clearLine(l,i?m.route[i-1]:m,p)))return false
  if(!['travel','market','ambush','retreat'].includes(s.phase)||!['谨慎','果敢'].includes(s.personality)||
    !goods.includes(s.cargo)||!goods.every(k=>timer(s.danger?.[k]))||!timer(s.deadline)||!timer(s.safeUntil)||
    !timer(s.lastThreat,w.time)||!(s.plan===null||s.phase==='market'&&goods.includes(s.plan))||
    !(s.demand===null||goods.includes(s.demand))||![s.returning,s.stocked,s.met].every(b=>typeof b==='boolean'))return false
  // 归途开工、完工或受损不改变在途交易约定。下一趟进货后才重新选址。
  const booth=plot(w,'market')
  const reserved=booth?.level&&dist(m.route.at(-1)??m,door(booth))<.001
  const end=s.returning?reserved?door(booth!):stall(l):l.sites[stop[s.cargo]]
  if(s.phase==='market'?(m.route.length||!s.returning||dist(m,end)>.001):
    dist(m.route.at(-1)??m,end)>.001||s.phase==='retreat'&&(!s.returning||s.stocked))return false
  if(!count(s.bond,100)||!count(s.ward,8)||!count(s.lamps,2)||!count(s.shipments,s.trades)||
    s.lamps!==Math.min(2,Math.floor(s.shipments/3))||!count(s.gifts,s.rescues)||
    ![s.revision,s.rescues,s.losses,s.trades].every(v=>count(v)))return false
  if(!facilities.every(({id},i)=>typeof s.built?.[id]==='boolean'&&
    (!s.built[id]||w.level===3&&(i===0||s.built[facilities[i-1].id])))||s.shipments&&!s.built.beacon)return false
  return Array.isArray(s.memory)&&s.memory.length===Math.min(s.revision,12)&&s.memory.every(e=>
    e&&timer(e.time,w.time)&&typeof e.text==='string'&&e.text.length<90&&!/[<>]/.test(e.text))
}
