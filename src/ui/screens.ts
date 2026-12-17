import { affixes, events, evolutions, monsters, previewAffix, rooms, ruleOf, SHOP, skillsFor, SLOTS, upgrades, type Run, type ShopOffer } from '../game'
import { ACHIEVEMENTS, FIRST_WIN_OUTFIT, type Session } from '../session'
import { outfits } from '../content/landscapes'
import { glyph, icon, panel, button, item, divider } from './components'

const time=(seconds:number)=>Math.floor(seconds/60)+' 分 '+Math.floor(seconds%60)+' 秒'
function stats(run:Run){
  return `<div class="stats"><div><small>抵达</small>${run.room+1} / ${SLOTS}</div><div><small>击败</small>${run.kills}</div><div><small>金币</small>${run.gold}</div><div><small>用时</small>${time(run.time)}</div></div>`
}
const storageInfo={
  local:'自动保存到当前浏览器。移动文件前请导出存档。',
  isolated:'种子预览中，进度不会覆盖正式存档。',
  invalid:'本地存档校验失败，已停止覆盖。可导入存档或确认重新开始。',
  blocked:'浏览器存储不可用，请在离开前导出存档。'
}
const pair=(a:string,b:string)=>`<div class="pair">${a}${b}</div>`
export function screen(s:Session){
  const r=s.run,h=r.actors[0],bar=skillsFor(r.classId),rule=ruleOf(r.rule)
  if(s.conflict)return panel('存档冲突',`
    <p>另一个窗口已保存了更新的进度，本窗口已停止自动保存，避免覆盖。</p>
    <p class="muted">可以先导出本窗口的进度副本，再重新载入最新存档。</p>
    ${pair(button('export','导出当前副本'),button('reload','重新载入','','gold'))}`,false)
  switch(s.panel){
    case 'settings':return panel('冒险设置',`
      ${r.phase==='ready'?button('rule','冒险规则 <em>'+rule.name+' · '+(rule.id==='normal'?'标准数值':'敌人更强')+'</em>','切换冒险规则','setting'):''}
      ${r.phase==='ready'?button('endless','冒险模式 <em>'+(r.endless?'无尽 · 四房循环':'标准 · 四房通关')+'</em>','切换冒险模式','setting'):''}
      ${button('quality','低占用模式 <em>'+(s.low?'已开启 · 24 帧':'已关闭 · 48 帧')+'</em>','','setting')}
      ${button('voice','音效 <em>'+(s.sound?'已开启 · 本地合成':'已静音')+'</em>','','setting')}
      ${button('codex','冒险档案与图鉴 <em>'+s.archive.kills.length+' / '+monsters.length+'</em>','','setting')}
      ${button('help','操作指南'+glyph('arrow'),'','setting')}
      <p class="muted">${storageInfo[s.storage]}</p>
      ${pair(button('export','导出存档'),button('import','导入存档'))}
      <p class="muted">冒险规则 · ${rule.name}${r.endless?' · 无尽第 '+(r.cycle+1)+' 轮':''}　·　冒险种子 · ${r.seed}</p>
      ${pair(button('restart','重新开始'),button('close','返回游戏','','gold'))}`)
    case 'help':return panel('操作指南',`
      <p>英雄会追击并普攻。自动模式会施放技能，关闭后可点图标或按 1–4 预定下一招。空格暂停或继续。</p>
      ${bar.map((skill,i)=>`<div class="item">${icon(skill.icon,'item-icon')}<div><strong>${i+1} · ${skill.name}　${skill.cooldown} 秒</strong><p>${skill.description}</p></div></div>`).join('')}
      <p>清场后三选一，进入下一层恢复 30 点生命。锻王蓄力时，趁红圈合拢前施放护盾。</p>
      <p class="muted">开局可在设置中切换困难规则：${ruleOf('hard').description}</p>${button('settings','返回设置')}`)
    case 'codex': {
      const found=new Set(s.archive.kills)
      return panel('冒险档案',`
        <div class="stats"><div><small>怪物图鉴</small>${found.size} / ${monsters.length}</div><div><small>通关次数</small>${s.archive.wins}</div><div><small>无尽最远</small>${s.archive.best?'第 '+s.archive.best+' 轮':'—'}</div></div>
        <h3>成就与外观</h3>
        <div class="ach-list">${ACHIEVEMENTS.map(a=>{const done=s.archive.achievements.includes(a.id);return `<div class="ach ${done?'done':'locked'}"><b>${a.name}</b><span>${a.description}</span>${a.outfit?`<em>「${outfits[a.outfit].name}」${done?'已解锁':'未解锁'}</em>`:''}</div>`}).join('')}</div>
        <h3>怪物图鉴</h3>
        <div class="codex-list">${monsters.map(m=>found.has(m.id)
          ? `<div class="item codex-entry found">${icon(m.fx==='fire'?'flame':m.fx==='frost'?'frost':m.model==='slime'?'heart':'skull','item-icon')}<div><strong>${m.name}</strong><small>已收录</small></div></div>`
          : `<div class="item codex-entry locked">${icon('skull','item-icon')}<div><strong>未发现</strong><small>击败后解锁</small></div></div>`).join('')}</div>
        <p class="muted note">首次击败的敌人记入独立档案，导入存档不会覆盖。</p>
        ${button('settings','返回设置')}`)
    }
    case 'pack':return panel(h.name,`
      <div class="stats"><div><small>攻击</small>${h.atk}</div><div><small>防御</small>${h.def}</div><div><small>暴击</small>${Math.round(h.crit*100)}%</div><div><small>护盾</small>${h.shield}</div></div>
      <h3>随身装备与强化</h3><div class="item">${icon('sword','item-icon')}<div><strong>${r.classId==='priest'?'星杖与圣徽':'骑士剑与圆盾'}</strong><p>初始装备 · ${r.classId==='priest'?'星辉法术与祷言':'近身普攻与格挡'}</p></div></div>
      ${r.upgrades.map(key=>item(upgrades[key])).join('')||'<p class="muted">每次清场后可以选择一项强化。</p>'}
      <p class="muted">${evolutions.map(e=>`${e.name}：${e.description}（${e.requires.map(id=>upgrades[id].name).join(' + ')}${e.requires.every(id=>r.upgrades.includes(id))?' · 已激活':' · 未激活'}）`).join(' ')}</p>
      <h3>武器词条 · 单槽替换</h3>
      <p class="muted">当前：${r.affix ? affixes.find(a=>a.id===r.affix)?.name : '未装备'}</p>
      <div class="affix-list">${affixes.map(a=>{const d=previewAffix(r,a.id).delta;const dt=[d.atk?`攻击 ${d.atk>0?'+':''}${d.atk}`:'',d.def?`防御 ${d.def>0?'+':''}${d.def}`:'',d.crit?`暴击 ${d.crit>0?'+':''}${Math.round(d.crit*100)}%`:'',d.maxHp?`生命 ${d.maxHp>0?'+':''}${d.maxHp}`:'',d.leech?`吸血 ${d.leech>0?'+':''}${Math.round(d.leech*100)}%`:'',d.haste?`冷却 -${Math.round(d.haste*100)}%`:''].filter(Boolean).join(' · ');return button('affix-'+a.id, `<strong>${a.name}</strong><small>${dt}</small>`, a.description, 'affix-chip'+(r.affix===a.id?' active':''))}).join('')}</div>
      ${divider}<p class="muted">击败 ${r.kills} 名敌人　·　${time(r.time)}${r.endless?'　·　无尽第 '+(r.cycle+1)+' 轮':''}</p>`)
    case 'restart':return panel('重新开始',`<p>放弃当前进度，使用新的随机种子开始冒险？</p>${pair(button('settings','取消'),button('fresh','开始新旅程','','gold'))}`)
    case 'import':return panel('导入冒险',`<p>用以下存档替换当前进度？</p>${stats(s.pending!)}${pair(button('settings','取消'),button('accept','确认导入','','gold'))}`)
  }
  if(r.phase==='event'){
    const ev=events.find(e=>e.id===r.event)
    if(ev)return panel(ev.name,`
      <p>${ev.description}</p>
      <div class="stats"><div><small>金币</small>${r.gold}</div><div><small>生命</small>${r.actors[0].hp} / ${r.actors[0].maxHp}</div></div>
      <p class="muted">${r.gold>=ev.cost?'支付 '+ev.cost+' 金币，回复 '+ev.heal+' 点生命。':'金币不足，只能跳过。'}</p>
      ${pair(button('event-buy',(r.gold>=ev.cost?'花费 ':'')+ev.cost+' 金币 · 回血','','gold'),button('event-skip','跳过'))}
      `,false,'event')
  }
  if(r.phase==='shop'&&r.shop){
    const full=r.actors[0].hp>=r.actors[0].maxHp
    const card=(o:ShopOffer,i:number)=>{
      const up=o.kind==='upgrade'?upgrades[o.id]:null,af=o.kind==='affix'?affixes.find(a=>a.id===o.id):null
      const body=up?`${icon(up.icon,'item-icon')}<div><small>${up.kind}</small><strong>${up.name}</strong><p>${up.description}</p></div>`
        :af?`${icon(af.icon,'item-icon')}<div><small>词条</small><strong>${af.name}</strong><p>${af.description}</p></div>`
        :`${icon('heal','item-icon')}<div><small>药剂</small><strong>余烬药剂</strong><p>回复 ${SHOP.heal} 点生命。</p></div>`
      const off=o.sold||r.gold<o.cost
      const label=o.sold?'已售出':r.gold<o.cost?'金币不足':o.kind==='heal'&&full?'生命已满':o.cost+' 金币'
      return button('shop-buy-'+i,body+`<b class="price${off?' off':''}">${label}</b>`,'','card shop-card')
    }
    return panel('行脚商',`
    <p class="sub">${rooms[r.plan[r.room]].name} 已清空　·　金币 ${r.gold}　·　进入下一层恢复 ${rule.roomHeal} 生命</p>
    <div class="deck">${r.shop.map(card).join('')}</div>
    <div class="next">${button('shop-leave','离开商店　'+glyph('arrow')+' '+rooms[r.plan[(r.room+1)%SLOTS]].name,'','gold')}</div>`,false,'choice')
  }
  if(r.phase==='choice'){
    const last=r.room===SLOTS-1
    const nextLabel=r.endless&&last?`第 ${r.cycle+2} 轮　${glyph('layers')} ${rooms[r.plan[0]].name}`:`下一层　${glyph('layers')} ${rooms[r.plan[(r.room+1)%SLOTS]].name}`
    return panel('选择一项强化',`
    <p class="sub">${rooms[r.plan[r.room]].name} 已清空${r.endless?`　·　第 ${r.cycle+1} 轮`:''}　·　进入下一层恢复 ${rule.roomHeal} 生命</p>
    <div class="deck">${r.choices.map((key,i)=>item(upgrades[key],i)).join('')}</div>
    <div class="next">${nextLabel}</div>`,false,'choice')
  }
  if(r.phase==='won'||r.phase==='lost'){
    const won=r.phase==='won'
    return panel(won?'深渊已破晓':'火种熄灭',`
      ${icon(won?'crest':'skull','end-art')}
      <p>${won?(rooms[r.plan[r.room]].spawns[0].monster==='frostguard'?'冰晶守卫':'熔火锻王')+'倒下了。你带着余烬走出了地牢。':'止步于'+rooms[r.plan[r.room]].name+(r.endless?'（第 '+(r.cycle+1)+' 轮）':'')+'，换一种搭配再次挑战。'}</p>
      ${won?`<p class="muted">首胜成就已达成${r.rule==='hard'?' · 淬火成就已达成':''} · 新外观「${outfits[FIRST_WIN_OUTFIT].name}」可在开局装备。</p>`:''}
      ${!won&&r.endless?`<p class="muted">无尽最远纪录：第 ${s.archive.best} 轮。</p>`:''}
      ${stats(r)}
      <div class="trophies">${r.upgrades.map(id=>icon(upgrades[id].icon,'item-icon')).join('')}</div>
      ${pair(button('same','重试本局'),button('fresh','新的冒险','','gold'))}`,false,'result')
  }
  return ''
}
