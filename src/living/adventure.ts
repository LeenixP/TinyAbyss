import { touches } from '../game/duel'
import { clearLine, dist, route, walkable, type Land, type Point } from './map'

export const DT=1/30
export type Actor=Point & {
  id:number,kind:'hero'|'wolf'|'deer'|'goblin'|'archer',facing:number,hp:number,maxHp:number,
  action:'idle'|'walk'|'run'|'attack'|'shoot'|'gather'|'rest'|'down'|'drink',
  since:number,hitAt:number,aim:Point,target:number,spawn:Point,route:Point[],coolAt:number,respawnAt:number,nextAt:number
}
export type Weapon='sword'|'bow'
export type Stock={wood:number,ore:number,herb:number,gold:number}
export type World={
  seed:number,time:number,hero:Actor,actors:Actor[],level:number,
  sites:{seen:boolean,readyAt:number}[],arrows:(Point & {from:Point,to:Point,owner:number})[],rng:number,
  auto:boolean,stance:'safe'|'bold'|'balanced',weapon:Weapon,bow:boolean,rank:number,xp:number,
  bag:Stock,stock:Stock,trips:number,kills:number,falls:number,goal:Point|null,site:number,manual:boolean,
  intent:string,log:{time:number,text:string}[],focus:number,restUntil:number
}

const stats={
  hero:{hp:100,speed:2.65,sight:3.8,power:13,name:'英雄'},
  wolf:{hp:28,speed:3.25,sight:5.6,power:9,name:'灰狼'},
  deer:{hp:16,speed:2.85,sight:4,power:0,name:'林鹿'},
  goblin:{hp:36,speed:2.55,sight:4.8,power:12,name:'哥布林'},
  archer:{hp:28,speed:2.4,sight:6,power:15,name:'弓手'}
}
const point=({x,z}:Point)=>({x,z})
function chance(w:World){
  w.rng=(Math.imul(w.rng,1664525)+1013904223)>>>0
  return w.rng/4294967296
}
function actor(id:number,kind:Actor['kind'],p:Point):Actor {
  return {id,kind,...point(p),spawn:point(p),hp:stats[kind].hp,maxHp:stats[kind].hp,
    facing:1.2,action:'idle',since:0,hitAt:-10,aim:point(p),target:-1,route:[],coolAt:0,respawnAt:0,nextAt:id*.06}
}
const empty=():Stock=>({wood:0,ore:0,herb:0,gold:0})
export function createWorld(l:Land):World {
  const [home,camp,ruin]=l.sites
  const forest=l.sites.find(s=>s.kind==='wood' && s.x<0)!
  const w:World={seed:l.seed,time:0,hero:actor(0,'hero',home),actors:[],level:1,
    sites:l.sites.map(s=>({seen:dist(s,home)<5,readyAt:0})),arrows:[],rng:l.seed,
    auto:true,stance:'balanced',weapon:'sword',bow:false,rank:1,xp:0,bag:empty(),stock:empty(),
    trips:0,kills:0,falls:0,goal:null,site:-1,manual:false,intent:'在炉火边整装',log:[],focus:-1,restUntil:1.5}
  const add=(kind:Actor['kind'],x:number,z:number)=>{
    const pos=route(l,home,{x,z}).at(-1)
    if(pos) w.actors.push(actor(w.actors.length+1,kind,pos))
  }
  add('deer',forest.x,forest.z+1)
  add('wolf',forest.x+3,forest.z+1)
  add('deer',-12,-8)
  add('wolf',-5,-8)
  add('deer',-5,8)
  add('goblin',-4,1)
  add('goblin',camp.x,camp.z+1)
  add('archer',camp.x+2,camp.z)
  add('wolf',camp.x-4,camp.z+1)
  add('archer',ruin.x-2,ruin.z)
  add('goblin',ruin.x,ruin.z+1)
  add('deer',9,-6)
  add('wolf',6,-5)
  return w
}

const unit=(w:World,id:number)=>id===0?w.hero:w.actors[id-1]
function note(w:World,text:string){
  w.log.unshift({time:w.time,text})
  if(w.log.length>20) w.log.pop()
}
function act(w:World,a:Actor,k:Actor['action']){
  if(a.action!==k){a.action=k;a.since=w.time}
}
function clearGoal(w:World){
  w.site=-1
  w.goal=null
  w.focus=-1
  w.manual=false
  w.hero.route=[]
}
export function go(w:World,l:Land,p:Point,site=-1,target=-1){
  if(!w.hero.hp) return
  const h=w.hero
  const path=route(l,h,site>=0?l.sites[site]:p)
  if(!path.length) return
  clearGoal(w)
  if(h.action!=='drink') act(w,h,'idle')
  h.target=-1
  w.restUntil=0
  w.site=site
  w.manual=true
  w.focus=target
  h.route=path
  w.goal=point(path.at(-1)!)
  w.intent=target>0?'锁定'+stats[unit(w,target).kind].name:site>=0?'前往'+l.sites[site].name:'前往标记处'
}
export function recall(w:World,l:Land){
  go(w,l,l.sites[0],0)
}
export function setAuto(w:World,value:boolean){
  w.auto=value
  // 关闭自主只取消自选行程。已经下达的指令到点后转为驻留。
  if(!value && w.manual)return
  if(w.hero.hp && !w.restUntil){
    clearGoal(w)
    if(w.hero.action!=='drink') act(w,w.hero,'idle')
    w.intent=value?'观察四周':'留在原地'
  }
}
export function cost(w:World):Stock|null {
  return w.level===1?{wood:3,ore:2,herb:0,gold:0}:w.level===2?{wood:6,ore:4,herb:0,gold:8}:null
}
const keys=['wood','ore','herb','gold'] as const
export function upgrade(w:World){
  const c=cost(w)
  if(!c || keys.some(k=>w.stock[k]<c[k])) return false
  for(const k of keys) w.stock[k]-=c[k]
  w.level++
  note(w,'营火更旺了，背包扩至 '+capacity(w)+' 格')
  return true
}
export function equip(w:World,weapon:Weapon){
  if(weapon==='bow'&&!w.bow) return false
  if(w.weapon!==weapon){
    if(['shoot','attack'].includes(w.hero.action)) act(w,w.hero,'idle')
    w.weapon=weapon
  }
  return true
}
export function drink(w:World){
  const h=w.hero
  if(!h.hp || h.hp===h.maxHp || h.action==='drink' || !w.bag.herb&&!w.stock.herb) return false
  const source=w.bag.herb?w.bag:w.stock
  source.herb--
  act(w,h,'drink')
  h.hp=Math.min(h.maxHp,h.hp+32)
  w.intent='用草药包扎'
  return true
}
export const capacity=(w:World)=>2+w.level*2
export const load=(w:World)=>w.bag.wood+w.bag.ore+w.bag.herb
function gain(w:World,xp:number){
  if(w.rank>=6) return
  w.xp+=xp
  if(w.xp>=w.rank*10){
    w.xp-=w.rank*10
    w.rank++
    if(w.rank===6) w.xp=0
    w.hero.maxHp+=4
    if(w.hero.hp>0) w.hero.hp+=4
    note(w,'升至 '+w.rank+' 级，体力与攻击提高')
  }
}

function advance(w:World,a:Actor,speed:number,run:boolean){
  const p=a.route[0]
  if(!p){act(w,a,'idle');return}
  const d=dist(a,p)
  if(d>.001) a.facing=Math.atan2(p.x-a.x,p.z-a.z)
  act(w,a,run?'run':'walk')
  if(d<=speed*DT){
    a.x=p.x
    a.z=p.z
    a.route.shift()
  }else{
    a.x+=(p.x-a.x)*speed*DT/d
    a.z+=(p.z-a.z)*speed*DT/d
  }
}
function pursue(w:World,l:Land,a:Actor,p:Point,speed:number){
  if(!a.route.length || w.time>=a.nextAt){
    a.route=clearLine(l,a,p)?[point(p)]:route(l,a,p)
    a.nextAt=w.time+.33
  }
  advance(w,a,speed,true)
}
function offset(a:Point,b:Point,d:number):Point {
  const f=d/(dist(a,b)||1)
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f}
}
function hostile(a:Actor,b:Actor){
  if(a===b || !b.hp) return false
  if(a.kind==='wolf') return b.kind!=='wolf'
  if(a.kind==='deer') return b.kind==='wolf'
  if(b.kind==='deer') return false
  return !a.id || !b.id || b.kind==='wolf'
}

function harm(w:World,a:Actor,b:Actor){
  let power=stats[a.kind].power
  if(!a.id) power+=w.rank-1
  if(!b.id && w.weapon==='sword') power-=3
  b.hp=Math.max(0,b.hp-power)
  b.hitAt=w.time
  if(b.hp) return
  act(w,b,'down')
  b.route=[]
  b.target=-1
  b.respawnAt=w.time+(b.id?23+chance(w)*22:2)
  if(!b.id){
    w.falls++
    clearGoal(w)
    for(const key of keys) w.bag[key]=Math.floor(w.bag[key]/2)
    note(w,'负伤倒下，遗失半包行囊')
    w.intent='负伤 · 等待救援'
  }else if(!a.id){
    w.kills++
    const n=1+Math.floor(chance(w)*3)
    w.bag.gold+=n
    note(w,'击败'+stats[b.kind].name+' · 金币 +'+n)
    gain(w,4)
  }else{
    note(w,stats[a.kind].name+'猎杀了'+stats[b.kind].name)
    if(a.kind==='wolf') a.hp=Math.min(a.maxHp,a.hp+10)
  }
}

function strike(w:World,l:Land,a:Actor){
  const t=w.time-a.since,b=unit(w,a.target)
  const shot=a.action==='shoot'
  const impact=shot?.63:.36
  // 锁定在起手时，发箭后只向瞄点飞行。近战也允许对手在命中前跑出范围。
  if(t>=impact && t-DT<impact){
    if(shot){
      const from=offset(a,a.aim,Math.min(.66,dist(a,a.aim)))
      if(clearLine(l,a,from)) w.arrows.push({...from,from,to:point(a.aim),owner:a.id})
    }else if(b?.hp && dist(a,b)<1.74 && dist(a.aim,b)<1.6 && clearLine(l,a,b)) harm(w,a,b)
  }
  if(t>=(shot?.96:.72)) act(w,a,'idle')
}
function flight(w:World,l:Land,all:Actor[]){
  for(let i=w.arrows.length-1;i>=0;i--){
    const p=w.arrows[i],source=unit(w,p.owner)
    const d=dist(p,p.to),n=d<=10*DT?p.to:offset(p,p.to,10*DT)
    const blocked=!clearLine(l,p,n)
    const hit=!blocked && all.find(b=>hostile(source,b) && touches(p,n,b,.44))
    if(hit) harm(w,source,hit)
    if(blocked||hit||d<=10*DT) w.arrows.splice(i,1)
    else Object.assign(p,n)
  }
}
function fight(w:World,l:Land,a:Actor,b:Actor){
  const ranged=a.kind==='archer'||(!a.id&&w.weapon==='bow')
  const d=dist(a,b),shot=ranged && d>1.45
  if(a.target!==b.id) a.route=[]
  a.target=b.id
  // 只在弓装未出手时避开已锁定的箭线，不打断正在释放的攻击。
  if(!a.id && shot && b.action==='shoot' && b.target===0 && w.time-b.since<.56 &&
      touches(b,b.aim,a,.76) && (w.auto||w.goal)){
    const dx=b.aim.x-b.x,dz=b.aim.z-b.z,span=Math.hypot(dx,dz)
    if(span>1) for(const sign of [1,-1]){
      const side={x:a.x-sign*dz/span*.9,z:a.z+sign*dx/span*.9}
      if(!clearLine(l,a,side) || w.actors.some(o=>o.hp&&dist(o,side)<.86)) continue
      a.route=[side]
      a.nextAt=0
      advance(w,a,3.5,true)
      w.intent='侧步避开飞箭'
      return
    }
  }
  // 弓手只在搭箭期间退步。接敌者可以趁其后摇逼近，贴身后改用短刃。
  if(a.kind==='archer' && d>1.35 && d<3 && w.time<a.coolAt){
    const back=offset(a,b,-.6)
    if(clearLine(l,a,back)){
      a.route=[back]
      advance(w,a,2.1,true)
      return
    }
  }
  if(!a.id) w.intent=(shot?'瞄准':d>1.4?'追击':'迎战')+stats[b.kind].name
  if(d>(shot?5.7:1.35) || !clearLine(l,a,b)){
    pursue(w,l,a,b,a.id?stats[a.kind].speed:3.5)
    return
  }
  a.route=[]
  a.facing=Math.atan2(b.x-a.x,b.z-a.z)
  if(w.time>=a.coolAt){
    a.aim=point(b)
    act(w,a,shot?'shoot':'attack')
    a.coolAt=w.time+(a.id?(shot?1.65:1.16):(shot?1.06:.8))
  }else act(w,a,'idle')
}
function wild(w:World,l:Land,all:Actor[],a:Actor){
  const cfg=stats[a.kind],deer=a.kind==='deer'
  const hurt=a.kind==='goblin' && a.hp<=10
  const fromSpawn=dist(a,a.spawn)
  // 脱战后整段回防，防止在追击边界每帧转向。
  const last=a.route.at(-1)
  const leash=fromSpawn>8.5 || (fromSpawn>.2 && a.target<0 && last && dist(last,a.spawn)<.01)
  const sight=cfg.sight+(a.kind==='wolf' && w.time%150>95?1.5:0)
  let prey:Actor|undefined,nearest=sight
  if(!leash&&!hurt) for(const b of all){
    if(!hostile(a,b)||!b.id&&dist(b,b.spawn)<3) continue
    const d=dist(a,b)
    if(d<nearest && clearLine(l,a,b)){prey=b;nearest=d}
  }
  if(prey&&!deer){
    fight(w,l,a,prey)
    return
  }
  if(a.target>=0){a.target=-1;a.route=[]}
  if(prey){
    if(!a.route.length||a.nextAt<=w.time){
      a.route=route(l,a,offset(a,prey,-4))
      a.nextAt=w.time+.56
    }
    advance(w,a,cfg.speed,true)
    return
  }
  if(leash||hurt){
    if(fromSpawn>.2) pursue(w,l,a,a.spawn,cfg.speed)
    else{
      act(w,a,'idle')
      // 留出撤离或收完一轮资源的窗口，避免退到原地立即回满再冲锋。
      if(w.time-a.hitAt>6) a.hp=a.maxHp
    }
    return
  }
  if(!a.route.length && w.time>=a.nextAt){
    const theta=chance(w)*Math.PI*2,r=1+chance(w)*4
    const p={x:a.spawn.x+Math.sin(theta)*r,z:a.spawn.z+Math.cos(theta)*r}
    if(walkable(l,p.x,p.z)) a.route=route(l,a,p)
    a.nextAt=w.time+2+chance(w)*4
  }
  advance(w,a,1.28,false)
}


function choose(w:World,l:Land){
  const h=w.hero,need=cost(w)
  let best=-Infinity,next=0
  for(const p of l.sites){
    const s=w.sites[p.id]
    if(p.kind==='home'||s.readyAt>w.time) continue
    const d=dist(h,p)
    let value=chance(w)*11-d*.64+(!s.seen?6:0)
    if(p.kind==='ruin'||p.kind==='camp'){
      value+=w.trips===0?-32:w.stance==='safe'?-2:6
      if(!w.bow && w.trips>0 && p.kind==='ruin') value+=37
    }else if(need && w.stock[p.kind]+w.bag[p.kind]<need[p.kind]) value+=6
    if(p.kind==='herb'&&w.stock.herb+w.bag.herb===0) value+=2
    if(s.readyAt===0) value+=5
    if(value>best){best=value;next=p.id}
  }
  w.site=next
  w.goal=point(l.sites[next])
  h.route=route(l,h,w.goal)
}
function collect(w:World,l:Land){
  const h=w.hero,p=l.sites[w.site],s=w.sites[w.site],k=p.kind
  if(k==='home') return
  if(k==='camp'||k==='ruin'){
    const n=k==='ruin'?9:6
    w.bag.gold+=n
    if(!w.bow && k==='ruin'){
      w.bow=true
      note(w,'遗庭宝箱 · 获得星枝弓')
    }else note(w,p.name+' · 金币 +'+n)
    s.readyAt=w.time+(k==='ruin'?112:66)
    if(k==='camp') for(const a of w.actors){
      if(!a.hp && dist(a.spawn,p)<3) a.respawnAt=Math.max(a.respawnAt,s.readyAt)
    }
  }else{
    const n=Math.min(capacity(w)-load(w),chance(w)<.24?3:2)
    w.bag[k]+=n
    s.readyAt=w.time+48+chance(w)*25
    note(w,p.name+' · '+{wood:'木材',herb:'草药',ore:'矿石'}[k]+' +'+n)
  }
  gain(w,2)
  clearGoal(w)
  act(w,h,'idle')
}
function deposit(w:World){
  const h=w.hero
  if(load(w)+w.bag.gold>0){
    w.trips++
    note(w,'平安归来 · 入库 '+load(w)+' 份物资、'+w.bag.gold+' 金币')
    for(const k of keys) w.stock[k]+=w.bag[k]
    w.bag=empty()
  }
  clearGoal(w)
  w.restUntil=w.time+2.4
  w.intent='在篝火旁休息'
  act(w,h,'rest')
}
function adventure(w:World,l:Land){
  const h=w.hero
  for(const p of l.sites) if(!w.sites[p.id].seen && dist(h,p)<4.8) w.sites[p.id].seen=true
  if(w.restUntil){
    act(w,h,'rest')
    h.hp=Math.min(h.maxHp,h.hp+(11+w.level*5)*DT)
    if(w.restUntil<=w.time && h.hp>=h.maxHp){
      w.restUntil=0
      act(w,h,'idle')
    }
    return
  }
  const threats=w.actors.filter(b=>hostile(h,b) && dist(h,b)<5.8 && clearLine(l,h,b))
  const low=h.hp<h.maxHp*({safe:.5,balanced:.32,bold:.18}[w.stance]+Math.min(.26,Math.max(0,threats.length-1)*.12))
  if(w.site!==0 && (low||!w.manual&&w.auto&&load(w)>=capacity(w))){
    if(low && w.bag.herb && drink(w)) return
    recall(w,l)
    w.manual=false
    w.intent=low?'伤势过重，撤回家园':'背包已满，回家入库'
    if(low) note(w,'体力不足，先撤回营火')
  }
  // 自由点移动与撤回始终优先。指向地标时允许短暂接战，原地标仍在。
  if(w.site!==0 && !(w.manual && w.site<0 && w.focus<0)){
    const target=unit(w,w.focus)
    if(w.focus>0 && !target.hp) clearGoal(w)
    let enemy:Actor|undefined
    let nearest=w.stance==='bold'?5:w.stance==='safe'?2.7:3.65
    for(const b of threats){
      const d=dist(h,b)-(b.target===0?2.4:0)-(b.id===h.target?.8:0)
      if(d<nearest){enemy=b;nearest=d}
    }
    if(target?.hp && w.focus>0 && (!enemy || dist(h,target)<2)) enemy=target
    if(enemy && (w.goal||w.auto||dist(h,enemy)<1.45||w.weapon==='bow')){
      fight(w,l,h,enemy)
      return
    }
  }
  if(h.target>=0){h.route=[];h.target=-1}
  if(h.action==='gather'){
    if(w.time-h.since>=1.7) collect(w,l)
    return
  }
  if(!w.goal){
    if(!w.auto){
      act(w,h,'idle')
      w.intent='留在原地'
      return
    }
    choose(w,l)
  }
  const p=l.sites[w.site],goal=w.goal!
  if(dist(h,goal)>.08){
    if(!h.route.length) h.route=route(l,h,goal)
    if(w.site!==0) w.intent=!p?'前往标记处':(w.sites[w.site].seen?'前往':'探寻')+p.name
    advance(w,h,w.site===0?3.8:stats.hero.speed,w.site===0)
    return
  }
  if(w.site===0) deposit(w)
  else if(p && w.sites[p.id].readyAt<=w.time &&
      (p.kind==='camp'||p.kind==='ruin'||load(w)<capacity(w))){
    w.intent={ore:'开采矿石',wood:'收集木材',herb:'采摘草药',camp:'清点战利品',ruin:'开启宝箱',home:''}[p.kind]
    act(w,h,'gather')
  }else{
    clearGoal(w)
    act(w,h,'idle')
    w.intent='已抵达'
  }
}

export function step(w:World,l:Land){
  w.time+=DT
  const all=[w.hero,...w.actors]
  // 仅推进既有箭矢，保留离弦原点一帧，飞行不依赖射手存活。
  flight(w,l,all)
  for(const a of all){
    if(!a.hp){
      if(a.id && dist(a.spawn,l.sites[1])<3) a.respawnAt=Math.max(a.respawnAt,w.sites[1].readyAt)
      if(w.time>=a.respawnAt){
        Object.assign(a,actor(a.id,a.kind,a.spawn),{maxHp:a.maxHp,hp:a.id?a.maxHp:15,since:w.time})
        if(!a.id) deposit(w)
      }
    }else if(a.action==='attack'||a.action==='shoot') strike(w,l,a)
    else if(a.action==='drink'){
      if(w.time-a.since>=.8) act(w,a,'idle')
    }else if(a.id) wild(w,l,all,a)
    else adventure(w,l)
  }
}
