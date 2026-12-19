import { RESERVE_RECOVERY, cooldown, affixes, borrowMoves, CAMP, campBorrowOffer, campSwapPreview, conditionForCycle, cycleConditions, entryPreview, events, evolutionFor, evolutionFromPick, evolutions, evolutionsFor, hasCycleRules, healAmountOf, isCampEndless, keyResultSentence, latestRules, monsters, nextPlanOf, previewAffix, previewOffer, roomHealOf, rooms, ruleOf, SHOP, shopPrice, skillsFor, SLOTS, upgrades, type Evolution, type Run, type ShopOffer } from '../game'
import { ACHIEVEMENTS, EMBLEMS, type Session } from '../session'
import { outfits } from '../content/landscapes'
import { glyph, icon, panel, button, item, divider } from './components'
import { hasLantern, LANTERN } from '../game'

const time=(seconds:number)=>Math.floor(seconds/60)+' 分 '+Math.floor(seconds%60)+' 秒'
const signed=(n:number)=>(n>0?'+':'')+n
const signedPct=(v:number)=>{const n=Math.round(v*100);return (n>0?'+':'')+n+'%'}
/** 词条替换差值文本：显式正负号，冷却按减冷却方向显示。 */
export function affixDeltaText(d:{atk:number;def:number;crit:number;maxHp:number;haste:number;leech:number},current=false){
  if(current)return '当前装备'
  const parts=[
    d.atk?`攻击 ${signed(d.atk)}`:'',
    d.def?`防御 ${signed(d.def)}`:'',
    d.crit?`暴击 ${signedPct(d.crit)}`:'',
    d.maxHp?`生命 ${signed(d.maxHp)}`:'',
    d.leech?`吸血 ${signedPct(d.leech)}`:'',
    d.haste?`冷却 ${d.haste>0?'-':'+'}${Math.abs(Math.round(d.haste*100))}%`:''
  ].filter(Boolean)
  return parts.length?parts.join(' · '):'无变化'
}
function stats(run:Run){
  return `<div class="stats"><div><small>抵达</small>${run.room+1} / ${SLOTS}</div><div><small>击败</small>${run.kills}</div><div><small>金币</small>${run.gold}</div><div><small>用时</small>${time(run.time)}</div></div>`
}
export function reserveCost(r:Run){
  return r.ruleset>=6 ? '，盾与治疗冷却补至 '+RESERVE_RECOVERY+' 秒（不超上限）' : ''
}
function tacticHint(r:Run, frost:boolean){
  if(r.guard?.plan==='second')return '放过第一阶段，狂暴首'+(frost?'扇':'锤')+'免伤保盾'+reserveCost(r)
  return '首记重锤伤害减半并反击'+(frost?'，狂暴首记冰扇需自行防御':'')
}
export function skillText(r:Run,i:number){
  const sk=skillsFor(r.classId,r.ruleset)[i],evo=evolutionFor(r.classId,r.upgrades,sk.id)
  const name=evo?evo.name+' · '+sk.name:sk.name
  return {name,detail:evo?.description??sk.description,seconds:+cooldown(r,i).toFixed(2)}
}
const storageInfo={
  local:'自动保存到当前浏览器。移动文件前请导出存档。',
  isolated:'种子预览中，进度不会覆盖正式存档。',
  invalid:'本地存档校验失败，已停止覆盖。可导入存档或确认重新开始。',
  blocked:'浏览器存储不可用，请在离开前导出存档。'
}
const pair=(a:string,b:string)=>`<div class="pair">${a}${b}</div>`
/** 「选后进化」预览文本：基础招式 → 进化招式；未触发时返回空串。 */
function evolutionPickNote(run:Run, pick:string){
  return evolutionFromPick(run.classId,run.upgrades,pick).map(e=>{
    const base=skillsFor(run.classId,run.ruleset).find(s=>s.id===e.skill)
    return `${base?.name??e.skill} → ${e.name} · 选后进化`
  }).join(' · ')
}
/** 休整换牌预览的数值差值，沿用词条差值的显式正负号与冷却方向。 */
function statsDeltaText(a:{atk:number;def:number;crit:number;maxHp:number}, b:{atk:number;def:number;crit:number;maxHp:number}){
  return affixDeltaText({atk:b.atk-a.atk,def:b.def-a.def,crit:b.crit-a.crit,maxHp:b.maxHp-a.maxHp,haste:0,leech:0})
}
const campButton=(action:string,content:string,on:boolean,cls='')=>on?button(action,content,'',cls):`<button type="button" class="${cls}" disabled>${content}</button>`
function awardLine(s:Session){
  const delta=s.resultDelta
  if(!delta)return ''
  const names=[...delta.achievements.map(id=>ACHIEVEMENTS.find(a=>a.id===id)?.name+'成就已达成'),
    ...delta.outfits.map(id=>'新外观「'+outfits[id].name+'」'),
    ...delta.emblems.map(id=>'门徽「'+EMBLEMS.find(e=>e.id===id)?.name+'」')]
  return names.length?'<p class="muted">'+names.join(' · ')+'</p>':''
}
/** HUD 面板刷新键：选卡/升级/词条/接招状态变化都会触发面板重绘。 */
export function panelKey(s:Session){
  const r=s.run
  const guardKey=r.guard?`${r.guard.plan}:${+r.guard.used}:${r.guard.lock??''}:${+r.guard.phase2Start}:${r.guard.phase2Repeat??''}`:'-'
  const shopKey=r.phase==='shop'&&r.shop?r.gold+':'+r.actors[0].hp+':'+r.shop.map(o=>[o.kind,o.kind==='heal'?'':o.id,o.cost,+o.sold,+!!(o.kind==='heal'&&o.spring),+!!(o.kind!=='heal'&&o.reserved)].join('.')).join(','):''
  const campKey=r.phase==='camp'&&r.camp?[r.gold,r.actors[0].hp,r.camp.candidate,+r.camp.rerolled,+r.camp.taken,+r.camp.healed,+r.camp.affixSold,r.camp.borrow??''].join('.'):''
  return [r.phase,s.panel,s.viewing,s.resultDelta?.achievements.join(','),s.resultDelta?.outfits.join(','),s.resultDelta?.emblems.join(','),s.low,r.seed,r.room,r.classId,r.rule,r.endless,r.cycle,r.outfit,r.affix,r.upgrades.join(','),guardKey,r.keyResult?1:0,s.sound,s.conflict,+r.visitShop,+r.spring,r.reserve??'',r.condition??'',r.borrow??'',+r.borrowUsed,r.lantern?.chase,r.lantern?.result,r.lantern?.rerolled,shopKey,campKey].join(':')
}
export function screen(s:Session){
  const r=s.run,h=r.actors[0],bar=skillsFor(r.classId,r.ruleset),rule=ruleOf(r.rule,r.ruleset)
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
      ${bar.map((skill,i)=>{const t=skillText(r,i);return `<div class="item">${icon(skill.icon,'item-icon')}<div><strong>${i+1} · ${t.name}　${t.seconds} 秒</strong><p>${t.detail}</p></div></div>`}).join('')}
      <p>当前换房恢复 ${roomHealOf(r)} 点生命。首领蓄力时可提前施放护盾。${r.guard?'接首招可减半并反击。留给狂暴能截下二阶段首记重招并保盾'+reserveCost(r)+'。':''}</p>
      ${r.ruleset>=4?'<p>无尽模式从第 2 轮起轮换地脉。枯泉令换房恢复减半，护送令每间普通房最远敌人入场带 24 护盾。轮末可借首领一招，借用会锁住下一轮接招。</p>':''}
      <p class="muted">开局可在设置中切换困难规则：${ruleOf('hard',r.ruleset).description}</p>${button('settings','返回设置')}`)
    case 'codex': {
      const found=new Set(s.archive.kills)
      return panel('冒险档案',`
        <div class="stats"><div><small>怪物图鉴</small>${found.size} / ${monsters.length}</div><div><small>通关次数</small>${s.archive.wins}</div><div><small>无尽最远</small>${s.archive.best?'第 '+s.archive.best+' 轮':'—'}</div></div>
        <p class="muted">无尽实际击败：${s.archive.cleared?'第 '+s.archive.cleared+' 轮':'—'}</p>
        ${button('settings','返回设置','','setting')}
        <h3>门徽</h3>
        <div class="ach-list">${EMBLEMS.map(e=>`<div class="ach ${s.archive.emblems.includes(e.id)?'done':'locked'}"><b>${e.name}</b><span>${e.description}</span>${e.kind==='class'?'<em>胜场 '+s.archive.winsByClass[e.ref]+'</em>':''}</div>`).join('')}</div>
        <h3>成就与外观</h3>
        <div class="ach-list">${ACHIEVEMENTS.map(a=>{const done=s.archive.achievements.includes(a.id);return `<div class="ach ${done?'done':'locked'}"><b>${a.name}</b><span>${a.description}</span>${a.outfit?`<em>「${outfits[a.outfit].name}」${done?'已解锁':'未解锁'}</em>`:''}</div>`}).join('')}</div>
        <h3>怪物图鉴</h3>
        <div class="codex-list">${monsters.map(m=>found.has(m.id)
          ? `<div class="item codex-entry found">${icon(m.fx==='fire'?'flame':m.fx==='frost'?'frost':m.model==='slime'?'heart':'skull','item-icon')}<div><strong>${m.name}</strong><small>已收录</small></div></div>`
          : `<div class="item codex-entry locked">${icon('skull','item-icon')}<div><strong>未发现</strong><small>击败后解锁</small></div></div>`).join('')}</div>
        <p class="muted note">首次击败的敌人记入独立档案，导入存档不会覆盖。</p>`)
    }
    case 'pack':return panel(h.name,`
      <div class="pack-body" tabindex="0" aria-label="装备与词条">
      <div class="stats"><div><small>攻击</small>${h.atk}</div><div><small>防御</small>${h.def}</div><div><small>暴击</small>${Math.round(h.crit*100)}%</div><div><small>护盾</small>${h.shield}</div></div>
      <div class="item equipped">${icon(r.classId==='priest'?'frost':'sword','item-icon')}<div><strong>${r.classId==='priest'?'星杖与圣徽':'骑士剑与圆盾'}</strong> · ${r.affix?affixes.find(a=>a.id===r.affix)?.name:'无铭文'}</div><small>强化 ${r.upgrades.length}</small></div>
      ${r.upgrades.map(key=>item(upgrades[key])).join('')||'<p class="muted">每次清场后可以选择一项强化。</p>'}
      ${bar.some(sk=>evolutions.some(e=>e.skill===sk.id))?`<p class="muted">${evolutions.filter(e=>bar.some(sk=>sk.id===e.skill)).map(e=>`${e.name}：${e.description}（${e.requires.map(id=>upgrades[id].name).join(' + ')}${evolutionFor(r.classId,r.upgrades,e.skill)?' · 已激活':' · 未激活'}）`).join(' ')}</p>`:''}
      <h3>铭文替换差值 <small>· 行脚商${isCampEndless(r)?'或营地':''} ${shopPrice(r,'affix')} 金</small></h3>
      <div class="affix-list">${affixes.map(a=>{const current=r.affix===a.id;const d=previewAffix(r,a.id).delta;return `<div class="affix-chip${current?' active':''}" title="${a.description}"><strong>${a.name}</strong><small>${affixDeltaText(d,current)}</small></div>`}).join('')}</div>
      <p class="muted">击败 ${r.kills} 名敌人　·　${time(r.time)}${r.endless?'　·　无尽第 '+(r.cycle+1)+' 轮':''}</p></div>`,true,'pack')
    case 'restart':return panel('重新开始',`<p>放弃当前进度，使用新的随机种子开始冒险？</p>${pair(button('settings','取消'),button('fresh','开始新旅程','','gold'))}`)
    case 'import':return panel('导入冒险',`<p>用以下存档替换当前进度？</p>${stats(s.pending!)}${pair(button('settings','取消'),button('accept','确认导入','','gold'))}`)
  }
  if(s.viewing)return ''
  if(r.phase==='camp'&&r.camp&&isCampEndless(r)){
    const hero=h,c=r.camp, full=hero.hp>=hero.maxHp, capped=r.upgrades.length>=CAMP.upgradeLimit
    const cycleRules=hasCycleRules(r)
    const upcoming=nextPlanOf(r.seed,r.cycle+1,r.plan)
    const route=upcoming.map((id,i)=>`<span class="camp-route-node${i===SLOTS-1?' boss':''}">${i+1}·${rooms[id].name}</span>`).join(glyph('arrow'))
    const nextBoss=rooms[upcoming[SLOTS-1]].spawns[0]?.monster
    const nextDef=monsters.find(m=>m.id===nextBoss)
    const guarded=!!r.guard&&!!nextDef?.boss?.parry
    const cycleCondition=(n:number)=>{
      if(!cycleRules)return ''
      const id=conditionForCycle(n); if(!id)return ''
      const def=cycleConditions.find(x=>x.id===id)!
      return `<b>${def.name}</b><span>${def.description}</span>`
    }
    const nextCondition=cycleCondition(r.cycle+1), afterCondition=cycleCondition(r.cycle+2)
    const frost=nextDef?.fx==='frost',bossWord=frost?'冰晶守卫':'锻王',heavyWord=frost?'冰扇':'重锤'
    const hint=tacticHint(r,frost)
    const cand=upgrades[c.candidate]
    const missing=hero.maxHp-hero.hp, healGain=Math.min(SHOP.heal,missing)
    const healOn=!c.healed&&missing>0&&r.gold>=SHOP.healCost
    const healLabel=c.healed?'本轮已休整':missing<=0?'生命已满':r.gold<SHOP.healCost?`金币不足 · 差 ${SHOP.healCost-r.gold}`:`休整回血 +${healGain} · ${SHOP.healCost} 金币`
    const rerollOn=!c.rerolled&&!c.taken&&r.gold>=CAMP.rerollCost
    const rerollLabel=c.rerolled?'已换过候选':c.taken?'已收下馈赠':r.gold<CAMP.rerollCost?`金币不足 · 差 ${CAMP.rerollCost-r.gold}`:`换一件候选 · ${CAMP.rerollCost} 金币`
    const giftNote=evolutionPickNote(r,c.candidate)
    const borrowOffer=cycleRules?campBorrowOffer(r):null
    const move=borrowOffer?borrowMoves[borrowOffer]:null
    const borrowSection=move?`<div class="camp-sec camp-borrow-sec">
      <div class="camp-label">下轮借招 · 每房一次${c.borrow?' · 已选 '+move.name:''}</div>
      <div class="camp-borrows">${campButton('camp-borrow-'+move.id,`<span class="camp-borrow-name">${move.name}<small>${move.sourceName} · ${move.description}</small></span><b>${c.borrow?'已选':'借用'}</b>`,!c.borrow,'camp-borrow-card'+(c.borrow?' active':''))}</div>
      <p class="camp-warn">借用后，下轮首领战放弃接招。</p>
      ${c.borrow?`<div class="camp-borrow-cancel">${campButton('camp-borrow-clear','取消借招 · 恢复接招',true,'camp-btn')}</div>`:''}
    </div>`:''
    const gift=`<div class="camp-gift${c.taken?' taken':''}">
      ${icon(cand.icon,'item-icon')}
      <div class="camp-gift-copy"><small>首领馈赠 · 常规强化</small><strong>${cand.name}</strong><p>${cand.description}</p>${giftNote?`<em class="evo-note">${giftNote}</em>`:''}</div>
    </div>`
    let giftAction=''
    if(c.taken) giftAction=`<p class="camp-done">已收下 · 强化 ${r.upgrades.length} / ${CAMP.upgradeLimit}${c.rerolled?' · 已换候选':''}</p>`
    else if(!capped) giftAction=`<div class="camp-gift-actions">${button('camp-take','收下馈赠　'+glyph('arrow'),'','gold')}</div>`
    else giftAction=`<p class="camp-warn">强化已满 ${CAMP.upgradeLimit} 件 · 换入前先看失去的进化；也可原样保留。</p><div class="camp-swaps">${r.upgrades.map((id,i)=>{
      const pv=campSwapPreview(r,i); if(!pv)return ''
      const u=upgrades[id], delta=statsDeltaText(pv.before,pv.after)
      const lost=pv.lost.map(e=>e.name).join('、'), gained=pv.gained.map(e=>e.name).join('、')
      const effect=lost?`失去 ${lost}`:gained?`获得 ${gained}`:'无进化变化'
      return campButton('camp-take-'+i,`<span class="camp-swap-name">换掉 ${u.name}</span><small>${effect}${delta&&delta!=='无变化'?' · '+delta:''} · 生命 ${pv.hp}/${pv.maxHp}</small>`,true,'camp-swap'+(lost?' loses':''))
    }).join('')}</div>`
    const affixRows=affixes.map(a=>{
      const current=r.affix===a.id, d=previewAffix(r,a.id).delta
      const on=!c.affixSold&&!current&&r.gold>=SHOP.affixCost
      const price=current?'当前':c.affixSold?'已售出':r.gold<SHOP.affixCost?`差 ${SHOP.affixCost-r.gold}`:`${SHOP.affixCost} 金币`
      const detail=current?'当前装备':affixDeltaText(d)
      return campButton('camp-affix-'+a.id,`<span class="camp-affix-name">${a.name}${current?' · 当前':''}</span><small>${a.description} · ${detail}</small><b>${price}</b>`,on,'camp-affix'+(current?' active':''))
    }).join('')
    const guardLocked=cycleRules&&!!c.borrow
    const tacticButton=(id:string,label:string,desc:string,pressed:boolean)=>button(id,label,desc,'tactic-pick',pressed).replace('<button ',`<button ${guardLocked?'disabled ':''}`)
    return panel('轮末休整',`
      <p class="sub">第 ${r.cycle+1} 轮首领已倒下　·　金币 ${r.gold}　·　生命 ${hero.hp} / ${hero.maxHp}　·　强化 ${r.upgrades.length} / ${CAMP.upgradeLimit}</p>
      <div class="camp-next"><small>下轮预告 · 第 ${r.cycle+2} 轮</small><div class="camp-route">${route}</div>${cycleRules?`<div class="camp-cond-list"><span><em>下轮地脉</em>${nextCondition}</span><span><em>再下一轮</em>${afterCondition}</span></div>`:''}</div>
      ${borrowSection}
      <div class="camp-sec"><div class="camp-label">首领馈赠</div>${gift}${giftAction}</div>
      <div class="camp-utility">
        <div class="camp-u"><div><strong>休整回血</strong><small>本轮一次 · 上限 ${SHOP.heal} 点</small></div>${campButton('camp-heal',healLabel,healOn,'camp-btn')}</div>
        <div class="camp-u"><div><strong>换一件候选</strong><small>本轮一次 · 仅未收下时</small></div>${campButton('camp-reroll',rerollLabel,rerollOn,'camp-btn')}</div>
      </div>
      <div class="camp-sec"><div class="camp-label">铭文更换 · ${SHOP.affixCost} 金币一次</div><div class="camp-affixes">${affixRows}</div>${c.affixSold?'<p class="camp-done">本轮已在营地换过铭文</p>':''}</div>
      ${guarded&&r.guard?`<div class="camp-sec next tactic-next"><span class="next-label">下轮接招</span><span class="tactic-switch" role="group" aria-label="${bossWord}接招安排">${glyph('hammer')}${tacticButton('tactic-first','接首招','首记重锤伤害减半并反击',r.guard.plan==='first')}${tacticButton('tactic-second','留给狂暴',`截断第二阶段首记${heavyWord}，零伤保盾${reserveCost(r)}`,r.guard.plan==='second')}</span><p class="tactic-hint">${glyph('spark')}${borrowSection&&guardLocked?`已借招 · 下轮接招锁定；取消借招可恢复接招`:guardLocked?'已借招 · 下轮接招锁定':`${bossWord}决斗 · 每场一次 · ${hint}`}</p></div>`:''}
      ${awardLine(s)}<div class="next camp-leave">${button('showcase','观赏沙盘')}${button('camp-leave','确认离营　'+glyph('arrow')+' 第 '+(r.cycle+2)+' 轮','','gold')}</div>`,false,'camp')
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
    const nextSlot=(r.room+1)%SLOTS
    const nextName=rooms[r.plan[nextSlot]].name
    const entry=entryPreview(r)
    const card=(o:ShopOffer,i:number)=>{
      const up=o.kind==='upgrade'?upgrades[o.id]:null,af=o.kind==='affix'?affixes.find(a=>a.id===o.id):null
      const evo=up?evolutionPickNote(r,up.id):''
      const pv=latestRules(r)?previewOffer(r,i):null
      const spring=o.kind==='heal'&&o.spring===true
      const offerNote=latestRules(r)&&pv
        ? `预计下房入场 ${pv.entry.hp}/${pv.entry.maxHp}${pv.entryDelta!==0?`（${signed(pv.entryDelta)}）`:''}${o.kind==='heal'?` · ${pv.netHeal>0?'净回血 +'+pv.netHeal:'无净回血'}`:''}`
        :''
      const tag=up?(o.kind==='upgrade'&&o.reserved?'强化 · 首店预留':'强化'):af?'词条':spring?'幽泉':'药剂'
      const body=up?`${icon(up.icon,'item-icon')}<div><small>${tag}</small><strong>${up.name}</strong><p>${up.description}</p>${evo?`<em class="evo-note">${evo}</em>`:''}${offerNote?`<em class="evo-note offer-note">${offerNote}</em>`:''}</div>`
        :af?`${icon(af.icon,'item-icon')}<div><small>词条</small><strong>${af.name}</strong><p>${af.description}</p>${offerNote?`<em class="evo-note offer-note">${offerNote}</em>`:''}</div>`
        :spring?`${icon('heal','item-icon')}<div><small>幽泉</small><strong>${events[0].name}</strong><p>花费 ${events[0].cost} 金币，回复 ${events[0].heal} 点生命。</p>${offerNote?`<em class="evo-note offer-note">${offerNote}</em>`:''}</div>`
        :`${icon('heal','item-icon')}<div><small>药剂</small><strong>余烬药剂</strong><p>回复 ${SHOP.heal} 点生命。</p>${offerNote?`<em class="evo-note offer-note">${offerNote}</em>`:''}</div>`
      const off=latestRules(r)&&pv?!pv.canBuy:(o.sold||r.gold<o.cost||(o.kind==='heal'&&full))
      let label:string
      if(latestRules(r)&&pv){
        label=o.sold?'已售出':pv.reason==='gold'?`金币不足 · 差 ${o.cost-r.gold}`:pv.reason==='full'?'生命已满':pv.reason==='owned'?'已拥有':pv.reason==='current'?'当前词条':`${o.cost} 金币`
      }else{
        label=o.sold?'已售出':r.gold<o.cost?'金币不足':o.kind==='heal'&&full?'生命已满':o.cost+' 金币'
      }
      return button('shop-buy-'+i,body+`<b class="price${off?' off':''}">${label}</b>`,'','card shop-card'+(evo?' evolves':'')+(o.kind==='upgrade'&&o.reserved?' reserved':''))
    }
    return panel('行脚商',`
    <p class="sub">${rooms[r.plan[r.room]].name} 已清空　·　金币 ${r.gold}　·　${latestRules(r)?`下房 ${nextName} 预计入场 ${entry.hp}/${entry.maxHp}（${signed(entry.gain)}${entry.gain===0?'，已满':''}）`:`进入下一层恢复 ${rule.roomHeal} 生命`}</p>
    <div class="deck">${r.shop.map(card).join('')}</div>
    <div class="next">${button('shop-leave','离开商店　'+glyph('arrow')+' '+(latestRules(r)?nextName:rooms[r.plan[nextSlot]].name),'','gold')}</div>`,false,'choice')
  }
  if(r.phase==='choice'){
    const last=r.room===SLOTS-1
    const nextSlot=(r.room+1)%SLOTS
    const nextLabel=r.endless&&last?`第 ${r.cycle+2} 轮　${glyph('layers')} ${rooms[r.plan[0]].name}`:`下一层　${glyph('layers')} ${rooms[r.plan[nextSlot]].name}`
    const nextBoss=rooms[r.plan[nextSlot]].spawns[0]?.monster
    const nextDef=monsters.find(m=>m.id===nextBoss)
    const guarded=!!r.guard&&!!nextDef?.boss?.parry
    const nextName=rooms[r.plan[nextSlot]].name
    // 首领房前把两种安排各用一句话说清，随当前选择切换；锻王重锤与冰卫开扇分别措辞。
    const frost=nextDef?.fx==='frost'
    const bossWord=frost?'冰晶守卫':'锻王'
    const heavyWord=frost?'冰扇':'重锤'
    const hint=tacticHint(r,frost)
    const entry=latestRules(r)?entryPreview(r):null
    const sub=latestRules(r)&&entry
      ? `${rooms[r.plan[r.room]].name} 已清空${r.endless?`　·　第 ${r.cycle+1} 轮`:''}　·　金币 ${r.gold}　·　下房 ${nextName} 预计入场 ${entry.hp}/${entry.maxHp}（${signed(entry.gain)}${entry.gain===0?'，已满':''}）`
      : `${rooms[r.plan[r.room]].name} 已清空${r.endless?`　·　第 ${r.cycle+1} 轮`:''}　·　进入下一层恢复 ${roomHealOf(r)} 生命`
    const modeLine=latestRules(r)
      ? `<div class="next choice-mode"><span class="next-label">选卡后</span><span class="tactic-switch" role="group" aria-label="选后安排">${button('choice-pass','选后直接走','选完直接进入下一层','tactic-pick',!r.visitShop)}${button('choice-visit','进店','选完进入行脚商','tactic-pick',r.visitShop)}</span></div>`
      : ''
    const nextLine=guarded?`<div class="next tactic-next"><span class="next-label">${nextLabel}</span><span class="tactic-switch" role="group" aria-label="${bossWord}接招安排">${glyph('hammer')}${button('tactic-first','接首招','首记重锤伤害减半并反击','tactic-pick',r.guard!.plan==='first')}${button('tactic-second','留给狂暴',`截断第二阶段首记${heavyWord}，零伤保盾${reserveCost(r)}`,'tactic-pick',r.guard!.plan==='second')}</span><p class="tactic-hint">${glyph('spark')}${bossWord}决斗 · 每场一次 · ${hint}</p></div>`:`<div class="next">${nextLabel}</div>`
    return panel('选择一项强化',`
    <p class="sub">${sub}</p>
    ${modeLine}
    <div class="deck">${r.choices.map((key,i)=>item(upgrades[key],i,evolutionPickNote(r,key))).join('')}</div>
    ${r.room===0&&hasLantern(r)?`<div class="next tactic-next"><span class="next-label">执灯者</span><span class="tactic-switch" role="group" aria-label="执灯者应对">${button('lantern-near','照旧','按距离追击','tactic-pick',!r.lantern?.chase)}${button('lantern-chase','追灯','优先追击执灯者','tactic-pick',!!r.lantern?.chase)}</span><p class="tactic-hint">${LANTERN.deadline} 秒内击败可免费换牌一次，逾时同伴获得护盾。</p></div>`:''}
    ${r.room===1&&r.lantern?.result==='quenched'?(r.lantern.rerolled?'<p class="muted">已用熄灯奖励换牌</p>':button('lantern-reroll','熄灯奖励 · 免费换牌','','setting')):''}
    ${r.room===0&&hasLantern(r)?'':nextLine}`,false,'choice')
  }
  if(r.phase==='won'||r.phase==='lost'){
    const won=r.phase==='won'
    const keyLine=keyResultSentence(r)
    return panel(won?'深渊已破晓':'火种熄灭',`
      ${icon(won?'crest':'skull','end-art')}
      <p>${won?(rooms[r.plan[r.room]].spawns[0].monster==='frostguard'?'冰晶守卫':'熔火锻王')+'倒下了。你带着余烬走出了地牢。':'止步于'+rooms[r.plan[r.room]].name+(r.endless?'（第 '+(r.cycle+1)+' 轮）':'')+'，换一种搭配再次挑战。'}</p>
      ${keyLine?`<p class="key-line">${keyLine}</p>`:''}
      ${!won&&r.ruleset>=6&&r.guard?.plan==='second'&&r.guard.used?'<p class="muted">留招已挡下重招，盾和治疗需冷却。可试试接首招反击。</p>':''}
      ${won?awardLine(s):''}
      ${!won&&r.endless&&s.archive.best?`<p class="muted">无尽最远纪录：第 ${s.archive.best} 轮。</p>`:''}
      ${stats(r)}
      <div class="trophies">${r.upgrades.map(id=>icon(upgrades[id].icon,'item-icon')).join('')}</div>
      ${won?button('showcase','观赏沙盘','','setting'):''}${pair(button('same','重试本局'),button('fresh','新的冒险','','gold'))}`,false,'result')
  }
  return ''
}
