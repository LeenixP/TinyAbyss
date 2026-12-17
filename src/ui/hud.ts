import { classes, cooldown, rooms, skillsFor, SLOTS, type Run } from '../game'
import { outfits } from '../content/landscapes'
import type { Session } from '../session'
import { button, meter, glyph, icon } from './components'
import { screen } from './screens'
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
  <div class="overlay"></div>
  <div class="toast" role="status"></div>`
  root.append(hud)
  const el=(q:string)=>hud.querySelector<HTMLElement>(q)!
  const btn=(id:string)=>el('[data-action="'+id+'"]')
  const skillBars=[0,1,2,3].map(i=>btn('skill-'+i)),overlay=el('.overlay')
  let old='',timer=0,barClass='',outfitKey=''
  let lastPanel:string|null=null,previousFocus:HTMLElement|null=null
  hud.addEventListener('click',e=>{
    const node=(e.target as HTMLElement).closest<HTMLElement>('[data-action]')
    if(node)action(node.dataset.action!)
    else if(e.target===overlay)action('close')
  })
  return {
    toast(text:string){
      el('.toast').textContent=text;el('.toast').classList.add('visible')
      clearTimeout(timer);timer=window.setTimeout(()=>el('.toast').classList.remove('visible'),2400)
    },
    sync(s:Session,force=false){
      const r=s.run,hero=r.actors[0],boss=r.actors.find(a=>a.model==='boss')
      const wasPanel=lastPanel
      if(wasPanel===null&&s.panel!==null)previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null
      lastPanel=s.panel
      const justClosed=wasPanel!==null&&s.panel===null
      const ready=r.phase==='ready',battle=r.phase==='battle'
      hud.dataset.phase=r.phase
      el('.class-row').hidden=!ready
      const blurb=el('.class-blurb')
      blurb.hidden=!ready
      set(blurb,classes.find(c=>c.id===r.classId)?.blurb??'')
      for(const c of classes) btn('class-'+c.id).setAttribute('aria-pressed',String(c.id===r.classId))
      const unlocked=['default',...s.archive.outfits.filter(id=>id!=='default'&&Object.hasOwn(outfits,id))]
      const ok=unlocked.join(',')
      const outfitRow=el('.outfit-row')
      if(ok!==outfitKey){
        outfitKey=ok
        outfitRow.innerHTML=unlocked.map(id=>button('outfit-'+id,outfits[id].name,outfits[id].description,'outfit-pick')).join('')
      }
      outfitRow.hidden=!ready||unlocked.length<2
      for(const id of unlocked) btn('outfit-'+id).setAttribute('aria-pressed',String(id===r.outfit))
      set(el('.floor span'),rooms[r.plan[r.room]].name)
      set(el('.floor small'),r.endless?'轮'+(r.cycle+1)+' '+(r.room+1)+'/'+SLOTS:r.room+1+' / '+SLOTS)
      set(el('.coins b'),String(r.gold))
      set(el('.hero-info strong'),hero.name)
      set(el('.hero-info em'),hero.shield?'护盾 '+hero.shield:'')
      fill(el('#hp'),hero)
      el('.boss-info').hidden=!boss
      if(boss){
        fill(el('#boss-hp'),boss)
        set(el('.boss-info strong'),boss.name)
        set(el('.boss-info em'),r.bossPhase===1?'阶段 I':'狂暴 II')
      }
      if(barClass!==r.classId){
        barClass=r.classId
        for(const [i,slot] of skillBars.entries()){
          const sk=skillsFor(r.classId)[i]
          slot.innerHTML=icon(sk.icon)+'<i></i><kbd>'+(i+1)+'</kbd><b></b>'
          slot.title=sk.name+' · '+sk.description
          slot.setAttribute('aria-label',sk.name+' · '+sk.description)
        }
      }
      for(const [i,slot] of skillBars.entries()){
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
      set(el('.embark span'),ready?'开始冒险':'继续冒险')
      const key=[r.phase,s.panel,s.low,r.seed,r.room,r.classId,r.rule,r.endless,r.cycle,r.outfit,r.affix,s.sound,s.conflict,r.phase==='shop'&&r.shop?r.gold+':'+r.shop.map(o=>+o.sold).join(''):''].join(':')
      if(force||old!==key){
        old=key
        overlay.innerHTML=screen(s)
        overlay.hidden=!overlay.firstElementChild
        for(const x of hud.querySelectorAll<HTMLElement>('header,footer,.hero-info,.embark'))x.inert=!overlay.hidden
        if(!overlay.hidden)overlay.querySelector<HTMLElement>('button')?.focus({preventScroll:true})
        else if(justClosed&&previousFocus?.isConnected){previousFocus.focus({preventScroll:true});previousFocus=null}
      }
    }
  }
}
