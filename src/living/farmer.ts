import {DT,type World} from './adventure'
import {clearLine,dist,route,earthAt,LEGACY_SITE_COUNT,type Land,type Point} from './map'
import {consumeBounty,knownBounty} from './divine'
import {remember} from './mind'
import {recall,recordDay,use} from './village-effects'
import {plot,shortage,usable,stockCapacity} from './village-plan'
import {door,type Motion} from './village-types'

const hut={x:-13.15,z:4.6}
const shelter=(w:World)=>{const h=usable(w,'house');return h&&w.village.npc.bond>=20?door(h):hut}
function motion(w:World,action:Motion,intent:string,duration=0){
  const n=w.village.npc
  if(n.action!==action){n.action=action;n.since=w.time}
  n.intent=intent;n.until=w.time+duration
}
function travel(w:World,l:Land,p:Point,intent:string,action:Motion='walk'){
  const n=w.village.npc
  if(dist(n,p)<.03)return false
  n.route=route(l,n,p)
  if(!n.route.length){motion(w,'idle','另找去路',2);return true}
  motion(w,action,intent)
  return true
}
function shareObservation(w:World,l:Land){
  const n=w.village.npc,h=w.hero
  if(!h.hp||n.bond<=0||dist(n,h)>2.1||!clearLine(l,n,h))return
  const seen=n.memory.find(e=>/守护神|天上有火|雷劈/.test(e.text))
  if(!seen)return
  const text='听禾音说起：'+seen.text
  if(w.mind.memories.some(e=>e.text===text))return
  remember(w,'friend',text,5)
}
function rememberMeeting(w:World,l:Land){
  const n=w.village.npc
  if(!w.hero.hp||w.restUntil&&!w.trips||dist(n,w.hero)>1.9||!clearLine(l,n,w.hero))return
  if(!n.bond){
    n.bond=n.trait==='热心'?16:9
    recall(w,'在谷里遇见洛安。他也想在这儿安家。')
    remember(w,'friend','认识了禾音，她带着一袋留种的麦子',5)
    recordDay(w,'禾音与洛安初次相识')
  }
  if(n.tradeAt>w.time||n.food<=1||w.stock.gold<3||dist(n,hut)>2.2||dist(w.hero,hut)>2.2||w.village.food>3)return
  // 各留一餐，交割发生在双方同时回到驿站时。
  w.stock.gold-=2;n.food--;n.coins+=2;w.village.food++
  n.tradeAt=w.time+45;n.exchanges++;n.bond=Math.min(100,n.bond+6)
  recall(w,'把多的一份口粮卖给洛安，留两枚钱买种子。')
  if(n.exchanges===1){
    remember(w,'friend','拿两枚金币向禾音换了一份口粮',6)
    recordDay(w,'禾音把第一份余粮卖给了洛安')
  }
}
function conclude(w:World,l:Land){
  const v=w.village,n=v.npc,f=usable(w,'field')
  if(n.action==='chop'||n.action==='gather'){
    const s=w.sites[n.site],p=l.sites[n.site]
    if(s&&dist(n,p)<.05&&s.readyAt<=w.time){
      if(p.kind==='wood')n.wood+=1+consumeBounty(w,p.id)
      else {n.herb=Math.min(4,n.herb+1);n.food=Math.min(8,n.food+1)}
      s.readyAt=w.time+44
    }
    n.site=-1
  }else if(n.action==='sow'&&f&&dist(n,door(f))<.1&&!v.crop){
    v.crop=.01
    use(w,f)
  }else if(n.action==='harvest'&&f&&dist(n,door(f))<.1&&v.crop>=1){
    v.crop=0
    n.food=Math.min(8,n.food+f.level+1);n.harvests++
    use(w,f)
    if(n.harvests===1){
      recall(w,'第一茬麦子收进袋了。得留一把给明年。')
      recordDay(w,'禾音收下第一茬麦子')
    }
  }else if(n.action==='craft'){
    const store=usable(w,'store')
    if(store&&dist(n,door(store))<.1&&n.coins>=1&&n.food>=3&&n.bread<2){
      const make=Math.min(2-n.bread,n.coins,n.food-2)
      n.food-=make;n.coins-=make;n.bread+=make
      use(w,store)
      recall(w,'磨了麦子，换些盐。烤干的饼能带上商路。')
      recordDay(w,'禾音第一次把余粮做成了商旅干粮')
    }
  }else if(n.action==='drop'){
    const p=plot(w,v.project)
    if(p&&dist(n,door(p))<.1&&n.wood&&shortage(w,p).wood>0){
      p.wood++;n.wood--;n.helps++;n.bond=Math.min(100,n.bond+4)
      recall(w,'顺路给工地捎去一捆木料。')
      recordDay(w,'禾音第一次向工地送来木料')
    }else if(dist(n,hut)<.1){
      if(n.bond>=15&&n.herb&&w.stock.herb<stockCapacity(w)){n.herb--;w.stock.herb++;n.helps++}
      if(n.wood&&!w.village.project&&w.stock.wood<stockCapacity(w)){n.wood--;w.stock.wood++;n.helps++}
    }
  }else if(n.action==='pray'){
    const shrine=usable(w,'shrine')
    if(shrine&&dist(n,door(shrine))<.1){
      use(w,shrine)
      if(n.food>3)n.food--
      v.faith=Math.min(100,v.faith+2)
      v.fear=Math.max(0,v.fear-4)
      n.bond=Math.min(100,n.bond+1)
      recall(w,'在星愿龛前供上新麦，愿守护神继续照看松灯谷。')
      recordDay(w,'禾音在星愿龛前献上新麦，感谢守护神照看谷地')
    }
  }else if(n.action==='sleep'||n.action==='rest'){
    n.fatigue=Math.max(0,n.fatigue-(n.action==='sleep'?78:40))
    const h=usable(w,'house')
    if(h&&dist(n,door(h))<.1)use(w,h)
  }else if(n.action==='eat'&&n.food){n.food--;n.hunger=0}
  n.until=0
}
function choose(w:World,l:Land){
  const v=w.village,n=v.npc,p=plot(w,v.project),f=usable(w,'field'),h=usable(w,'house')
  if(n.hunger>60&&n.food){motion(w,'eat','吃一块麦饼',2);return}
  const home=h&&n.bond>=20?door(h):hut
  if(n.fatigue>68||n.fearUntil>w.time){
    const scared=n.fearUntil>w.time
    n.goal=scared?'先脱险':'找个安全地方歇脚'
    n.thought=scared?'先躲一躲，东西可以晚些再搬。':'腿都走酸了，得歇一会儿。'
    if(!travel(w,l,home,scared?'躲开危险':'往住处去',scared?'flee':'walk'))motion(w,scared||home===hut?'rest':'sleep','安心歇脚',6)
    return
  }
  if(f&&v.crop>=1&&n.food<8){
    n.goal='收好这一季的麦子'
    n.thought='麦穗沉甸甸的，今天就收。'
    if(!travel(w,l,door(f),'去田边')){
      n.facing=Math.PI
      motion(w,'harvest','弯腰收麦',4)
    }
    return
  }
  if(f&&!v.crop&&n.food<=5){
    n.goal='开垦一块口粮田'
    n.thought='给麦种松松土，等一场好雨。'
    if(!travel(w,l,door(f),'去田边')){
      n.facing=Math.PI
      motion(w,'sow','松土播种',4)
    }
    return
  }
  const need=p?shortage(w,p):{wood:0,ore:0}
  const help=!!p&&n.bond>=(n.trait==='热心'?12:20)&&n.food>0&&need.wood>0
  if(help&&n.wood){
    n.goal='给工地送木料';n.thought='自己的口粮够了，这捆木料送过去正好。'
    if(!travel(w,l,door(p!),'背木料去工地','carry')){n.facing=Math.PI;motion(w,'drop','卸下木料',1.25)}
    return
  }
  if(n.herb&&n.bond>=15&&w.stock.herb<stockCapacity(w)){
    if(!travel(w,l,hut,'送药草回家','carry'))motion(w,'drop','把药草放进公用药箱',1.2)
    return
  }
  const s=w.society,store=usable(w,'store')
  // 在谷仓晾制，给下一班商队送去干粮。路上不必停下来觅食，能先走过危险路段。
  const booth=usable(w,'market')
  const atFair=booth&&s.phase==='market'&&dist(s.merchant,door(booth))<.1
  const counter=atFair?door(booth):hut
  if(n.bread&&s.phase==='market'&&dist(n,s.merchant)<(atFair?12:5)&&s.safeUntil<=s.deadline){
    n.goal='给过路人送干粮';n.thought='带上麦饼，绮罗就能趁天亮多走一段。'
    if(!travel(w,l,counter,atFair?'赶去粮亭交货':'给绮罗送麦饼','carry')&&dist(n,s.merchant)<1){
      n.bread--;n.parcels++
      s.safeUntil=s.deadline+(atFair?18:9)
      if(atFair)recordDay(w,'禾音在粮亭交付干粮，绮罗装好货便能多走一段安全路')
      recall(w,'绮罗把麦饼收进了行囊，答应赶早上路。')
      recordDay(w,'绮罗带上禾音烤的麦饼，商路有了补给')
      motion(w,'talk','向绮罗打听路况',3)
    }
    return
  }
  if(f&&store&&n.harvests>=4&&n.bond>=30&&n.coins>=1&&n.food>=3&&n.bread<2){
    n.goal='把余粮做成干粮';n.thought='多的麦子磨成粉，赶集时给走远路的人。'
    if(!travel(w,l,door(store),'背麦子去储物棚','carry')){
      n.facing=Math.PI
      motion(w,'craft','磨麦粉，烤干粮',5)
    }
    return
  }
  if(n.wood&&!p){
    n.goal='把木料收进公用棚'
    n.thought='工地不用了，这捆木料先归到库里。'
    if(!travel(w,l,hut,'把木料背回小筑','carry'))motion(w,'drop','卸下木料',1.2)
    return
  }
  const shrine=usable(w,'shrine')
  if(shrine&&v.faith>=18&&v.faith>v.fear+4&&shrine.uses>0&&w.time-shrine.finished>=60&&w.time-shrine.usedAt>=85&&n.food>=2){
    n.goal='去星愿龛前供一把新麦'
    n.thought='守护神照看谷里这么久，我也该去龛前添点香火。'
    if(!travel(w,l,door(shrine),'去星愿龛')){
      n.facing=Math.PI
      motion(w,'pray','献上新麦，低声祝祷',4)
    }
    return
  }
  const wild=n.food<2||(!f&&n.food<=4)
  if(wild||help){
    const kind=wild?'herb':'wood'
    const score=(s:Land['sites'][number])=>dist(n,s)-(knownBounty(w,s.id,true)?12:0)
    // 禾音熟悉西岸的林缘与草甸，不读取洛安的探索记录。
    const site=l.sites.filter(s=>s.id<LEGACY_SITE_COUNT&&s.x<0&&s.kind===kind&&w.sites[s.id].readyAt<=w.time&&w.site!==s.id&&
      (wild||dist(s,hut)<10)).sort((a,b)=>score(a)-score(b))[0]
    if(site){
      n.goal=wild?'储备口粮和药草':'为邻里备木料'
      n.thought=wild?'沿溪找找野菜，路上顺便采些药。':'去林边看看有没有好木头。'
      n.site=site.id
      if(!travel(w,l,site,'去'+site.name)){
        n.facing=2.33
        motion(w,wild?'gather':'chop',wild?'采药草与野菜':'砍一捆木料',2.5)
      }
      return
    }
  }
  n.goal=n.food>1?'把余粮换成钱':'等草甸返青'
  n.thought=n.food>1?'我得给自己留一份，余下的可以卖。':'种子不能吃。等草甸返青，再去看看。'
  if(!travel(w,l,hut,'回小筑看摊',n.food>1?'carry':'walk')){
    if(n.coins>=6&&n.herb<3&&dist(n,s.merchant)<1&&w.society.phase==='market'&&w.society.stocked&&w.society.cargo==='herb'){
      w.society.stocked=false;n.coins-=6;n.herb+=3
      recall(w,'在绮罗的摊上买到三包药草。')
    }
    motion(w,dist(n,w.hero)<2?'talk':'idle',n.food>1?'摆摊卖余粮':'在小筑分拣种子',5)
  }
}
export function farmer(w:World,l:Land){
  const v=w.village,n=v.npc,f=usable(w,'field'),home=shelter(w)
  if(f&&v.crop>0)v.crop=Math.min(1,v.crop+DT/(f.level===2?66:88))
  n.hunger=Math.min(100,n.hunger+DT*.52)
  n.fatigue=Math.min(100,n.fatigue+DT*(n.route.length?.72:.35))
  rememberMeeting(w,l)
  shareObservation(w,l)
  if(w.time>=n.fearUntil&&dist(n,home)>2.5&&w.actors.some(a=>a.hp&&a.kind!=='deer'&&a.kind!=='guard'&&a.kind!=='neutral'&&
    dist(a,n)<(n.trait==='谨慎'?4:2.9)&&clearLine(l,n,a))){
    n.fearUntil=w.time+12
    recall(w,'林边有动静。下次还是结伴去吧。')
  }
  if(w.time<n.fearUntil&&dist(n,home)>.12&&n.action!=='flee'&&n.action!=='rest'){
    n.site=-1;n.goal='先脱险';n.thought='先躲一躲，东西可以晚些再搬。'
    travel(w,l,home,'躲开危险','flee')
  }
  const next=n.route[0]
  if(next){
    const d=dist(n,next),pace=(n.action==='flee'?3.45:n.action==='carry'&&earthAt(l,n.x,n.z)?.kind!=='path'?1.72:2.2)*DT
    n.facing=Math.atan2(next.x-n.x,next.z-n.z)
    if(d<=pace){n.x=next.x;n.z=next.z;n.route.shift()}
    else {n.x+=(next.x-n.x)*pace/d;n.z+=(next.z-n.z)*pace/d}
    return
  }
  if(n.until>w.time)return
  if(n.until)conclude(w,l)
  choose(w,l)
}
