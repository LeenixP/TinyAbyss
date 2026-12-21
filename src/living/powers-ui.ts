import type {World} from './adventure'
import {blessed,blessingDuration,lightCap,powers,recharge,unavailable,type Power} from './divine'

const symbols:Record<Power|'light',string>={
  hill:'M2 19 10 4l5 9 3-5 5 11H2Zm5-9 3 2 2-2',
  pond:'M12 2C7 9 5 11 5 14a7 7 0 0 0 14 0c0-3-2-5-7-12ZM9 15q0 3 3 3',
  path:'M3 21 9 3h6l6 18M12 19v-4m0-4V8',
  restore:'M3 4v7h7M4 11a8 8 0 1 1 1 6',
  light:'M12 1l2.8 7.9 7.7 3.1-7.7 3.1L12 23l-2.8-7.9L1.5 12l7.7-3.1zM4 4l2 2m12 0 2-2M4 20l2-2m12 0 2 2',
  rain:'M2 15a7 7 0 0 0 12 5l8-18L5 9a7 7 0 0 0-3 6Zm4 1 3-4 3 3-2 4-4-3Zm-4-9 6-4m10 18 4-7',
  bolt:'M14 1 3 14h7l-1 9 12-14h-8Z',
  heal:'M12 2v4m-10 6h4m12 0h4M5 5l2 2m10 0 2-2M5 19l2-2m10 0 2 2M12 18v4M10 8h4v2h3v4h-3v3h-4v-3H7v-4h3z',
  bless:'M12 2 3 6v6q2 7 9 10 7-3 9-10V6zM12 6l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z',
  shower:'M6 14Q-1 13 3 8l3-1Q10-2 16 5l2 3q7 1 3 6h-3M8 12l-3 7m8-7-4 10m9-10-3 8',
  grove:'M12 22V10M12 13Q1 12 3 4q10 0 9 9Zm0-3Q12 2 21 2q1 9-9 8Zm0 9q1-7 9-6-2 7-9 6ZM5 22h13',
  ford:'M2 17h5v-4h10v4h5M8 8l4-5 4 5m-4-4v9M2 21q2-2 5 0t5 0 5 0 5 0',
  sink:'M2 5h5V2h10v3h5M7 11l5 5 5-5M12 6v10M2 20q2-2 5 0t5 0 5 0 5 0',
  forest:'M12 2 6 10h3l-6 7h18l-6-7h3zM12 17v5M4 22h16',
  vein:'M7 15 9 6l5-4 3 6-3 14H8L2 12h4l5 10m4-4 4-9h3l-1 7-7 6M9 6l4 3 4-1m-4 1-2 13',
  ridge:'M1 21 7 12l4 5 4-11 4 7 4-8v16H1Zm8-5 3-2 4 3',
  canyon:'M2 4h20M4 8l4 5-3 7m15-12-4 5 3 7M9 13l3 2 3-2m-3-6v4',
  smooth:'M2 17c4-7 8-7 12 0s6 3 8-1M2 11c4-5 7-5 10 0M14 6c2-3 4-3 6 0',
  erase:'M4 19h16M6 16l8-11 5 4-7 9H8l-2-2Zm8-11 4-3 4 3-3 4',
  undo:'M4 9h10a6 6 0 0 1 0 12H8M4 9l4-4M4 9l4 4'
}
export const tints:Record<Power,string>={hill:'#ffbc80',pond:'#67d9ef',path:'#f5da8a',restore:'#bbe9bc',rain:'#ff9959',bolt:'#a4e1ff',heal:'#a0ffe2',bless:'#ffdb78',
  shower:'#8dcbff',grove:'#c1ea79',ford:'#7df7db',sink:'#cbadff',forest:'#b4e66e',vein:'#acdaff',
  ridge:'#ffc47c',canyon:'#a999ff',smooth:'#8fe7c8',erase:'#f0df9c',undo:'#d9e8ff'}
const brief:Record<Power,string>={
  hill:'抬升地面，阻隔通路',pond:'形成水域，滋养药圃',path:'平整土地，加快搬运',restore:'撤去选中的地貌',
  rain:'七星坠落，草木起火',bolt:'范围雷击，伤害 42',
  heal:'洛安和林鹿恢复 40',bless:'洛安减伤一半，24 秒',
  shower:'灭火、催生，持续 12 秒',grove:'过路疗伤，最多三处',
  ford:'抬升浅滩，开辟新路',sink:'收回空置的石道',
  forest:'林地再生，三轮增产',vein:'矿脉再生，三轮增产',
  ridge:'连续拖画，抬升并阻断',canyon:'连续下切，深谷积水',smooth:'削缓坡度，恢复通行',erase:'局部还原地表',undo:'撤回上一次改地'
}
export function rune(kind:keyof typeof symbols){
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[kind]}"/></svg>`
}
export function powerMenu(w:World){
  const d=w.divine
  const resource=d.creative?'不消耗星辉':d.light===lightCap?'每 '+recharge+' 秒 +1':Math.max(0,Math.ceil(d.next-w.time))+' 秒后 +1'
  const card=(k:Power)=>{
    const p=powers[k],reason=unavailable(w,k)
    return `<button id="power-${k}" title="${p.description}" style="--spell:${tints[k]}" ${reason?'disabled':''}>
      <span class="glyph">${rune(k)}</span><span><b>${p.title}</b>
      <small>${reason||(d.creative?'自由施放':'✦ '+p.cost+'　冷却 '+p.delay+' 秒')}</small></span>
      <span class="explain">${p.description}</span><span class="brief">${brief[k]}</span></button>`
  }
  return `<div class="starhead"><b>✦ 星辉 ${d.creative?'∞':d.light+' / '+lightCap}</b>
      <small>${resource}</small><button id="creative" aria-pressed="${d.creative}">${d.creative?'切回普通':'自由创造'}</button></div>
    <div class="school">${(['rain','bolt','heal','bless','shower','grove','ford','sink'] as Power[]).map(card).join('')}</div>
    <details id="nature"><summary>自然与地形　·　连续山脉、裂谷、抚平与复原</summary>
    <div class="school">${(['forest','vein','ridge','canyon','smooth','erase','hill','pond','path','restore','undo'] as Power[]).map(card).join('')}</div>
    <small>地形神力按住左键拖动绘制，半径 1.5/2.5/4/6 米，强度 1–3 级，可保留 96 道笔迹。旧圆笔刷点选施放，按「撤销地形」回退最近改地。</small></details>
    <small>选好神力后点击或拖动施放，右键或 Esc 取消。持续效果结束后可再次使用。</small>`
}
export function powerLog(w:World){
  const d=w.divine
  if(!d.events.length)return ''
  return `<details id="wonders"><summary>神迹记录 · 已施放 ${d.revision} 次，击倒 ${d.kills} 个敌人</summary>`+
    d.events.map(e=>{
      const witnesses=[e.hero?'洛安':'',e.merchant?'绮罗':''].filter(Boolean).join('、')
      return `<div class="entry worldEvent"><small><b class="signature">${rune('light')}世界 · 神迹</b>第 ${Math.floor(e.time/150)+1} 天 ${Math.floor(e.time%150)} 秒</small>
        <span>${powers[e.kind].title}${e.camp?' · 哨营倒塌':''}${e.kills?' · 击倒 '+e.kills+' 个敌人':''}<br>${witnesses?witnesses+' 目睹':'两位旅人都没看见'}</span></div>`
    }).join('')+'</details>'
}
export function powerMeter(w:World){
  const d=w.divine
  const shield=blessed(w)?Math.ceil(blessingDuration+d.blessedAt-w.time):0
  return (shield?'庇护 '+shield+'s · ':'')+(d.creative?'∞':d.light+' / '+lightCap)
}
export function feedback(w:World){
  const e=w.divine.events[0]
  if(!e||w.time-e.time>4.8)return ''
  if(e.kind==='rain'||e.kind==='bolt'){
    if(e.camp)return '赤旗哨营倒塌 · 守军暂停增援'
    const phrase=e.kind==='rain'?'落星 '+(w.divine.rain?.hits??7)+' / 7':'落雷'
    return phrase+' · '+(e.kills?'击倒 '+e.kills+' 个敌人':e.affected?'击伤敌人':e.kind==='rain'&&w.divine.rain?.hits!==7?'星火坠落中':w.divine.bolt&&!w.divine.bolt.landed?'雷云汇聚':'没有击中敌人')
  }
  return {bless:'星灯庇护 · 伤害减半',heal:'圣光治愈了 '+e.affected+' 个生灵',shower:e.affected?'甘霖 · 扑灭火点或滋养草木 '+e.affected+' 处':'甘霖 · 雨中不会起火',
    grove:'灵药草地 · 花朵可为伤者疗伤',ford:'石道已升起 · 新路通行',sink:'石道已沉入水中 · 路线已更新',
    hill:'山丘隆起 · 生灵绕行',pond:'泉水涌出 · 滋养岸边药圃',path:'土路已平整 · 搬运加快',restore:'原来地貌已恢复',
    ridge:'山脉隆起 · 通行与路线已更新',canyon:'深谷下切 · 陡壁与积水阻断通行',smooth:'坡面已抚平 · 通行重新计算',
    erase:'局部地貌已复原',undo:'上一次地形改动已撤销',
    forest:'林木再生 · 三轮伐木增产',vein:'晶簇涌现 · 三轮采矿增产'}[e.kind]
}
