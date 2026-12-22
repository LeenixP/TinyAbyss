import type {World} from './adventure'
import type {Land} from './map'
import {merchantGoal} from './society'
import {keepExchange,lingeringDoubt} from './chronicle'
import {projectSteps,villageReason,villageTitle} from './village-plan'
import {adopt,availableGoals,building,dangerAt,goals,goalTitle,mood,record,remember,reflection,signal,
  type Advice,type Goal,type Mind} from './mind'

export function readOracle(w:World){
  if(w.mind.unread){
    w.mind.unread=0
    record(w,{task:'input',actor:'guardian',goal:'read',plan:[],options:[],message:'',thought:''})
  }
}
export function toggleNotifications(w:World){
  w.mind.notifications=!w.mind.notifications
  record(w,{task:'input',actor:'guardian',goal:'notify',plan:[],options:[],message:'',thought:''})
}
export function setFrequency(w:World,value:Mind['frequency']){
  const m=w.mind
  m.frequency=value
  if(value==='silent')m.quietUntil=w.time+150
  if(value==='silent'||value==='auto'){
    m.question=null;m.unread=0;m.serial++;m.options=[]
  }
  record(w,{task:'input',actor:'frequency',goal:value,plan:[],options:[],message:'',thought:''})
}
export function choices(w:World,l:Land){
  const m=w.mind,g=availableGoals(w,l),q=m.question
  const options=new Map<Advice,string>()
  const put=(id:Advice,label:string)=>options.set(id,label)
  const hurt=w.hero.hp<w.hero.maxHp*.5
  if(g.includes('rescue'))put('help',w.society.gifts?'记得她的谢礼吗？去接应她吧':'路上有人求救，尽力帮一把')
  if(hurt||dangerAt(w,-1)>0)put('safe',hurt?'先把伤养好，再作打算':'带上草药，别忘了上回的伤')
  if(w.society.met&&!g.includes('rescue')&&(!q||q.text.includes('绮罗')))put('pledge','听到她的哨声，就尽量接应')
  if(g.includes('trade'))put('trade','听听绮罗带来了什么')
  if(g.includes('relic'))put('relic','找机会调查遗庭的宝箱')
  if(g.includes('vigil'))put('vigil','为走夜路的人点一盏灯')
  const project=villageTitle(w)
  if(project)put('home','不妨先'+project)
  else if(g.includes('home'))put('home','不妨先扩建'+building(w)!.name)
  put('bold',hurt?'还愿意继续冒险吗？':g.includes('survey')?project?'工地可以等等，先探探路':'沿着陌生的路再走远些':'去桥边看看，留神狼群')
  if(!options.has('safe'))put('safe','凡事留条退路，优先保全自己')
  if(g.includes('survey'))put('survey','多留意地图上的空白')
  put('watch','两座桥最近还太平吗？去看看吧')
  put('trust','这次由你自己拿主意')
  if(!q){
    put('wish','你为什么想'+(project||goalTitle(w))+'？')
    if(m.memories.length)put('news','最近有什么牵挂？')
  }
  return options
}
export function oracle(w:World,l:Land){
  const m=w.mind,all=choices(w,l)
  const keys=Array.from(all.keys())
  const urgent=all.has('help')?'help':all.has('pledge')&&m.question?.text.includes('绮罗')?'pledge':null
  const priority:Advice[]=[urgent??keys[0],urgent?'safe':keys[1],w.hero.hp<w.hero.maxHp*.5?'bold':
    urgent?'home':m.question?'safe':m.history.length%2&&all.has('news')?'news':'wish','trust',...keys]
  if(!m.question&&!m.history.length&&w.time<4)priority.unshift('wish','home','bold','safe')
  if(w.village.project&&!urgent){
    // 碰上受伤、取舍或承诺时，保留真实的拒绝与自主决定空间。
    const injured=w.hero.hp<w.hero.maxHp*.5
    priority.unshift(injured?'safe':'home',injured?'home':all.has('pledge')?'pledge':'safe','bold','trust')
  }
  const custom=m.options.filter(k=>all.has(k as Advice)) as Advice[]
  const shown=custom.length>=3?custom:[...new Set(priority)].filter(id=>all.has(id)).slice(0,4)
  const token=w.village.project?m.serial+'-'+w.village.project+Math.round(w.village.started*30):String(m.serial)
  return shown.map(id=>({id:token+'-'+id,label:all.get(id)!}))
}
export const adviceOf=(id:string)=>id.split('-').at(-1) as Advice
export function answer(w:World,l:Land,id:string){
  const m=w.mind,choice=oracle(w,l).find(o=>o.id===id)
  if(!choice)return '情形变了，听听他现在的打算吧。'
  const key=adviceOf(id),project=villageTitle(w),v=w.village
  const question=m.question?.text??'守护者轻声询问'
  const t=m.traits,h=w.hero
  m.voice='';m.options=[];m.question=null;m.unread=0;m.serial++
  function reply(){
    if(key==='news')return m.memories[0]?.text??reflection(w)
    if(key==='wish')return project?villageReason(w):m.thought
    if(key==='trust'){
      m.advice=null;w.stance='balanced'
      t.independence=Math.min(95,t.independence+1)
      mood(w,'安心')
      if(m.history[0]?.choice===choice?.label&&!m.history[0].reply.startsWith('我心里有数')){
        if(h.hp<h.maxHp*.5)return '我心里有数。先顾好伤，再赶路。'
        if(project)return '我心里有数。'+villageReason(w)
        return '我心里有数。'+reflection(w)
      }
      return '谢谢你愿意放手。我会自己判断。'
    }
    if(key==='pledge'){
      if(t.kindness+w.society.bond+m.trust<60)return '我不敢轻易许诺，先照顾好自己吧。'
      m.advice={id:key,until:w.time+115,accepted:true,goal:'rescue'}
      w.stance='balanced'
      remember(w,'promise','答应守护者，下次听见哨声就尽力接应绮罗',7)
      return '好。要是再听到哨声，我会先看看能不能赶过去。'
    }
    const aggressive=key==='bold'||key==='relic'||key==='help'||key==='vigil'
    const g:Goal=key==='help'?'rescue':key==='bold'?(availableGoals(w,l).includes('survey')?'survey':'watch'):
      key==='safe'?m.goal:key
    const shock=w.divine.events.some(e=>(e.kind==='rain'||e.kind==='bolt')&&e.hero&&w.time-e.time<50)
    const caution=dangerAt(w,-1)*3+(1-h.hp/h.maxHp)*80+lingeringDoubt(w,key)+(shock?38:0)
    const resolve=m.trust+t.courage*.45-t.independence*.4+(g==='rescue'?w.society.bond*.6:0)
    if(!h.hp||aggressive&&(h.hp<h.maxHp*.48||resolve<caution)){
      mood(w,'紧张')
      if(h.hp>=h.maxHp*.48&&shock&&aggressive&&resolve<caution)return '刚才的天火还在眼前，我得先缓一缓。'
      return h.hp<h.maxHp*.48?'我还带着伤，不能冒这个险。先缓一缓。':'我记得上次吃过的苦，这个险我不想再冒。'
    }
    if(g!==m.goal&&m.goal==='rescue'&&merchantGoal(w,l)==='rescue'&&t.kindness+w.society.bond>48)
      return '不能让人独自留在险地，等她安全了再说。'
    if(g!==m.goal&&m.trust+20<t.independence&&m.progress>0)
      return '眼前的事已做了一半，我想先把它做完。'
    if(key==='home'&&project){
      if(v.fear>m.trust&&t.courage<65)return '刚才那阵动静让我心里发毛。我想先躲一躲。'
      m.advice={id:key,until:w.time+115,accepted:true,goal:'home'}
      w.stance='balanced'
      remember(w,'promise','答应守护神，腾出手来就优先'+project,6)
      if(h.hp<h.maxHp*.5||m.returning)return '好，等我回去歇过气，就接着'+project+'。'
      if(v.carry.wood+v.carry.ore)return '先把这趟料送到，剩下的我也会尽快备齐。'
      const next=projectSteps(w)[0]
      if(next?.startsWith('补齐')){
        // 步骤形如「补齐 木材 2 矿石 1」，改成带量词的自然口语。
        const parts=next.slice(2).trim().split(/\s+/)
        const list=Array.from({length:Math.floor(parts.length/2)},(_,i)=>parts[i*2]+' '+parts[i*2+1]+' 份').join('、')
        return '还差些料，我得先去找'+list+'。'
      }
      return next==='运到工地'?'有了料就好办。等我把东西送过去。':'我也惦记着工地。趁天色还好，能多做一点是一点。'
    }
    w.stance=key==='safe'?'safe':aggressive&&resolve>caution+24?'bold':'balanced'
    m.advice={id:key,until:w.time+115,accepted:true,goal:g}
    if(key==='safe'){
      if(h.hp<h.maxHp*.7)m.returning=true
      mood(w,'安心')
    }else if(g!==m.goal||m.reconsider)adopt(w,g)
    remember(w,'promise',key==='safe'?'答应守护者留好退路':'答应守护者，试着'+goals[g],5)
    if(key==='safe')return project?'我会先看看四周。工地再忙也得留条退路。':'我会留好退路。受了伤就早点回来。'
    if(key==='bold'&&project)return '好，先出去看看。手头的活儿等回来再接着做。'
    if(w.site===0||h.action==='drink'||h.action==='gather'||m.returning)return '先忙完手上这件事，下一步再'+goals[g]+'。'
    if(aggressive&&w.stance!=='bold')return '可以去，但我得先查探一下。不会贸然冲过去。'
    return (m.trust>65?'上次多亏你的提醒。':'好，')+'我会优先考虑'+goalTitle(w)+'。'
  }
  const result=reply().slice(0,86)
  m.history.unshift({time:w.time,question,choice:choice.label,reply:result})
  keepExchange(w,key,m.history[0])
  m.history.length=Math.min(24,m.history.length)
  signal(w,'dialogue')
  record(w,{task:'input',actor:'guardian',goal:id,plan:[],options:[],message:'',thought:''})
  return result
}
