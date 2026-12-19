import { RESERVE_RECOVERY, borrowMoves, classes, conditionForCycle, cooldown, cycleConditions, evolutionFor, hasCycleRules, LANTERN, monsters, roomHealOf, rooms, skillsFor, SLOTS, type Run } from '../game'
import { IMPACT } from '../contracts/visual'
import { outfits } from '../content/landscapes'
import type { Session } from '../session'
import { button, meter, glyph, icon } from './components'
import { panelKey, reserveCost, screen, skillText } from './screens'
import css from './theme.css'
import worldCss from './world.css'

export function style(){
  const sheet=document.createElement('style')
  sheet.textContent=css+worldCss;document.head.append(sheet)
}
export function fit(root:HTMLElement) {
  const scale=Math.min(innerWidth/480,innerHeight/540,2.5)
  root.style.transform='translate(-50%,-50%) scale('+scale+')'
  return scale
}
const set=(el:HTMLElement,value:string)=>{if(el.textContent!==value)el.textContent=value}
const flag=(el:HTMLElement,key:string,value:boolean)=>{
  const text=String(value)
  if(el.dataset[key]!==text)el.dataset[key]=text
}
function fill(el:HTMLElement,a:Run['actors'][number]){
  const hp=a.hp/a.maxHp*100+'%'
  if(el.style.getPropertyValue('--hp')!==hp)el.style.setProperty('--hp',hp)
  set(el.lastElementChild as HTMLElement,a.hp+' / '+a.maxHp)
}

export function mount(root:HTMLElement,action:(id:string)=>void){
  const hud=document.createElement('div')
  hud.className='hud'
  hud.innerHTML=`<header>
    <div class="brand">${icon('crest')}Tiny Abyss</div>
    <div class="floor">${glyph('layers')}<span></span><small></small></div>
    <div class="coins">${icon('coin')}<b></b></div>
    ${button('pack',glyph('bag'),'装备与属性','tool')}${button('sound',glyph('mute'),'声音','tool')}${button('settings',glyph('gear'),'设置与存档','tool')}
  </header>
  ${button('pack',icon('portrait','portrait')+'<div><strong></strong><em></em>'+meter('hp')+'</div>','查看英雄属性','hero-info')}
  <div class="boss-info">${icon('skull')}<strong></strong><em></em>${meter('boss-hp')}</div>
  <div class="tactic-bar" hidden role="group" aria-label="首领接招安排"></div>
  <div class="cycle-bar" hidden role="status" aria-label="轮换地脉与借招"></div>
  <div class="outfit-row" role="group" hidden aria-label="选择外观"></div>
  <p class="class-blurb" hidden></p>
  <div class="class-row" role="group" hidden aria-label="选择职业">${classes.map(c=>button('class-'+c.id,`<strong>${c.name}</strong>`,'选择'+c.name,'class-pick')).join('')}</div>
  <footer>
    <div class="skills">${skillsFor(classes[0].id).map((s,i)=>button('skill-'+i,`${icon(s.icon)}<i></i><kbd>${i+1}</kbd><b></b>`,s.name+' · '+s.description,'skill')).join('')}</div>
    <div class="tools">
      ${button('pause',glyph('pause'),'暂停','control')}
      ${button('auto',glyph('auto')+'<span>自动</span>','自动施放技能','control')}
      ${button('speed','1×','战斗倍速','control')}
    </div>
  </footer>
  ${button('start',glyph('sword')+'<span>开始冒险</span>','','gold embark')}
  ${button('report','返回战报','','gold embark')}
  <div class="overlay"></div>
  <div class="toast" role="status"></div>`
  root.append(hud)
  const el=(q:string)=>hud.querySelector<HTMLElement>(q)!
  const btn=(id:string)=>el('[data-action="'+id+'"]')
  const skillBars=[0,1,2,3].map(i=>btn('skill-'+i)),overlay=el('.overlay')
  const classRow=el('.class-row'),blurb=el('.class-blurb'),outfitRow=el('.outfit-row')
  const floorName=el('.floor span'),floorProgress=el('.floor small'),gold=el('.coins b')
  const heroName=el('.hero-info strong'),heroShield=el('.hero-info em'),heroMeter=el('#hp')
  const bossInfo=el('.boss-info'),bossName=el('.boss-info strong'),bossPhase=el('.boss-info em'),bossMeter=el('#boss-hp')
  const tacticBar=el('.tactic-bar'),cycleBar=el('.cycle-bar')
  let old='',timer=0,barClass='',outfitKey='',tacticKey='',cycleKey=''
  let lastPanel:string|null=null,previousFocus:HTMLElement|null=null
  hud.addEventListener('click',e=>{
    const node=(e.target as HTMLElement).closest<HTMLElement>('[data-action]')
    if(node)action(node.dataset.action!)
    else if(e.target===overlay)action('close')
  })
  return {
    toast(text:string,ms=2400){
      el('.toast').textContent=text;el('.toast').classList.add('visible')
      clearTimeout(timer);timer=window.setTimeout(()=>el('.toast').classList.remove('visible'),ms)
    },
    sync(s:Session,force=false){
      const r=s.run,hero=r.actors[0],boss=r.actors.find(a=>a.model==='boss')
      flag(hud,'showcase',!!s.viewing)
      flag(hud,'endless',r.endless)
      const wasPanel=lastPanel
      if(wasPanel===null&&s.panel!==null)previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null
      lastPanel=s.panel
      const justClosed=wasPanel!==null&&s.panel===null
      const ready=r.phase==='ready',battle=r.phase==='battle'
      if(force||hud.dataset.phase!==r.phase||ready){
        hud.dataset.phase=r.phase
        classRow.hidden=!ready
        blurb.hidden=!ready
        if(ready){
          set(blurb,classes.find(c=>c.id===r.classId)?.blurb??'')
          for(const c of classes)btn('class-'+c.id).setAttribute('aria-pressed',String(c.id===r.classId))
          const unlocked=['default',...s.archive.outfits.filter(id=>id!=='default'&&Object.hasOwn(outfits,id))]
          const ok=unlocked.join(',')
          if(ok!==outfitKey){
            outfitKey=ok
            outfitRow.innerHTML=unlocked.map(id=>button('outfit-'+id,outfits[id].name,outfits[id].description,'outfit-pick')).join('')
          }
          outfitRow.hidden=unlocked.length<2
          for(const id of unlocked)btn('outfit-'+id).setAttribute('aria-pressed',String(id===r.outfit))
        }else outfitRow.hidden=true
      }
      const room=rooms[r.plan[r.room]],bossDef=boss?monsters.find(m=>m.id===room.spawns[0].monster)?.boss:undefined
      set(floorName,room.name)
      set(floorProgress,r.endless?'轮'+(r.cycle+1)+' '+(r.room+1)+'/'+SLOTS:r.room+1+' / '+SLOTS)
      set(gold,String(r.gold))
      set(heroName,hero.name)
      set(heroShield,hero.shield?'护盾 '+hero.shield:'')
      fill(heroMeter,hero)
      if(bossInfo.hidden===!!boss)bossInfo.hidden=!boss
      if(boss){
        fill(bossMeter,boss)
        set(bossName,boss.name)
        set(bossPhase,r.bossPhase===1?'阶段 I':'狂暴 II')
        // 血条上标出转阶段刻度并按阶段变色：留给狂暴的安排要靠它判断首领离狂暴还有多远。
        const mark=(bossDef?.phaseAt??.5)*100+'%'
        if(bossMeter.style.getPropertyValue('--mark')!==mark)bossMeter.style.setProperty('--mark',mark)
        bossMeter.classList.toggle('enraged',r.bossPhase===2)
      }
      // 首领战 HUD 接招条：默认显示当前安排；暂停且未锁定/未用时可切换。
      const bossParry=r.room===SLOTS-1&&!!bossDef?.parry
      const showTactic=!!r.guard&&!!bossParry&&!r.borrow&&r.phase==='battle'&&r.clearedAt===null&&!!boss&&boss.hp>0
      const canSwitch=showTactic&&s.paused&&!r.guard!.used&&r.guard!.lock===null
      // 「本招」只指冲击之前：预警起手到 IMPACT 为未锁定，IMPACT 之后本招已结算。
      const threat=!!boss&&(boss.action==='slam'||boss.action==='cone')
      const windup=threat&&boss.progress<IMPACT,after=threat&&!windup
      const planLabel=r.guard?.plan==='second'?'留给狂暴':'接首招'
      const status=!r.guard?'':r.guard.used?`已用 · ${planLabel}`
        :canSwitch&&r.ruleset>=6&&r.guard.plan==='second'&&!windup?`留招 · 盾疗冷却补至 ${RESERVE_RECOVERY} 秒`
        :r.guard.lock!==null?`已锁定 · ${r.guard.lock==='parry'?'接首招':'留给狂暴'}`
        :windup?(r.guard.plan==='second'&&r.bossPhase===1?'一阶段不接 · 留给狂暴':`本招未锁定 · 下招${planLabel}`)
        :after?`本招已过 · 下招${planLabel}`:`安排：${planLabel}`
      const tkey=`${showTactic}:${canSwitch}:${status}:${r.ruleset}`
      if(tacticKey!==tkey){
        const activeTactic=document.activeElement instanceof HTMLElement?document.activeElement.dataset.action:undefined
        tacticKey=tkey
        tacticBar.hidden=!showTactic
        tacticBar.dataset.state=!r.guard?'':r.guard.used?'used':r.guard.lock??(windup?'pending':after?'passed':'idle')
        tacticBar.innerHTML=showTactic&&r.guard?`${glyph('hammer')}<span class="tactic-status">${status}</span><span class="tactic-switch">${button('tactic-first','接首招','接首招 · 首记危险招半伤并反击','tactic-pick',r.guard.plan==='first')}${button('tactic-second','留给狂暴','留给狂暴 · 截断二阶段首记重招'+reserveCost(r),'tactic-pick',r.guard.plan==='second')}</span>`:''
        for(const b of tacticBar.querySelectorAll<HTMLButtonElement>('button')){b.disabled=!canSwitch;b.tabIndex=canSwitch?0:-1}
        if(showTactic&&canSwitch&&activeTactic?.startsWith('tactic-')){
          tacticBar.querySelector<HTMLElement>('[data-action="'+activeTactic+'"]')?.focus({preventScroll:true})
        }
      }
      // E16 轮换地脉与借招：战斗/准备 HUD 常驻精简提示；营地内由轮末休整面板完整说明。
      const cycleOn=hasCycleRules(r)&&(r.phase==='battle'||r.phase==='ready')
      let cycleHtml=''
      if(cycleOn){
        const cond=r.condition?cycleConditions.find(c=>c.id===r.condition):undefined
        const nextId=conditionForCycle(r.cycle+1), next=nextId?cycleConditions.find(c=>c.id===nextId):undefined
        const condHtml=cond
          ? `<span class="cycle-cond" title="${cond.description}"><b>地脉 · ${cond.name}</b><small>${cond.id==='drought'?'换房恢复 '+roomHealOf(r):'最远敌人护盾 +24'}</small></span>`
          : `<span class="cycle-cond"><b>地脉 · 首轮稳定</b><small>${next?`第 ${r.cycle+2} 轮 · ${next.name}`:''}</small></span>`
        const borrow=r.borrow?`<span class="cycle-borrow" title="${borrowMoves[r.borrow].description}"><b>借招 · ${borrowMoves[r.borrow].name}</b><small>${r.borrowUsed?'已触发':'待首击'}${boss&&r.room===SLOTS-1?' · 接招已锁':''}</small></span>`:''
        cycleHtml=condHtml+borrow
      }else if(battle&&r.room===1&&r.lantern){
        const lamp=r.lantern
        const detail=lamp.result==='lit'?'亮灯倒计时 '+Math.max(0,Math.ceil(LANTERN.deadline-(r.clearedAt??r.roomTime)))+' 秒'
          :lamp.result==='quenched'?'已熄灯 · 免费换牌':'已亮灯 · 同伴获得护盾'
        cycleHtml=`<span class="cycle-cond"><b>执灯者 · ${lamp.chase?'追灯':'照旧'}</b><small>${detail}</small></span>`
      }
      if(cycleKey!==cycleHtml){
        cycleKey=cycleHtml
        cycleBar.hidden=!cycleHtml
        cycleBar.innerHTML=cycleHtml
        hud.dataset.cycle=String(!!cycleHtml)
      }
      flag(hud,'tactic',showTactic)
      const skillKey=r.classId+'|'+r.ruleset
      if(barClass!==skillKey){
        barClass=skillKey
        for(const [i,slot] of skillBars.entries()){
          const sk=skillsFor(r.classId,r.ruleset)[i]
          slot.innerHTML=icon(sk.icon)+'<i></i><kbd>'+(i+1)+'</kbd><b></b>'
          delete slot.dataset.evo
        }
      }
      for(const [i,slot] of skillBars.entries()){
        // 已进化的技能在栏位上留一个金色标记，并把名称换成进化后的招式。
        const sk=skillsFor(r.classId,r.ruleset)[i],evo=evolutionFor(r.classId,r.upgrades,sk.id)
        const evoKey=evo?evo.id:''
        if(slot.dataset.evo!==evoKey){
          slot.dataset.evo=evoKey
          slot.classList.toggle('evolved',!!evo)
          const info=skillText(r,i),title=info.name+' · '+info.detail
          slot.title=title;slot.setAttribute('aria-label',title)
        }
        const cd=r.cooldowns[i]
        const cdv=Math.ceil(cd/cooldown(r,i)*100)+'%'
        if(slot.style.getPropertyValue('--cd')!==cdv)slot.style.setProperty('--cd',cdv)
        slot.classList.toggle('queued',r.queued===i)
        set(slot.lastElementChild as HTMLElement,cd>0?cd.toFixed(1):'')
      }
      const paused=s.paused||ready
      if(btn('pause').dataset.status!==String(paused)){
        const title=paused?'继续':'暂停'
        btn('pause').innerHTML=glyph(paused?'play':'pause')
        btn('pause').title=title;btn('pause').setAttribute('aria-label',title)
        btn('pause').dataset.status=String(paused)
      }
      const sound=btn('sound')
      if(sound.dataset.on!==String(s.sound)){
        sound.dataset.on=String(s.sound)
        sound.innerHTML=glyph(s.sound?'sound':'mute')
        sound.title=s.sound?'声音已开启，点击静音':'已静音，点击开启声音'
        sound.setAttribute('aria-label',sound.title);sound.setAttribute('aria-pressed',String(s.sound))
      }
      btn('auto').setAttribute('aria-pressed',String(r.auto))
      set(btn('speed'),s.speed+'×')
      btn('start').hidden=!ready&&!(battle&&s.paused)
      btn('report').hidden=!s.viewing||!!s.panel
      set(el('.embark span'),ready?'开始冒险':'继续冒险')
      const key=panelKey(s)
      if(force||old!==key){
        const activeOverlay=document.activeElement instanceof HTMLElement&&overlay.contains(document.activeElement)?document.activeElement.dataset.action:undefined
        const priorPanel=overlay.querySelector<HTMLElement>('.camp')
        const scrollTop=priorPanel?.scrollTop??0
        const anchor=activeOverlay&&priorPanel?(document.activeElement as HTMLElement).getBoundingClientRect().top:null
        old=key
        overlay.innerHTML=screen(s)
        overlay.hidden=!overlay.firstElementChild
        hud.dataset.overlay=String(!overlay.hidden)
        for(const x of hud.querySelectorAll<HTMLElement>('header,footer,.hero-info,.embark,.tactic-bar,.cycle-bar'))x.inert=!overlay.hidden
        if(!overlay.hidden){
          // 面板重绘时保留同一动作按钮的焦点：键盘连按不会落到别的按钮上。
          const keep=activeOverlay?overlay.querySelector<HTMLElement>('[data-action="'+activeOverlay+'"]'):null
          const camp=overlay.querySelector<HTMLElement>('.camp')
          if(priorPanel&&camp){
            camp.scrollTop=scrollTop
            if(keep&&anchor!==null)camp.scrollTop+=(keep.getBoundingClientRect().top-anchor)/(camp.getBoundingClientRect().height/camp.offsetHeight)
          }
          ;(keep??overlay.querySelector<HTMLElement>('.card')??overlay.querySelector<HTMLElement>('button'))?.focus({preventScroll:true})
        }
        else if(justClosed&&previousFocus?.isConnected){previousFocus.focus({preventScroll:true});previousFocus=null}
      }
    }
  }
}
