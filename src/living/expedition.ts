import type {World} from './adventure'
import { dist, route, type Land, type Point } from './map'
import { buildFacility, merchantGoal, stepSociety } from './society'
import { adopt,ask,building,dangerAt,decide,finish,frontier,goalTitle,lampCost,missing,mood,remember,
  resources,stages,updateNeeds,type Goal } from './mind'

const atHome=(w:World)=>dist(w.hero,w.hero.spawn)<.1
export function prepare(w:World){
  const m=w.mind
  if(!atHome(w))return
  const pack=w.bag
  const wary=dangerAt(w,-1)>0||w.stance==='safe'||m.traits.courage<38
  if(w.bow)w.weapon=wary&&w.society.ward===0?'sword':'bow'
  if(wary&&w.stock.herb&&pack.herb===0&&pack.ore+pack.wood<1+w.level*2){
    pack.herb++;w.stock.herb--
    m.thought='上路前多带一包药，才有余地照应自己。'
  }
}

// 真实支出和结算只发生在家园。在外筹备中的材料仍在背包里。
export function homecoming(w:World,upgrade:()=>boolean){
  const m=w.mind
  if(m.goal==='vigil'&&m.progress&&missing(w,lampCost,false).length===0){
    for(const k of resources)w.stock[k]-=lampCost[k]
    m.stars++;m.lightUntil=w.time+120
    finish(w,true,'点亮第 '+m.stars+' 盏星灯，夜路上的狼暂时收敛了')
  }else if(m.goal==='home'&&!(w.village.project&&m.advice?.id==='home')){
    if(!building(w)){
      finish(w,true,'家园已经安顿妥当，往后多照看邻里')
    }else{
      const title=goalTitle(w)
      if(upgrade()||buildFacility(w)){
        finish(w,true,'亲手'+title)
        ask(w,'家里又多了一样东西。接下来往哪里使劲？')
      }
    }
  }else if(m.goal==='relic'&&w.bow)finish(w,true,'把星枝弓带回家，往后能远远地迎敌了')
  else if(m.goal==='survey'&&m.progress)finish(w,true,'把 '+m.progress+' 处新地标画进谷地图')
  else if(m.goal==='watch'&&m.visited.length>=2)finish(w,true,'巡视了南北两桥，平安回到小筑')
  m.returning=false
  if(!m.reconsider)m.plan=stages(w,m.goal)
}
function waypoint(w:World,l:Land,p:Point,site=-1){
  const path=route(l,w.hero,p)
  if(!path.length)return false
  w.site=site
  w.hero.route=path
  w.goal={...path.at(-1)!}
  return true
}
export function returnHome(w:World,l:Land){
  w.hero.target=-1
  waypoint(w,l,l.sites[0],0)
  w.intent='带着收获回家'
}
function supply(w:World,l:Land,g:Goal){
  const m=w.mind
  const cost=g==='home'?building(w)?.cost:lampCost
  if(!cost)return
  const need=missing(w,cost)
  if(!need.length){
    if(g==='home'||m.progress)return 0
    if(w.sites[2].readyAt<=w.time)return 2
  }
  const order=stages(w,g)
  const priorities=need.map((k,i)=>({k,index:m.plan.indexOf(order[i])})).sort((a,b)=>a.index-b.index)
  let best=Infinity,target:number|undefined
  for(const p of l.sites){
    const state=w.sites[p.id]
    if(!p.id||!state.seen||state.readyAt>w.time)continue
    const rank=priorities.findIndex(s=>s.k===(p.kind==='camp'||p.kind==='ruin'?'gold':p.kind))
    if(rank<0)continue
    const cost=dist(w.hero,p)+dangerAt(w,p.id)*(1.6-m.traits.courage/100)+rank*12
    if(cost<best){best=cost;target=p.id}
  }
  return target
}
export function choose(w:World,l:Land){
  const m=w.mind
  if(m.reconsider)decide(w,l)
  const g=m.goal
  if(m.returning||g==='survey'&&m.progress>=3||g==='relic'&&w.bow){
    returnHome(w,l);return
  }
  if((g==='rescue'||g==='trade')&&merchantGoal(w,l)===g){
    if(waypoint(w,l,w.society.merchant))return
  }
  const target=g==='home'||g==='vigil'?supply(w,l,g):g==='relic'&&w.sites[2].readyAt<=w.time?2:undefined
  if(target!==undefined&&waypoint(w,l,l.sites[target],target))return
  const next=frontier(w,l)
  if(g!=='watch'&&next&&waypoint(w,l,next))return
  if(g==='survey'&&!next){
    m.progress?m.returning=true:finish(w,true,'走遍谷中道路，绘好了最后一段')
    returnHome(w,l);return
  }
  // 缺口地点未恢复时沿两桥巡防，途中可以迎战或接应过客。
  const bridge=l.bridges.map((p,i)=>({p,i})).filter(a=>!m.visited.includes(a.i))
    .sort((a,b)=>dist(w.hero,a.p)-dist(w.hero,b.p))[0]
  if(bridge&&waypoint(w,l,bridge.p))return
  if(g!=='watch')m.visited=[]
  returnHome(w,l)
}
export function wayfarer(w:World,l:Land){
  const m=w.mind
  for(const [i,p] of l.bridges.entries())if(dist(p,w.hero)<.25&&!m.visited.includes(i))m.visited.push(i)
  if(m.goal==='rescue'||m.goal==='trade')w.intent=m.goal==='rescue'?'护住货箱':'与绮罗碰面'
}
export function socialStep(w:World,l:Land){
  const s=w.society,m=w.mind
  const {rescues,gifts,trades,met}=s
  stepSociety(w,l)
  if(!met&&s.met){
    remember(w,'friend','路上认识了行商绮罗，她常来小筑摆摊',8)
    ask(w,'绮罗常常独自走商。我想在她遇险时搭把手。')
  }
  if(gifts<s.gifts){remember(w,'gift','绮罗为上次解围送来矿石',9);mood(w,'感激')}
  if(rescues<s.rescues||trades<s.trades){
    const saved=rescues<s.rescues
    const text=saved?'帮绮罗守住了货箱':'和绮罗做成一笔交易'
    if(m.goal===(saved?'rescue':'trade'))finish(w,true,text)
    else remember(w,'friend',text,saved?9:6)
    if(saved&&s.rescues%3===1){m.traits.kindness=Math.min(95,m.traits.kindness+1);mood(w,'开心')}
  }
  if(!w.hero.hp||m.reconsider)return
  if((m.goal==='rescue'||m.goal==='trade')&&merchantGoal(w,l)!==m.goal){
    finish(w,false,m.goal==='trade'?'没赶上这次集市':'求救声停了，得重新打算')
    return
  }
  if(s.phase!=='ambush'||m.goal==='rescue'||m.returning||w.site===0||w.restUntil||w.hero.action==='gather')return
  if(merchantGoal(w,l)!=='rescue')return
  // 远处无感知的危险不会触发问询或改道。
  if(m.question===null)ask(w,'听见求救的哨声了。要为这趟商队折返吗？')
  const willingness=(m.advice?.id==='pledge'?m.trust*.75:0)+m.traits.kindness+s.bond+(s.gifts?18:0)+m.traits.courage*.25
  if(w.hero.hp>w.hero.maxHp*.5&&willingness>57&&w.time+dist(w.hero,s.merchant)/3<s.deadline){
    adopt(w,'rescue')
    remember(w,'friend','听到哨声，决定转去接应商人',6)
    updateNeeds(w)
  }
}
