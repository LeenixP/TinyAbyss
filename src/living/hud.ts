import { art } from '../ui/art'
import { archiveRows } from './chronicle'
import { feedback,powerLog,powerMenu,powerMeter,rune } from './powers-ui'
import { capacity, cost, load, type Stock, type Actor, type World } from './adventure'
import { goalTitle, lampCost, reflection } from './mind'
import { oracle } from './oracle'
import { facilities, merchantIntent, nextFacility, roadPrice } from './society'
import { plotName, type Plot } from './village-types'
import { bill, projectSteps, stockCapacity, villageReason, villageTitle } from './village-plan'
import type { Loaded, Session } from './save'
import { KNOWN_CELLS, knownCell, regionAt } from './map'
import { FACILITY_NAMES, TRIBE_FACILITIES, aliveMembers, tribeCaps, tribeCrisis, tribeRoleName, tribeRoleOf } from './tribe'
import { CITY_FACILITIES, CITY_FACILITY_NAMES, cityCaps, cityHousing, guardIsMember, guardName, neutralIsMember, neutralRoleName, relationBetween, type Faction } from './city'

const paths={
  pause:'M8 5v14M16 5v14',
  play:'M6 4l13 8-13 8z',
  settings:'M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11M10 4v4m6 2v4m-8 2v4',
  sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon:'M20 15A9 9 0 0 1 9 3 9.2 9.2 0 1 0 20 15ZM17 3v6m-3-3h6',
  hero:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5m-11 0h.1',
  atlas:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
  home:'M2 11 12 3l10 8m-17-1v10h14V10M10 20v-6h4v6M16 6V4h3v5',
  mind:'M2 12Q12-3 22 12Q12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2',
  speech:'M5 3h14l3 3v9l-3 3h-8l-6 4v-4l-3-3V6zM7 9h10M7 13h6',
  purse:'M9 8 6 3h12l-3 5m-8 0h10M9 8Q-5 21 12 21T15 8M12 12l2 2-2 2-2-2z',
  north:'M3 21 9 9l12-6-6 12zM9 9l6 6',
  book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  oracle:'M12 1C13.5 9 15 10.5 23 12 15 13.5 13.5 15 12 23 10.5 15 9 13.5 1 12 9 10.5 10.5 9 12 1ZM4 2v4M2 4h4m14 14v4m-2-2h4',
  world:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2Q2 12 12 22Q22 12 12 2Z',
  close:'M6 6l12 12M18 6 6 18',
  herb:'M4 21q4-10 12-12M7 16Q4 6 21 3q1 15-14 13',
  wood:'M11 2 5 10h3l-5 7h16l-5-7h3zM11 17v5',
  ore:'M12 2 3 9l3 10 8 3 7-9-1-6zM12 2l3 9-1 11M3 9l12 2 5-4',
  gold:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7l4 5-4 5-4-5z'
}
type Icon=keyof typeof paths
export const icon=(k:Icon)=>`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='pause'?3.4:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(key:string,name:string,symbol:Icon|null,body='')=>`<button id="${key}" title="${name}" aria-label="${name}">${symbol?icon(symbol):''}${body}</button>`
const face=()=>`<span class="face">${art('portrait')}</span>`
const voices={
  guardian:['oracle','守护神 · 你'],luoan:['speech','洛安'],inner:['mind','洛安 · 心声'],
  trader:['purse','绮罗 · 行商'],farmer:['herb','禾音 · 农人'],worldEvent:['world','世界']
} as const
type Voice=keyof typeof voices
const badge=(v:Voice)=>`<b class="signature">${icon(voices[v][0])}${voices[v][1]}</b>`
const line=(v:Voice,body:string)=>`<div class="utterance ${v}">${badge(v)}${body}</div>`
export function setup(){
  document.getElementById('hud')!.innerHTML=`
    <header>
      <button id="portrait" title="查看英雄">${face()}
        <span class="heroStat"><b>洛安 <small id="rank"></small></b><span class="meter"><em id="life"></em></span><small id="hp"></small></span>
      </button>
      <button class="time" id="intelligence"><span><span id="daylight"></span><span id="day"></span></span><small id="intelligence-label">本地</small></button>
      <div class="control">${btn('pause','暂停或继续','pause')}${btn('speed','切换倍速',null,'1×')}${btn('settings','设置与存档','settings')}</div>
    </header>
    <div id="notice" hidden><span id="notice-badge"></span><span id="notice-text"></span></div>
    <aside>${btn('atlas','查看全图','atlas')}${btn('hero','跟随洛安','hero')}${btn('locate','定位家园','home')}</aside>
    <div id="hint" role="status" hidden></div>
    <section id="targeting" hidden>
      <button id="choose-power" title="切换神力"><span id="aim-rune"></span><span id="aim-name"></span></button>
      <span id="aim-hint"></span><button id="radius" title="切换笔刷半径" hidden>1.5 米</button><button id="strength" title="切换笔迹强度" hidden>强度 中</button><button id="target-undo" title="撤销最近一次地形改动" hidden>撤销</button><button id="repeat" aria-pressed="false">连施</button>
      ${btn('cancel-aim','取消施放','close')}
    </section>
    <footer>
      <button id="call" class="luoan" hidden>${badge('luoan')}<span id="invite"></span><b>回应</b></button>
      <div class="status-row"><button id="overview" title="查看洛安的目标和计划">${icon('north')}
        <span class="intent"><b id="goal"></b><span id="intent"></span></span><small id="mood"></small>
      </button><button id="powers" title="打开守护神力">${rune('light')}<span><b>神力</b><small id="light"></small></span></button></div>
      <nav>${btn('mind','意识','mind','意识')}${btn('memory','记忆','book','记忆')}${btn('oracle','神谕','oracle','神谕')}${btn('home','家园','home','家园')}${btn('log','世界','world','世界')}</nav>
    </footer>
    <dialog aria-labelledby="title"><div class="title"><h2 id="title"></h2><small id="state"></small>${btn('close','关闭','close')}<button id="llm-skip" hidden>开始观察</button></div><article></article></dialog>
    <input id="file" type="file" accept=".json,application/json" hidden>`
}
export const el=(id:string)=>document.getElementById(id)!
export const text=(id:string,s:string)=>{const node=el(id);if(node.textContent!==s)node.textContent=s}
const names={wood:'木材',ore:'矿石',herb:'草药',gold:'金币'}
const levels=['','炉火驿站','驿站木楼','驿站石塔']
const keys=['wood','ore','herb','gold'] as const
const stock=(s:Stock)=>`<div class="row resources">${keys.map(k=>`<span>${icon(k)}${names[k]} <b>${s[k]}</b></span>`).join('')}</div>`
const price=(s:Stock)=>keys.filter(k=>s[k]).map(k=>names[k]+' '+s[k]).join('、')
const choice=(id:string,name:string,on=false,disabled=false)=>`<button id="${id}" class="${on?'on':''}" ${disabled?'disabled':''}>${name}</button>`
const days=(t:number)=>`第 ${Math.floor(t/150)+1} 天`
const when=(t:number)=>days(t)+' · '+Math.floor(t%150)+'s'
export const danger={ok:'',conflict:'另一窗口已写入，暂停保存 · 请导出或重载',broken:'原档损坏，已保护 · 可导入备份',disabled:'浏览器存储不可用 · 请备份到文件夹或导出'}
const wildlife={hero:'洛安',deer:'林鹿',wolf:'灰狼',goblin:'哥布林',archer:'弓手',guard:'城卫',neutral:'旅人'}
function sighting(a:Actor){
  const action=a.action,name=tribeRoleOf(a.id)?tribeRoleName(a.id):guardIsMember(a.id)?guardName(a.id):neutralIsMember(a.id)?neutralRoleName(a.id):wildlife[a.kind]
  return name+' · '+(a.hp===0?'倒下':a.target>=0?'交战中':action==='run'?'奔跑中':action==='walk'?'巡视中':'停留中')
}
function headline(w:World){
  const {job,motion}=w.village
  if(motion!=='idle'&&job){
    if(job==='haul'||job==='work')return villageTitle(w)||'建设家园'
    return {sleep:'回屋休息',eat:'填饱肚子',craft:'添置工具',pray:'向星灯祈愿',store:'整理库存',fetch:'取用物资'}[job]
  }
  return goalTitle(w)
}
export function update({w,land,known}:Loaded,status:Session['status'],pause:boolean,mode:string,watchId:number){
  const health=w.hero.hp/w.hero.maxHp
  text('hp',Math.ceil(w.hero.hp)+' / '+w.hero.maxHp)
  text('rank','Lv.'+w.rank)
  text('light',powerMeter(w))
  el('life').style.width=health*100+'%'
  el('life').style.background=health>.35?'#8bdfab':'#ff835f'
  text('day',days(w.time))
  const phase=Math.sin(w.time*Math.PI/75+.27)<0?'moon':'sun'
  if(el('daylight').dataset.phase!==phase){
    el('daylight').innerHTML=icon(phase)
    el('daylight').dataset.phase=phase
  }
  for(const [id,state] of [['atlas','atlas'],['hero','follow'],['locate','home']])el(id).classList.toggle('on',mode===state)
  const npc=w.village.npc,watch=mode==='watch'
  const farmer=watch&&watchId===npc.id,merchant=watch&&watchId===w.society.merchant.id
  const wild=watch&&!merchant&&!farmer?w.actors[watchId-1]:null
  text('goal',farmer?'禾音 · '+npc.goal:merchant?'绮罗 · 行商':wild?sighting(wild):headline(w))
  text('intent',farmer?npc.intent:merchant?merchantIntent(w,land):wild?'生命 '+Math.ceil(wild.hp)+' / '+wild.maxHp:w.intent)
  text('mood',farmer?npc.trait:merchant?w.society.personality:wild?'跟拍':w.mind.mood)
  el('overview').title=farmer?'查看禾音的生活':watch?'查看松灯谷':'查看洛安的目标和计划'
  const mind=w.mind
  const notify=mind.notifications&&!['silent','auto'].includes(mind.frequency)
  el('call').hidden=!notify||!mind.question
  if(mind.question&&notify)text('invite',mind.question.text)
  el('oracle').classList.toggle('ready',notify&&mind.unread>0)
  const event=mind.memories[0],moment=w.village.history[0]
  let source:Voice|''=''
  let tip=danger[status]||(pause?'已暂停':mode==='atlas'?`已探索 ${Math.round(known.reduce((a,b)=>a+b)*100/KNOWN_CELLS)}%　·　点标记查看`:mode==='free'?'自由观察　·　拖动平移，滚轮缩放':'')
  const outcome=feedback(w)
  if(outcome&&!danger[status]&&!pause){source='worldEvent';tip=outcome}
  else if(!tip&&notify&&moment&&w.time-moment.time<5){
    source='worldEvent';tip=moment.text
  }else if(!tip&&farmer&&notify&&npc.memory.length&&w.time-npc.memory[0].time<4){
    source='farmer';tip=npc.memory[0].text
  }else if(!tip&&!watch&&notify&&!mind.question&&event&&event.importance>=3&&w.time-event.time<4){
    source='inner';tip=event.text
  }
  const notice=el('notice')
  if(notice.className!==source){
    notice.className=source
    el('notice-badge').innerHTML=source?badge(source):''
  }
  notice.hidden=!tip;text('notice-text',tip)
}
const titles={profile:'英雄',mind:'意识',memory:'记忆',oracle:'神谕',home:'家园',log:'松灯谷',farmer:'禾音',settings:'设置与存档',welcome:'松灯谷',wisdom:'智慧与认知',backup:'本地存档与迁移',powers:'守护神力'}
export type Tab=keyof typeof titles
const channels={often:'常问',normal:'适中',major:'仅大事',silent:'静默一天',auto:'全自主'}
export const frequency=(v:string):v is World['mind']['frequency']=>Object.hasOwn(channels,v)
function bars(entries:[string,number][]){
  return `<div class="bars">${entries.map(([label,value])=>`<div><span>${label}</span><meter min="0" max="100" value="${value}"></meter><small>${Math.round(value)}</small></div>`).join('')}</div>`
}
const stages=['清场备料','夯实地基','搭建主体','收尾','已建成']
function benefit(w:World,p:Plot){
  const v=w.village
  if(!p.hp)return '受损停用'
  return {
    house:'安睡恢复体力',
    field:v.crop>=1?'麦穗成熟，等待收割':v.crop>0?'小麦长势 '+Math.floor(v.crop*100)+'%':'等待播种',
    bench:'木材和矿石制作工具',
    store:'材料上限 '+stockCapacity(w),
    shrine:'祈祷带来星辉',
    tower:'提前发现威胁',
    market:'商队停靠，携粮出发后有 18 秒安全路程'
  }[p.kind]
}

export function contents(tab:Tab,{w,land,known}:Loaded,low:boolean,audio:{on:boolean,volume:number,ambient:boolean,events:boolean},status:Session['status'],calm=false){
  const body=document.querySelector('article')!
  const dialog=document.querySelector('dialog')!
  dialog.dataset.tab=tab
  dialog.setAttribute('aria-labelledby',tab==='welcome'?'intro-title':'title')
  el('llm-skip').hidden=tab!=='welcome'
  el('close').hidden=tab==='welcome'
  text('title',titles[tab])
  text('state',tab==='oracle'||tab==='welcome'?'':'时光暂停')
  const m=w.mind,s=w.society,v=w.village,npc=v.npc
  // 模型台词、存档和日志均只通过 textContent 显示。
  const labels:string[]=[]
  const slot=(value:string)=>`<span data-label="${labels.push(value)-1}"></span>`
  // 依据事件来源署名。来源不明的旧日志只标作世界记录。
  const list=(entries:{time:number,text:string}[],source?:Voice)=>entries.map(e=>{
    const v=source??(e.text.startsWith('绮罗 · ')?'trader':e.text.startsWith('禾音 · ')?'farmer':m.memories.some(a=>a.text===e.text&&a.time===e.time)?'inner':'worldEvent')
    const content=v==='trader'||v==='farmer'?e.text.replace(/^(绮罗|禾音) · /,''):e.text
    return `<div class="entry ${v}"><small>${badge(v)}${when(e.time)}</small>${slot(content)}</div>`
  }).join('')
  const path=(title:string,steps:string[])=>`<div class="path"><b>${slot(title)}</b><ol>${steps.map(t=>`<li>${slot(t)}</li>`).join('')}</ol></div>`
  const project=()=>{
    const i=v.plots.findIndex(p=>p.kind===v.project)
    if(i<0)return ''
    const p=v.plots[i],load=v.carry.wood+v.carry.ore,need=bill(p,v.repair)
    return `<div class="blueprint"><div class="place"><b>${slot(villageTitle(w))}</b>${choice('plot-'+i,'看工地')}</div>
      ${line('inner',slot(villageReason(w)))}
      <small>${v.repair?'修缮':stages[p.stage]}　·　到场 木 ${p.wood}/${need.wood}　矿 ${p.ore}/${need.ore}${load?'　·　在途 '+load:''}</small>
      <div class="milestones">${projectSteps(w).map(t=>slot(t)).join('')}</div></div>`
  }
  const plan=()=>project()+path('出行 · '+goalTitle(w),m.plan)
  const ties=npc.bond?'与洛安的交情 '+Math.round(npc.bond):'尚未结识洛安'
  const chronicle=()=>`<details id="annals"><summary>世界编年史　·　${v.history.length} 件大事</summary>${list(v.history,'worldEvent')||'<small>等谷中第一件大事发生。</small>'}</details>`
  if(tab==='powers')body.innerHTML=powerMenu(w)
  if(tab==='profile'){
    const t=m.traits
    body.innerHTML=`<div class="lead">${face()}<div><b>洛安 · 游侠　Lv.${w.rank}</b><br><small>生命 ${Math.ceil(w.hero.hp)} / ${w.hero.maxHp}　·　${w.rank===6?'满级':'经验 '+w.xp+' / '+w.rank*10}</small></div></div>
      <p>${slot(m.mood)}　·　${slot(w.intent)}　·　信任 ${Math.round(m.trust)}</p>
      ${plan()}
      ${bars([['饥饿',v.hunger],['疲劳',v.fatigue],['勇气',t.courage],['好奇心',t.curiosity],['善意',t.kindness],['独立性',t.independence]])}
      <b>${w.weapon==='bow'?'星枝弓':'旅人剑盾'}　·　行囊 ${load(w)} / ${capacity(w)}</b>${stock(w.bag)}
      <p>${w.weapon==='bow'?'远处放箭，近身换短刃。':'近身作战，每击减伤 3 点。'}${s.ward?'护符还可抵挡 '+s.ward+' 次攻击。':''}倒下时会遗失约一半随身物资。</p>
      <div class="row">${choice('follow','跟随洛安')}${choice('talk','传达神谕')}</div>`
  }
  if(tab==='mind'){
    const n=m.needs
    body.innerHTML=`<b>洛安 · ${slot(m.mood)}</b>${line('inner',slot(reflection(w)))}
      ${reactionVoice(w)?line('luoan',slot(m.voice)):''}
      <p>此刻　${slot(w.intent)}</p>
      ${plan()}<b>他现在看重什么</b>
      ${bars([['安全',n.safety],['家园',n.home],['探索',n.discovery],['友谊',n.friendship],['饥饿',v.hunger],['疲劳',v.fatigue]])}
      ${list(m.memories.slice(0,2),'inner')}
      <div class="row">${choice('profile','查看英雄')}${choice('talk','传达神谕')}</div>`
  }
  if(tab==='memory'){
    const life=(actor:'hero'|'merchant',name:string)=>{
      const entries=archiveRows(w,actor)
      return '<h3>'+name+'</h3>'+(list(entries,actor==='merchant'?'trader':'inner')||'<small>尚无记录</small>')
    }
    const exchange=(e:typeof m.history[number])=>`<div class="exchange">
      <small>${when(e.time)}</small>
      ${e.question==='守护者轻声询问'?'':line('luoan',slot(e.question))}
      ${e.choice==='未回应'?line('worldEvent',slot('未回应　·　后来 '+e.reply)):
        line('guardian',slot(e.choice))+line('luoan',slot(e.reply))}
    </div>`
    const exchanges=w.chronicle.guardian.slice().sort((a,b)=>b.recent.time-a.recent.time).map(e=>`
      ${exchange(e.recent)}
      ${e.count>1?`<details><summary>共 ${e.count} 次 · 查看最初对话</summary>${exchange(e.original)}</details>`:''}
      ${e.helped||e.hurt?`<small>履约 ${e.helped} 次　伤退 ${e.hurt} 次</small>`:''}`).join('')
    body.innerHTML=`<b>达成心愿 ${m.completed}　归家 ${w.trips}　胜敌 ${w.kills}　倒下 ${w.falls}</b>
      <p>对守护神的信任 ${Math.round(m.trust)}　信仰 ${Math.round(v.faith)}　畏惧 ${Math.round(v.fear)}<br>
      ${s.met?'与绮罗的交情 '+Math.round(s.bond)+'　':''}${npc.bond?'与禾音的交情 '+Math.round(npc.bond):''}</p>
      <div class="row">${choice('journal','导出档案 .md')}${choice('backup','存档与迁移')}</div>
      ${chronicle()}
      <details id="lifetime"><summary>人生档案　·　长期记忆</summary>
      <p>相似经历合并，保留首次、最近时间和次数。只记录回应过的神谕。${w.chronicle.since?'旧档仅能补记迁入时仍有的往事。':''}</p>
      <h3>守护神的神谕与洛安的回应</h3>${exchanges||'<small>尚无记录</small>'}
      ${life('merchant','绮罗的商路')}${life('hero','洛安的旅途')}</details>
      ${m.summary?`<b>洛安的回忆随笔</b>${line('inner',slot(m.summary))}`:''}
      <details ${m.history[0]&&m.history[0].choice!=='未回应'?'open':''}><summary>神谕往来　${m.history.length}</summary>
      ${m.history.map(exchange).join('')||'<p>你还没有传达过神谕。</p>'}</details>
      <details open><summary>旅行印记　·　近期记忆</summary>${list(m.memories,'inner')||'<p>刚刚启程，故事还在路上。</p>'}</details>`
  }
  if(tab==='oracle'){
    body.innerHTML=`<div class="speech">
        <div class="utterance guardian" id="guardian-line" hidden>${badge('guardian')}<span id="message"></span></div>
        <div class="utterance luoan" id="hero-line">${badge('luoan')}<span id="reply" aria-live="polite"></span></div>
        <small id="stale" role="status" hidden></small>
      </div>
      <div id="oracle-choices" class="guardian">${badge('guardian')}<div id="options"></div></div>
      <div id="replied" class="row" hidden>${choice('again','再聊几句')}${choice('leave','继续观察')}</div>`
  }
  if(tab==='home'){
    const c=cost(w),next=nextFacility(w)
    const built=v.plots.map((p,i)=>p.level?`<button class="property" id="plot-${i}" title="定位${plotName(p)}">
      <span><b>${plotName(p)}</b><small>耐久 ${Math.ceil(p.hp)} · 用过 ${p.uses} 次</small></span>
      <span>${benefit(w,p)}</span>${icon('north')}</button>`:'').join('')
    body.innerHTML=`<div class="place"><b>${v.plots.some(p=>p.kind==='market'&&p.level&&p.hp)?'松灯集':'松灯小筑'}　·　${v.plots.filter(p=>p.level).length} 处建成</b>${choice('showhome','俯瞰家园')}</div>
      ${project()}
      <div class="place"><b>公共库存</b><small>木、矿、草各存 ${stockCapacity(w)}</small></div>
      ${stock(w.stock)}
      ${v.cache.wood+v.cache.ore?'<small>驿站外暂存　木 '+v.cache.wood+'　矿 '+v.cache.ore+'　·　有空位后收回</small>':''}
      <p>食物 ${v.food} 份　·　工具还可用 ${v.tools} 次　·　用餐 ${v.meals} 次</p>
      <div class="properties">${built}</div>
      ${chronicle()}
      <details><summary>驿站与商路　·　${levels[w.level]}</summary>
      <p>返家卸货，篝火每秒恢复 ${11+w.level*5} 点生命。行囊可放 ${capacity(w)} 份物资。</p>
      ${c?`<b>下次扩建 · ${levels[w.level+1]}</b><p>需要 ${price(c)}。再添两格行囊，每秒多恢复 5 点生命。</p>`:''}
      ${facilities.map(f=>`<div class="place"><b>${f.name}</b><small>${s.built[f.id]?'已建成':next?.id===f.id?'筹备中':'尚未动工'}</small></div><p>${f.effect}${s.built[f.id]?'':'　需要 '+price(f.cost)+'。'}</p>`).join('')}
      <b>桥头灯 ${s.lamps} / 2　·　商路供货 ${s.shipments} 次</b>
      <p>建好烽灯后，每向绮罗交付三次物资，就能点亮一座桥。每次需要 ${price(roadPrice)}。</p>
      ${w.bow&&w.level===3?`<b>守夜星灯　·　累计点亮 ${m.stars} 次</b><p>带回遗庭星火和 ${price(lampCost)}，可暂时抑制狼群。${m.lightUntil>w.time?'还剩 '+Math.ceil(m.lightUntil-w.time)+' 秒。':''}</p>`:''}
      </details>
      <div class="row">${choice('farmer','禾音的生活')}${choice('talk','传达神谕')}</div>`
  }
  if(tab==='farmer'){
    body.innerHTML=`<div class="place"><b>农人　·　${slot(npc.trait)}</b><small>${ties}</small></div>
      ${line('farmer',slot(npc.thought))}
      ${path(npc.goal,[npc.intent])}
      <div class="row">${choice('watch-'+npc.id,'跟随禾音')}${choice('home','查看家园')}</div>
      ${bars([['饥饿',npc.hunger],['疲劳',npc.fatigue]])}
      <p>对守护神　信仰 ${Math.round(v.faith)}　畏惧 ${Math.round(v.fear)}</p>
      <b>随身物资</b>
      <p>食物 ${npc.food}　草药 ${npc.herb}　木材 ${npc.wood}　钱 ${npc.coins}<br>干粮 ${npc.bread} 份　·　已给商队送去 ${npc.parcels} 份</p>
      <b>收获 ${npc.harvests} 回　·　交换 ${npc.exchanges} 回　·　帮工 ${npc.helps} 回</b>
      <details open><summary>禾音的见闻</summary>${list(npc.memory,'farmer')||'<small>禾音还没有留下记录。</small>'}</details>`
  }
  if(tab==='log'){
    const living=w.actors.filter(a=>a.hp>0)
    const groups=new Map<string,typeof living>()
    for(const a of living){
      const r=regionAt(land,a.spawn),tribe=tribeRoleOf(a.id)
      const role=guardIsMember(a.id)?'guard':neutralIsMember(a.id)?'free':tribe??''
      const key=(r?.id??0)+':'+a.kind+':'+role
      if(!groups.has(key))groups.set(key,[])
      groups.get(key)!.push(a)
    }
    const actors=[...groups.values()].flatMap(group=>{
      const a=group.find(a=>a.target>=0||a.action==='run')??group[0]
      if(!a)return[]
      const r=regionAt(land,a.spawn)
      const place=guardIsMember(a.id)?' · 望河城':neutralIsMember(a.id)?' · '+(w.city.people.find(p=>p.id===a.id)?.home==='qimu'?'栖木集':'望河城'):tribeRoleOf(a.id)?' · 黑牙营地':r&&r.kind!=='valley'?' · '+r.name:''
      return [choice('watch-'+a.id,sighting(a)+place)]
    })
    body.innerHTML=`<b>${when(w.time)}　·　已探索 ${Math.round(known.reduce((a,b)=>a+b)*100/KNOWN_CELLS)}%</b>
      <div class="row">${choice('showmap','查看全图')}${choice('follow','跟随洛安')}</div>
      ${chronicle()}
      ${line('farmer',slot(npc.intent))}
      <div class="row">${choice('watch-'+npc.id,'跟随禾音')}${choice('farmer','禾音的生活')}</div>
      ${line('trader',slot(merchantIntent(w,land)))}
      <p>${slot(s.personality)}　·　${s.met?'交情 '+Math.round(s.bond):'尚未结识'}<br>交易 ${s.trades}　获救 ${s.rescues}　损失 ${s.losses}　赠礼 ${s.gifts}</p>
      <div class="row">${choice('watch-merchant','跟随绮罗')}</div>
      <details><summary>绮罗的见闻</summary>${list(s.memory,'trader')||'<p>还没有留下见闻。</p>'}</details>
      <b>跟拍生灵</b><div class="dest">${actors.join('')}</div>
      <details><summary>广域地域 · 探索与危险</summary><div class="dest">${land.regions.filter(r=>r.kind!=='valley').map(r=>{
        const cell=knownCell(r.x,r.z),seen=cell>=0&&!!known[cell]
        return choice('region-'+r.id,`${seen?r.name:'未探明地域'}<small>${seen?'危险 '+r.danger+' · '+r.note:'雾中尚未探明'}</small>`)
      }).join('')}</div></details>
      ${(()=>{
        const t=w.tribe,caps=tribeCaps(t),pop=aliveMembers(w).length,crisis=tribeCrisis(w)
        return `<details ${t.alert>0||t.collapsed||crisis?'open':''}><summary>黑牙部落 · ${t.collapsed?'已溃散':'存活 '+pop+'/8 · 警戒 '+Math.round(t.alert)+(crisis?' · 资源危机':'')}</summary>
          <p>储备　食物 ${t.food}/${caps.food}　木材 ${t.wood}/${caps.wood}　矿石 ${t.ore}/${caps.ore}<br>
          设施　${TRIBE_FACILITIES.map(k=>FACILITY_NAMES[k]+' '+Math.ceil(t.facilities[k])+'%').join('　')}<br>
          采集 ${t.gathered}　修复 ${t.repairs}　补员 ${t.spawned}　倒下 ${t.deaths}　击退 ${t.repels}</p></details>`
      })()}
      ${(()=>{
        const t=w.city,caps=cityCaps(t)
        const pairs:[Faction,Faction,string][]=[['valley','city','洛安↔望河城'],['valley','free','洛安↔旅人'],['city','tribe','望河城↔黑牙'],['free','tribe','旅人↔黑牙']]
        const people=t.people.map(p=>neutralRoleName(p.id)+'（'+(p.home==='city'?'城':'栖木集')+'） 饥'+Math.round(p.hunger)+' 惧'+Math.round(p.fear)).join('　')
        const last=t.relationEvents[0]
        return `<details ${t.alert>0?'open':''}><summary>望河城 · ${t.citizens}/${cityHousing(t)} 居民 · 警戒 ${Math.round(t.alert)}</summary>
          <p>储备　食物 ${t.food}/${caps.food}　木材 ${t.wood}/${caps.wood}　矿石 ${t.ore}/${caps.ore}　货物 ${t.goods}/${caps.goods}　金币 ${t.coins}/${caps.coins}<br>
          栖木集　食物 ${t.qimu.food}　木材 ${t.qimu.wood}　货物 ${t.qimu.goods}　金币 ${t.qimu.coins}<br>
          设施　${CITY_FACILITIES.map(k=>CITY_FACILITY_NAMES[k]+' '+Math.ceil(t.facilities[k])+'%').join('　')}<br>
          关系　${pairs.map(([a,b,n])=>n+' '+({friendly:'友好',neutral:'中立',hostile:'敌对'} as const)[relationBetween(w,a,b)]).join('　')}<br>
          交易 ${t.trades}　入库 ${t.deliveries}　互助 ${t.aids}　护送 ${t.escorts}　迁居 ${t.migrations}　修复 ${t.repairs}　冲突 ${t.incidents}</p>
          <p>${people}</p>${last?'<small>最近关系事件：'+last.reason+' → '+({friendly:'友好',neutral:'中立',hostile:'敌对'} as const)[last.to]+'</small>':''}</details>`
      })()}
      <details><summary>谷地地标</summary><div class="dest">${land.sites.map(p=>{
        const k=p.kind,site=w.sites[p.id]
        const tag=k==='camp'?'哨营':k==='ruin'?'遗迹':k==='home'?'家园':names[k]
        return choice('focus-'+p.id,`${site.seen?p.name:'未知地点'}<small>${!site.seen?p.x>0?'东岸':'西岸':site.readyAt>w.time?Math.ceil(site.readyAt-w.time)+' 秒':tag}</small>`)
      }).join('')}</div></details>
      ${powerLog(w)}<b>世界事件</b>${list(w.log)||'<p>洛安正在准备第一次出行。</p>'}`
  }
  if(tab==='settings'){
    body.innerHTML=`<b>松灯谷 ${document.documentElement.dataset.version}　·　种子 ${w.seed}</b>
      <div class="row">${choice('backup',icon('book')+'本地存档与迁移')}</div>
      <div class="row">${choice('wisdom',icon('oracle')+'智慧与认知　·　模型设置')}</div>
      <div class="row">${choice('audio',audio.on?'声音开':'声音关',audio.on)}${choice('low',low?'低占用':'标准画质',low)}</div>
      <div class="row">${choice('volume','音量 '+Math.round(audio.volume*100)+'%')}${choice('ambient',audio.ambient?'环境音开':'环境音关',audio.ambient)}${choice('events',audio.events?'事件音开':'事件音关',audio.events)}</div>
      <div class="row">${choice('calm',calm?'闪光与震动已减弱':'减少闪光与震动',calm)}</div>
      <div class="row">${choice('cinema','隐藏界面　H　·　点画面恢复',false,status==='conflict')}</div>
      <b>洛安主动询问的频率</b>
      <div class="row frequency">${Object.entries(channels).map(([v,name])=>choice('freq-'+v,name,m.frequency===v)).join('')}</div>
      ${choice('notify',m.notifications?'事件提醒已开启':'事件提醒已关闭',m.notifications)}
      <p>静默持续一个谷地日。全自主时不再主动询问，仍可点击洛安传达神谕。</p>
      <b>${danger[status]||'浏览器自动保存已开启'}</b><p>JSON 包含世界和长期记忆。导入将替换当前世界并解除原目录关联。</p>
      <div class="row">${choice('export','导出存档')}${choice('import','导入存档',false,status==='conflict')}</div>
      <p>页面隐藏时暂停，重新可见后继续。低占用降低分辨率和帧率，关闭动态阴影。减少闪光与震动会压低神力的提亮、镜头震动和云量。环境音随镜头位置变化，事件音只在真实事件发生时响起；音量按 30% 一档循环。</p>
      <small>空格暂停　·　M 全图　·　F 跟随　·　Esc 收起</small>`
  }
  if(tab==='backup'){
    body.innerHTML=`<div class="saves-head"><span>${icon('book')} 松灯谷 · ${w.seed}</span><small>${when(w.time)}</small></div>
      <p id="storage-status" role="status"></p>
      <div class="row">${choice('save-now','立即保存')}${choice('point-load','读手动档')}</div>
      <small id="point-info"></small>
      <div class="vault-card"><b>同步到本机文件夹</b><p id="vault-status" role="status"></p>
        <div class="row">${choice('bind-folder','选择文件夹')}${choice('reconnect','重新连接')}</div>
        <div class="row" id="vault-actions">${choice('load-folder','从目录恢复')}${choice('detach','解除关联')}</div>
        <small>授权空目录后，每 30 秒写入 JSON 和人生档案。也可选择已有的备份目录恢复进度。</small>
      </div>
      <b>转移到另一台电脑</b>
      <p>带走世界 JSON，导入即可恢复人物、关系、承诺和进度。Markdown 仅供阅读。两者都不包含 API 密钥。</p>
      <div class="row">${choice('export','导出 JSON')}${choice('import','导入 JSON',false,status==='conflict')}</div>
      <div class="row">${choice('journal','导出档案 .md')}${choice('settings','返回设置')}</div>`
  }
  body.querySelectorAll<HTMLElement>('[data-label]').forEach(node=>node.textContent=labels[Number(node.dataset.label)])
}

// 早期存档将对话和事件放在同一字段。仅展示有对应事件记录的外部发言。
function reactionVoice(w:World){
  const m=w.mind
  return !!m.voice&&m.records.some(r=>r.actor==='hero'&&r.task==='reaction'&&r.message===m.voice&&
    Math.abs(r.tick/30+22-m.voiceUntil)<.04)
}
// 选项集只有在情境改变时才更新，不打断正在点击的按钮。
export function refreshOracle({w,land}:Loaded,paused:boolean,reply:string){
  const m=w.mind,q=m.question
  text('state',paused?'已暂停':!reply&&q?Math.max(0,Math.ceil(q.until-w.time))+' 秒后自行决定':'时光流逝中')
  el('replied').hidden=!reply
  el('oracle-choices').hidden=!!reply
  const box=el('options')
  const voice=reactionVoice(w)?m.voice:''
  const tone=reply||q||voice?'luoan':'inner'
  const hero=el('hero-line')
  if(!hero.classList.contains(tone)){
    hero.className='utterance '+tone
    hero.querySelector('.signature')!.outerHTML=badge(tone)
  }
  if(reply){
    // 当前轮只更新同一句答复。稍后的事件感想、下一次提问不会插进已完成的往来。
    const last=m.history.find(h=>h.choice!=='未回应'&&h.reply.startsWith(reply))
    el('guardian-line').hidden=el('hero-line').hidden=!last
    el('stale').hidden=!!last
    if(last){
      text('message',last.choice)
      text('reply',last.reply)
    }else text('stale',reply)
    return
  }
  text('reply',q?.text||voice||reflection(w))
  const options=oracle(w,land)
  const signature=JSON.stringify(options)
  if(box.dataset.options===signature)return
  box.dataset.options=signature
  box.replaceChildren(...options.map(({id,label},i)=>{
    const button=document.createElement('button')
    button.id='say-'+i
    button.dataset.choiceId=id
    button.textContent=label
    return button
  }))
}
