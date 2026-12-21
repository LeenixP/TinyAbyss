import { art } from '../ui/art'
import { capacity, cost, load, type Stock, type Actor } from './adventure'
import type { Loaded, Session } from './save'

const paths={
  pause:'M8 5v14M16 5v14',
  play:'M6 4l13 8-13 8z',
  settings:'M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11M10 4v4m6 2v4m-8 2v4',
  sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon:'M20 15A9 9 0 0 1 9 3 9.2 9.2 0 1 0 20 15ZM17 3v6m-3-3h6',
  hero:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5m-11 0h.1',
  atlas:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
  home:'M2 11 12 3l10 8m-17-1v10h14V10M10 20v-6h4v6M16 6V4h3v5',
  recall:'M4 12a8 8 0 1 0 2-5M3 3v6h6m0 6 3-4 3 4',
  move:'M4 20 9 8l11-4-5 12zM9 8l6 8',
  pack:'M8 7V5a4 4 0 0 1 8 0v2M4 12c0-7 16-7 16 0v7c0 3-16 3-16 0zM5 13h14M9 13v3h6v-3',
  book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  auto:'M4 13a8 8 0 0 1 13-7l3 3M20 4v5h-5M20 12a8 8 0 0 1-13 6l-3-3M4 20v-5h5',
  close:'M6 6l12 12M18 6 6 18',
  sword:'M4 20 9 15M5 11l8 8M8 14l1-4 9-7h3v3l-7 9-4 1',
  herb:'M4 21q4-10 12-12M7 16Q4 6 21 3q1 15-14 13',
  wood:'M11 2 5 10h3l-5 7h16l-5-7h3zM11 17v5',
  ore:'M12 2 3 9l3 10 8 3 7-9-1-6zM12 2l3 9-1 11M3 9l12 2 5-4',
  gold:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7l4 5-4 5-4-5z'
}
type Icon=keyof typeof paths
export const icon=(k:Icon)=>`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='pause'?3.4:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(key:string,name:string,symbol?:Icon,body='',cls='')=>`<button id="${key}" class="${cls}" title="${name}" aria-label="${name}">${symbol?icon(symbol):''}${body}</button>`
export function setup(){
  document.getElementById('hud')!.innerHTML=`
    <header>
      <button id="portrait" title="跟随洛安"><span class="face">${art('portrait')}</span>
        <span class="heroStat"><b>洛安 <small id="rank"></small></b><span class="meter"><em id="life"></em></span><small id="hp"></small></span>
      </button>
      <div class="time"><span id="daylight"></span><span id="day"></span></div>
      <div class="control">${btn('pause','暂停或继续','pause')}${btn('speed','切换倍速',undefined,'1×')}${btn('settings','设置与存档','settings')}</div>
    </header>
    <div id="notice" hidden></div>
    <aside>${btn('atlas','查看全图','atlas')}${btn('hero','跟随英雄','hero')}${btn('locate','定位家园','home')}</aside>
    <div id="hint" hidden></div>
    <footer>
      <section><div class="intent"><span id="intent"></span><span id="recent"></span></div>${btn('recall','召回英雄','recall','召回')}</section>
      <nav>${btn('auto','切换自主冒险','auto','<span id="mode">自主</span>')}${btn('plan','冒险策略','move','冒险')}${btn('pack','行囊与装备','pack','行囊')}${btn('home','家园建设','home','家园')}${btn('log','旅行见闻','book','见闻')}</nav>
    </footer>
    <dialog><div class="title"><h2></h2>${btn('close','关闭','close')}</div><article></article></dialog>
    <input id="file" type="file" accept=".json,application/json" hidden>`
}
export const el=(id:string)=>document.getElementById(id)!
export const text=(id:string,s:string)=>{const node=el(id);if(node.textContent!==s)node.textContent=s}
const names={wood:'木材',ore:'矿石',herb:'草药',gold:'金币'}
const levels=['','炉火木屋','旅人驿站','石墙哨所']
const keys=['wood','ore','herb','gold'] as const
const stock=(s:Stock)=>`<div class="row resources">${keys.map(k=>`<span>${icon(k)}${names[k]} <b>${s[k]}</b></span>`).join('')}</div>`
const choice=(id:string,name:string,on=false,disabled=false)=>`<button id="${id}" class="${on?'on':''}" ${disabled?'disabled':''}>${name}</button>`
const days=(t:number)=>`第 ${Math.floor(t/150)+1} 天`
export const danger={ok:'',conflict:'另一窗口已写入，暂停保存 · 请导出或重载',broken:'原档损坏，已保护 · 可导入备份',disabled:'无法保存 · 请手动导出'}
const wildlife={hero:'洛安',deer:'林鹿',wolf:'灰狼',goblin:'哥布林',archer:'弓手'}
function sighting(a:Actor){
  const action=a.action
  return wildlife[a.kind]+' · '+(a.hp===0?'倒下':a.target>=0?'交战中':action==='run'?'奔跑中':action==='walk'?'巡视中':'停留中')
}
export function update({w,known}:Loaded,status:Session['status'],pause:boolean,mode:string,watchId:number){
  const health=w.hero.hp/w.hero.maxHp
  text('hp',Math.ceil(w.hero.hp)+' / '+w.hero.maxHp)
  text('rank','Lv.'+w.rank)
  el('life').style.width=health*100+'%'
  el('life').style.background=health>.35?'#8bdfab':'#ff835f'
  text('day',days(w.time))
  const phase=Math.sin(w.time*Math.PI/75+.27)<0?'moon':'sun'
  if(el('daylight').dataset.phase!==phase){
    el('daylight').innerHTML=icon(phase)
    el('daylight').dataset.phase=phase
  }
  const m=cost(w)
  el('home').classList.toggle('ready',!!m&&keys.every(k=>w.stock[k]>=m[k]))
  el('pack').classList.toggle('ready',w.bow&&w.weapon!=='bow'&&w.trips<4)
  el('auto').classList.toggle('on',w.auto)
  text('mode',w.auto?'自主':'驻留')
  for(const [id,state] of [['atlas','atlas'],['hero','follow'],['locate','home']])el(id).classList.toggle('on',mode===state)
  text('intent',w.intent)
  const note=w.log[0]
  text('recent',note&&w.time-note.time<5?note.text:`行囊 ${load(w)}/${capacity(w)}　·　已归家 ${w.trips} 次`)
  const tip=danger[status]||(pause?'已暂停':mode==='atlas'?`已探索 ${Math.round(known.reduce((a,b)=>a+b)*100/384)}%　·　点选目的地`:mode==='free'?'自由观察　·　点击地面前往':mode==='watch'?'跟拍 '+sighting(w.actors[watchId-1]):'')
  el('notice').hidden=!tip;text('notice',tip)
}
export type Tab='plan'|'pack'|'home'|'log'|'settings'
const titles={plan:'冒险策略',pack:'行囊与装备',home:'松灯小筑',log:'旅途见闻',settings:'设置与存档'}
export function contents(tab:Tab,{w,land}:Loaded,low:boolean,audio:boolean,status:Session['status']){
  document.querySelector('h2')!.textContent=titles[tab]
  const body=document.querySelector('article')!
  if(tab==='plan'){
    const st=w.stance
    body.innerHTML=`<b>遇敌时的选择</b><div class="row">${choice('safe','谨慎',st==='safe')}${choice('balanced','均衡',st==='balanced')}${choice('bold','勇敢',st==='bold')}</div>
      <p>${{safe:'减少追击，生命不足 50% 就撤离',balanced:'应对附近威胁，生命低于 32% 时回撤',bold:'主动追击，生命低于 18% 时回撤'}[st]}。面对多名敌人会提早避险。</p>
      <b>指定目的地</b><p>也可点击地面或敌人下令，拖动观察，滚轮缩放。关闭自主后到点驻留。</p>
      <div class="dest">${land.sites.slice(1).map(p=>{
        const k=p.kind,s=w.sites[p.id],tag=k==='camp'?'讨伐':k==='ruin'?'寻宝':k==='home'?'家园':names[k]
        return choice('to-'+p.id,`${s.seen?p.name:'未知 · '+tag}<small>${s.readyAt>w.time?Math.ceil(s.readyAt-w.time)+' 秒':s.seen?tag:p.x>0?'东岸':'西岸'}</small>`,p.id===w.site)
      }).join('')}</div>`
  }
  if(tab==='pack'){
    body.innerHTML=`<b>随身物资　${load(w)} / ${capacity(w)}</b>${stock(w.bag)}
      <p>金币不占格。负伤倒下会遗失约一半随身物资，装备和仓库保留。</p>
      <div class="row">${choice('drink','草药急救　+32',false,!w.hero.hp||w.hero.hp===w.hero.maxHp||!w.stock.herb&&!w.bag.herb)}</div>
      <b>洛安　Lv.${w.rank}　${w.rank===6?'已满级':'经验 '+w.xp+' / '+w.rank*10}</b>
      <div class="row">${choice('sword','旅人剑盾',w.weapon==='sword')}${choice('bow','星枝弓',w.weapon==='bow',!w.bow)}</div>
      <p>剑盾近身作战，每击减伤 3 点。星枝弓在远处瞄准射击，敌人贴近后切换近战。</p>
      ${w.bow?'':choice('to-2','前往东岸遗庭寻找星枝弓')}`
  }
  if(tab==='home'){
    const c=cost(w),can=c&&keys.every(k=>w.stock[k]>=c[k])
    body.innerHTML=`<b>${levels[w.level]}　·　仓库</b>${stock(w.stock)}
      <p>返家卸货，篝火每秒恢复 ${11+w.level*5} 点生命。当前行囊可放 ${capacity(w)} 份物资。</p>
      ${c?`<b>扩建为${levels[w.level+1]}</b><p>增加 2 格行囊，每秒多恢复 5 点生命。需要 ${keys.filter(k=>c[k]).map(k=>names[k]+' '+c[k]).join('、')}。</p>${choice('build',can?'立即扩建':'库存不足',false,!can)}`:'<b>家园已完成全部扩建</b>'}
      <div class="row">${choice('showhome','查看家园')}${choice('return','让洛安回家')}</div>`
  }
  if(tab==='log'){
    const living=w.actors.filter(a=>a.hp>0)
    const actors=(['wolf','deer','goblin','archer'] as const).flatMap(kind=>{
      const group=living.filter(a=>a.kind===kind)
      const a=group.find(a=>a.target>=0||a.action==='run')??group[0]
      return a?[choice('watch-'+a.id,sighting(a))]:[]
    })
    body.innerHTML=`<b>跟拍生灵</b><div class="dest">${actors.join('')}</div><p>镜头跟随所选生灵，洛安照常行动。点击头像回到他身边。</p><b>归家 ${w.trips}　胜敌 ${w.kills}　负伤 ${w.falls}</b><p>最近发生在松灯谷的事</p>`+
      (w.log.map(v=>`<div class="entry"><small>${days(v.time)} · ${Math.floor(v.time%150)}s</small>${v.text}</div>`).join('')||'<p>洛安正在准备第一次出行。</p>')
  }
  if(tab==='settings'){
    body.innerHTML=`<b>松灯谷　·　种子 ${w.seed}</b>
      <div class="row">${choice('audio',audio?'声音开':'声音关',audio)}${choice('low',low?'低占用':'标准画质',low)}</div>
      <p>低占用降低分辨率和帧率，关闭动态阴影。页面隐藏时暂停，重新可见后继续。</p>
      <b>${danger[status]||'自动保存已开启'}</b><p>浏览器本地进度与文件位置有关。移动游戏或更换浏览器前请导出 JSON。导入会替换当前世界。</p>
      <div class="row">${choice('export','导出存档')}${choice('import','导入存档',false,status==='conflict')}</div>
      <p>空格暂停　·　M 全图　·　F 跟随　·　Esc 收起</p><small>Tiny Abyss　/　微型深渊 2.0　·　世界原型</small>`
  }
}
