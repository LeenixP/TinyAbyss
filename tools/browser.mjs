import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const visual=process.argv.includes('--visual')
const url=pathToFileURL('dist/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const page=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:480,height:540}})
page.setDefaultTimeout(8000)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
page.on('request',r=>{if(!r.url().startsWith(url))errors.push('外部请求 '+r.url().slice(0,100))})
const node=id=>page.locator('[data-action="'+id+'"]').first()
const click=id=>node(id).click()
const visit=async query=>{
  await page.goto(url+query)
  assert.deepEqual(errors,[])
  await page.waitForSelector('body[data-ready] canvas')
  assert(await page.evaluate(()=>!!document.querySelector('canvas').getContext('webgl2')))
}
const step=n=>page.evaluate(n=>{preview.advance(n);return preview.read()},n)
/** 商店策略与模拟测试一致：强化优先，生命不足六成买药剂，空词条槽买词条，然后离开。 */
async function shopUI(){
  const buy=async(kind,when)=>{
    const x=await page.evaluate(()=>preview.read())
    const i=x.shop.findIndex(o=>o.kind===kind)
    if(i<0||!when(x))return
    const b=page.locator('[data-action="shop-buy-'+i+'"]')
    if(!(await b.evaluate(el=>el.querySelector('.price').classList.contains('off'))))await b.click()
  }
  await buy('upgrade',()=>true)
  await buy('heal',x=>x.actors[0].hp<=x.actors[0].maxHp*0.6)
  await buy('affix',x=>!x.affix)
  await click('shop-leave')
}
async function reach(frames){
  let x=await step(frames)
  for(let guard=0;guard<60;guard++){
    if(x.phase==='battle'){ x=await step(frames); continue }
    if(x.phase==='shop')await shopUI()
    else if(x.phase==='event')await click('event-skip')
    else break
    x=await page.evaluate(()=>preview.read())
  }
  return x
}
async function inspectOn(target,name){
  await target.mouse.move(1,1)
  await target.waitForTimeout(220)
  const layout=await target.evaluate(()=>{
    const failures=[]
    for(const el of document.querySelectorAll('main,canvas,header,footer,button,.panel,.meter,.studio select')){
      const r=el.getBoundingClientRect()
      if(!r.width||!r.height)continue
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)failures.push(el.className||el.tagName)
    }
    if(scrollX||scrollY)failures.push('文档滚动')
    return failures
  })
  assert.deepEqual(layout,[],name+' 超出视口 '+layout.join(','))
  if(visual)await target.screenshot({path:'screenshots/'+name+'.png',animations:'disabled'})
  assert.deepEqual(errors,[])
}
const inspect=name=>inspectOn(page,name)
async function viewAudit(){
  const baseline=JSON.parse(await readFile('tests/fixtures/view-baseline.json','utf8'))
  await visit('?capture&seed=2')
  await click('start')
  let last=0
  for(const sample of baseline.frames){
    const state=await step(sample.frame-last);last=sample.frame
    const slim={time:state.time,rng:state.rng,room:state.room,kills:state.kills,gold:state.gold,actors:state.actors.map(a=>({id:a.id,hp:a.hp,shield:a.shield,x:a.x,z:a.z,chill:a.chill,action:a.action,progress:a.progress,cooldown:a.cooldown,motion:a.motion}))}
    assert.deepEqual(slim,sample.state,'视图基准模拟状态 '+sample.frame)
    const bars=await page.evaluate(()=>[...document.querySelectorAll('.vital')].filter(b=>!b.hidden).map(b=>{const r=b.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom}}))
    assert.equal(bars.length,sample.bars.length,'血条数量 '+sample.frame)
    assert.deepEqual(bars.map(b=>({cx:Math.round((b.left+b.right)/2),cy:Math.round((b.top+b.bottom)/2)})),sample.bars.map(b=>({cx:b.cx,cy:b.cy})),'血条中心 '+sample.frame)
    for(let i=0;i<bars.length;i++)for(let j=i+1;j<bars.length;j++){
      const a=bars[i],b=bars[j]
      assert.ok(!(a.left<b.right+2&&b.left<a.right+2&&a.top<b.bottom+2&&b.top<a.bottom+2),'第 '+sample.frame+' 帧血条叠压 '+i+'/'+j)
    }
    const layering=await page.evaluate(()=>{const v=document.querySelector('.vital:not([hidden])');const f=document.querySelector('.float');return v&&f?Number(getComputedStyle(v).zIndex)>Number(getComputedStyle(f).zIndex):true})
    assert.ok(layering,'第 '+sample.frame+' 帧血条应压在飘字之上')
    if(visual)await page.screenshot({path:'screenshots/view-01-'+sample.frame+'.png',clip:{x:110,y:120,width:280,height:260},animations:'disabled'})
  }
  console.log('近战遮挡基准 · 142/204/434 帧模拟状态一致、血条不叠压')
}

async function realClock(){
  await visit('')
  await click('auto')
  await click('start')
  await page.keyboard.press('2')
  await page.waitForFunction(()=>document.querySelector('[data-action=skill-1] b').textContent)
  await page.keyboard.press('Space')
  await click('speed')
  const progress=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run)
  const before=await progress()
  assert(before.time>0&&!before.auto)
  await page.waitForTimeout(320)
  await click('settings')
  await click('quality')
  assert.deepEqual(await progress(),before)
  assert.equal(await page.locator('canvas').getAttribute('width'),'480')
  const [download]=await Promise.all([page.waitForEvent('download'),click('export')])
  const json=await readFile(await download.path(),'utf8')
  assert.deepEqual(JSON.parse(json),before)
  await page.reload()
  await node('start').waitFor()
  assert.equal(await node('start').innerText(),'继续冒险')
  assert.equal(await node('speed').innerText(),'2×')
  assert.deepEqual(await progress(),before)
  await click('pause')
  await page.waitForTimeout(420)
  await click('settings')
  assert((await progress()).time>before.time)
  const upload=async data=>{
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('import')])
    await chooser.setFiles({name:'tiny.json',mimeType:'application/json',buffer:Buffer.from(data)})
  }
  await upload('{"version":999}')
  await page.getByText(/无效存档/).waitFor()
  assert.equal(await node('accept').count(),0)
  await upload(json)
  await click('accept')
  assert.deepEqual(await progress(),before)
  await click('pack')
  await page.locator('.item').first().waitFor()
  await page.keyboard.press('Escape')
  console.log('正常入口 · 实时时钟、手动施法、暂停、倍速、低占用、刷新、导出和导入通过')
}

async function route(){
  await visit('?capture&seed=2')
  await inspect('01-crypt')
  await page.setViewportSize({width:320,height:360})
  await inspect('02-small')
  await page.setViewportSize({width:960,height:1080})
  await inspect('03-diorama')
  await page.setViewportSize({width:480,height:540})
  await click('start')
  const chain=await step(24)
  assert(chain.actors.filter(a=>a.hp<a.maxHp).length===3)
  await inspect('04-lightning')
  const budget=await page.evaluate(()=>preview.info())
  assert(budget.triangles>5000&&budget.triangles<100000&&budget.calls<300)
  await click('pause')
  assert.deepEqual(await step(120),chain)
  await click('pause')
  await step(50)
  await inspect('04-slash')
  for(let i=0;i<3;i++){
    const pick=await reach(3600)
    assert.equal(pick.phase,'choice')
    assert.equal(pick.choices.length,3)
    if(!i)await inspect('05-choice')
    await click('pick-0')
    if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
    if(i===1)await inspect('06-vault')
  }
  await inspect('07-forge')
  // 推进到首领的第一次重击预警（蓄力或锥形），再推进到命中之后；首领与时序按种子变化。
  const heavy=['slam','cone']
  let warning=await step(1),guard=0
  while(guard++<300&&!heavy.includes(warning.actors[1].action))warning=await step(4)
  assert.ok(heavy.includes(warning.actors[1].action),'首领应进入重击预警')
  await step(20)
  await inspect('08-warning')
  guard=0
  while(guard++<200&&heavy.includes((await step(2)).actors[1].action)){}
  await step(4)
  await inspect('09-impact')
  const won=await reach(3600)
  assert.equal(won.phase,'won')
  assert.equal(won.bossPhase,2)
  await inspect('10-victory')
  await click('same')
  const retry=await step(1)
  assert.equal(retry.seed,2);assert.equal(retry.room,0);assert.equal(retry.phase,'battle')
  await visit('?capture&seed=1')
  await click('start')
  for(let i=0;i<3;i++){assert.equal((await reach(3600)).phase,'choice');await click('pick-0')}
  assert.equal((await reach(3600)).phase,'lost')
  await inspect('11-defeat')
  await click('fresh')
  const fresh=await step(1)
  assert.equal(fresh.phase,'ready')
  assert.equal(fresh.classId,'knight')
  await click('start')
  assert.equal((await step(1)).phase,'battle')
  console.log('固定种子 · 2 通关、1 战败、重开及三档视口通过 · 雷击帧 '+budget.calls+' 次绘制 / '+budget.triangles+' 三角面')
}
async function classSelect(){
  await visit('?capture&seed=2')
  assert.equal(await page.locator('.class-row').isVisible(), true)
  assert.equal(await page.locator('[data-action^="class-"]').count(), 2)
  assert.equal((await step(1)).classId, 'knight')
  await click('class-priest')
  const picked=await step(1)
  assert.equal(picked.classId, 'priest')
  assert.equal(picked.seed, 2)
  assert.equal(picked.actors[0].name, '星辉祭司')
  assert.ok((await page.locator('[data-action="skill-0"]').getAttribute('aria-label')).includes('霜爆'))
  await inspect('13-priest')
  await click('start')
  assert.equal((await step(1)).phase, 'battle')
  for(let i=0;i<3;i++){ const x=await reach(3600); assert.equal(x.phase, 'choice'); await click('pick-0') }
  assert.equal((await reach(3600)).phase, 'won')
  await click('fresh')
  const fresh=await step(1)
  assert.equal(fresh.phase, 'ready'); assert.equal(fresh.classId, 'priest')
  await page.reload(); await page.waitForSelector('body[data-ready] canvas')
  assert.equal((await step(1)).classId, 'knight')
  console.log('职业选择 · 星辉祭司栏位与装束切换、自动通关通过')
}
async function affixUI(){
  await visit('?capture&seed=2')
  await click('pack')
  await page.locator('.affix-chip').first().waitFor()
  assert.equal(await page.locator('.affix-chip').count(), 5)
  await click('affix-edge')
  let st=await step(1)
  assert.equal(st.affix, 'edge'); assert.equal(st.actors[0].atk, 16)
  await inspect('14-affix')
  await click('affix-keen')
  st=await step(1)
  assert.equal(st.affix, 'keen'); assert.equal(st.actors[0].atk, 14)
  assert.ok(Math.abs(st.actors[0].crit - 0.2) < 1e-9)
  await click('affix-edge')
  st=await step(1); assert.equal(st.affix, 'edge'); assert.equal(st.actors[0].crit, 0.12)
  await page.keyboard.press('Escape')
  console.log('武器词条 · 预览与实战一致、单槽替换不叠加通过')
}
async function keyboardUI(){
  await visit('?capture&seed=2')
  await click('settings')
  await page.locator('.panel').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'settings')

  await page.locator('.hero-info').focus()
  await page.keyboard.press('Enter')
  await page.locator('.panel').waitFor()
  await page.keyboard.press('Escape')
  assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('hero-info')))

  await click('start')
  assert.equal((await reach(3600)).phase, 'choice')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'pick-0')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'pick-1')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'pick-2')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'pick-0')
  await page.keyboard.press('Enter')
  let st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'shop'); assert.equal(st.room,0); assert.equal(st.upgrades.length,1)
  // 商店同样支持键盘：方向键移动，回车购买且只买一次，Esc 离开。
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'shop-buy-0')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'shop-buy-1')
  const gold=st.gold
  await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'shop'); assert.equal(st.upgrades.length,2); assert.equal(st.gold,gold-30)
  await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.upgrades.length,2)
  await page.keyboard.press('Escape')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'battle'); assert.equal(st.room,1)
  console.log('键盘选卡 · 方向键移动、回车只领取一次、商店键盘购买与 Esc 离开、关闭面板焦点回到触发按钮通过')
}
async function conflictUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const a=await ctx.newPage(), b=await ctx.newPage()
  for(const p of [a,b])p.setDefaultTimeout(8000)
  const errs=[]; for(const p of [a,b])p.on('pageerror',e=>errs.push(e.message))
  await a.goto(url); await a.waitForSelector('body[data-ready] canvas')
  await a.locator('[data-action="auto"]').click()
  const snapshot=await a.evaluate(()=>localStorage.getItem('tiny-abyss.v1'))
  await b.goto(url); await b.waitForSelector('body[data-ready] canvas')
  await b.locator('[data-action="auto"]').click()
  const afterB=await b.evaluate(()=>localStorage.getItem('tiny-abyss.v1'))
  assert.notEqual(afterB, snapshot)
  await a.locator('[data-action="auto"]').click()
  await a.getByText('存档冲突').waitFor()
  assert.equal(await a.evaluate(()=>localStorage.getItem('tiny-abyss.v1')),afterB)
  const [download]=await Promise.all([a.waitForEvent('download'),a.locator('[data-action="export"]').click()])
  const copy=JSON.parse(await readFile(await download.path(),'utf8'))
  assert.equal(copy.seed,JSON.parse(snapshot).run.seed)
  assert.equal(copy.auto,true)
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('多窗口存档 · 旧窗口检出冲突、不覆盖并可导出副本通过')
}
async function storageBlocked(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs=[]; p.on('pageerror',e=>errs.push(e.message))
  await p.addInitScript(()=>{Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new Error('storage blocked')}})})
  await p.goto(url); await p.waitForSelector('body[data-ready] canvas')
  assert.ok((await p.locator('.toast').innerText()).includes('自动存档不可用'))
  await p.locator('[data-action="start"]').first().click()
  await p.locator('[data-action="settings"]').click()
  await p.getByText('浏览器存储不可用').waitFor()
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('存储被禁 · 页面可玩、提示手动导出通过')
}
async function metaUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage(); p.setDefaultTimeout(10000)
  const errs=[]; p.on('pageerror',e=>errs.push(e.message))
  const act=id=>p.locator('[data-action="'+id+'"]').first().click()
  await p.goto(url); await p.waitForSelector('body[data-ready] canvas')
  // 首次击杀写入独立版本键的图鉴档案。
  await act('speed')
  await act('start')
  await p.waitForFunction(()=>{const a=localStorage.getItem('tiny-abyss.archive.v1');return a&&JSON.parse(a).kills.length>0},null,{timeout:30000})
  const archive=await p.evaluate(()=>localStorage.getItem('tiny-abyss.archive.v1'))
  const data=JSON.parse(archive)
  assert.equal(data.version,1); assert.ok(data.kills.length>0)
  assert.equal(data.wins,0); assert.deepEqual(data.outfits,[]); assert.deepEqual(data.achievements,[])
  assert.ok(await p.evaluate(()=>!!localStorage.getItem('tiny-abyss.v1')))
  await act('pause')
  await act('settings')
  await p.locator('[data-action="codex"]').click()
  await p.waitForSelector('.codex-list')
  assert.ok((await p.locator('.codex-entry.found').count())>=1)
  assert.ok((await p.locator('.codex-entry.locked').count())>=1)
  await inspectOn(p,'20-codex')
  // 导入当前本局存档：导入的击杀不写入/覆盖档案。
  const sentinel=JSON.stringify({version:1,kills:['forge'],wins:0,outfits:[],achievements:[]})
  await p.evaluate(v=>localStorage.setItem('tiny-abyss.archive.v1',v),sentinel)
  const runJson=await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('tiny-abyss.v1')).run))
  await p.locator('[data-action="settings"]').last().click()
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.locator('[data-action="import"]').click()])
  await chooser.setFiles({name:'tiny.json',mimeType:'application/json',buffer:Buffer.from(runJson)})
  await p.locator('[data-action="accept"]').click()
  assert.equal(await p.evaluate(()=>localStorage.getItem('tiny-abyss.archive.v1')),sentinel)
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('独立图鉴档案 · 首次击杀入独立键、图鉴面板与导入不覆盖档案通过')
}
async function eventUI(){
  await visit('?capture&seed=1')
  await click('start')
  assert.equal((await reach(3600)).phase,'choice')
  await click('pick-0')
  if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
  const before=await step(3600)
  assert.equal(before.phase,'event'); assert.equal(before.event,'spring')
  await inspect('16-event')
  await click('event-buy')
  let after=await page.evaluate(()=>preview.read())
  assert.equal(after.phase,'choice'); assert.equal(after.gold, before.gold-15)
  assert.equal(after.actors[0].hp, Math.min(after.actors[0].maxHp, before.actors[0].hp+40))
  await visit('?capture&seed=1'); await click('start'); await reach(3600); await click('pick-0')
  if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
  assert.equal((await step(3600)).phase,'event')
  await click('event-skip')
  after=await page.evaluate(()=>preview.read())
  assert.equal(after.phase,'choice'); assert.equal(after.event,null); assert.equal(after.choices.length,3)
  console.log('随机泉水 · 事件阶段、购买回血与跳过通过')
}
async function endlessUI(){
  // 种子 3 自动选首项并按策略购物可稳定完成多轮无尽循环。
  await visit('?capture&seed=3')
  await click('settings')
  await page.locator('[data-action="endless"]').click()
  let r=await page.evaluate(()=>preview.read())
  assert.equal(r.endless,true); assert.equal(r.cycle,0)
  assert.ok((await page.locator('[data-action="endless"]').innerText()).includes('无尽'))
  await page.waitForTimeout(2550)
  await inspect('24-endless-ready')
  await page.locator('[data-action="close"]').last().click()
  await click('start')
  assert.equal(await page.locator('.floor small').innerText(),'轮1 1/4')
  for(let i=0;i<3;i++){const c=await reach(3600);assert.equal(c.phase,'choice');await click('pick-0')}
  const fin=await reach(3600)
  assert.equal(fin.phase,'choice'); assert.equal(fin.room,3); assert.equal(fin.cycle,0); assert.equal(fin.endless,true)
  await inspect('24-endless-choice')
  await click('pick-0')
  r=await page.evaluate(()=>preview.read())
  if(r.phase==='shop'){ await click('shop-leave'); r=await page.evaluate(()=>preview.read()) }
  assert.equal(r.phase,'battle'); assert.equal(r.room,0); assert.equal(r.cycle,1); assert.equal(r.endless,true)
  await step(20)
  assert.equal(await page.locator('.floor small').innerText(),'轮2 1/4')
  await inspect('25-endless-cycle2')
  console.log('无尽模式 · 开局切换、四房循环与轮次续战通过')
}
async function shopPanel(){
  await visit('?capture&seed=2')
  await click('start')
  assert.equal((await reach(3600)).phase,'choice')
  await click('pick-0')
  let r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'shop'); assert.deepEqual(r.shop.map(o=>o.kind),['heal','upgrade','affix'])
  const text=await page.locator('.panel').innerText()
  assert.ok(text.includes('行脚商') && text.includes('离开商店') && text.includes('余烬药剂'))
  await inspect('26-shop')
  // 买强化：扣金币、进入强化列表、同一件不能买两次。
  const i=r.shop.findIndex(o=>o.kind==='upgrade'), before=r.gold, n=r.upgrades.length
  if(before>=r.shop[i].cost){
    await click('shop-buy-'+i)
    r=await page.evaluate(()=>preview.read())
    assert.equal(r.gold,before-r.shop[i].cost); assert.equal(r.upgrades.length,n+1); assert.equal(r.shop[i].sold,true)
    assert.ok((await page.locator('[data-action="shop-buy-'+i+'"]').innerText()).includes('已售出'))
    await click('shop-buy-'+i)
    assert.deepEqual(await page.evaluate(()=>preview.read()),r)
  }
  // Esc 离开商店进入下一房。
  await page.keyboard.press('Escape')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.room,1); assert.equal(r.shop,null)
  console.log('关间商店 · 货架、购买、限购与离开通过')
}
async function ruleUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs=[]; p.on('pageerror',e=>errs.push(e.message))
  const run=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run)
  await p.goto(url); await p.waitForSelector('body[data-ready] canvas')
  await p.locator('[data-action="settings"]').click()
  await p.locator('[data-action="rule"]').waitFor()
  await p.locator('[data-action="rule"]').click()
  let st=await run(); assert.equal(st.rule,'hard')
  // 房间计划按种子变化，首只怪物的数值不固定：切回标准规则读取实际值，再切回困难规则。
  await p.locator('[data-action="rule"]').click()
  const normalFirst=(await run()).actors[1]
  await p.locator('[data-action="rule"]').click()
  st=await run(); assert.equal(st.rule,'hard')
  assert.ok((await p.locator('[data-action="rule"]').innerText()).includes('困难'))
  await p.waitForTimeout(2550)
  await inspectOn(p,'23-hard-rule')
  await p.locator('[data-action="close"]').last().click()
  await p.locator('[data-action="start"]').first().click()
  await p.waitForTimeout(140)
  st=await run(); assert.equal(st.rule,'hard')
  assert.equal(st.actors[1].maxHp,Math.round(normalFirst.maxHp*1.04)); assert.equal(st.actors[1].atk,Math.round(normalFirst.atk*1.04))
  await p.reload(); await p.waitForSelector('body[data-ready] canvas')
  assert.equal((await run()).rule,'hard')
  await p.locator('[data-action="settings"]').click()
  assert.equal(await p.locator('[data-action="rule"]').count(),0)
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('单档困难规则 · 开局切换、敌人派生数值与存档恢复通过')
}
async function outfitUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs=[]; p.on('pageerror',e=>errs.push(e.message))
  await p.goto(url); await p.waitForSelector('body[data-ready] canvas')
  // 未解锁时开局不显示额外外观选项。
  assert.equal(await p.locator('.outfit-row').isVisible(),false)
  await p.evaluate(()=>localStorage.setItem('tiny-abyss.archive.v1',JSON.stringify({version:1,kills:['bones'],wins:1,outfits:['frostblue'],achievements:['first-win']})))
  await p.reload(); await p.waitForSelector('body[data-ready] canvas')
  assert.equal(await p.locator('.outfit-row').isVisible(),true)
  assert.equal(await p.locator('[data-action="outfit-frostblue"]').count(),1)
  await p.locator('[data-action="outfit-frostblue"]').click()
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run.outfit),'frostblue')
  await inspectOn(p,'21-outfit')
  await p.locator('[data-action="start"]').first().click()
  await p.waitForTimeout(180)
  assert.equal(await p.locator('.outfit-row').isVisible(),false)
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run.outfit),'frostblue')
  await inspectOn(p,'22-outfit-battle')
  await p.locator('[data-action="settings"]').click()
  await p.locator('[data-action="codex"]').click()
  await p.locator('.panel').waitFor()
  const text=await p.locator('.panel').innerText()
  assert.ok(text.includes('首胜') && text.includes('霜蓝誓约') && text.includes('已解锁') && text.includes('无尽最远') && text.includes('淬火') && text.includes('未解锁'))
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('首胜成就与外观 · 解锁档案展示、开局装备霜蓝誓约与实战持久化通过')
}
async function frostguardUI(){
  // 工坊：锻王关节 + 冰晶装束与锥形预警预览。
  await visit('?studio')
  await page.locator('#hold').click()
  await page.getByLabel('模型').selectOption('boss')
  await page.getByLabel('装束').selectOption('冰晶守卫')
  await page.getByLabel('动作').selectOption('cast')
  await page.getByLabel('特效').selectOption('warning')
  await page.locator('#emit').click()
  await page.waitForTimeout(140)
  await inspect('17-frostguard-studio')
  // 战斗：capture 试装入口单挑冰晶守卫，捕捉锥形预警与命中。
  await visit('?capture&seed=2&trial=frostguard')
  await click('auto')
  await click('start')
  let st=await step(1)
  assert.equal(st.actors[1].name,'冰晶守卫')
  let guard=0
  while(guard++<800&&st.phase==='battle'&&st.actors[1].hp>0&&st.actors[1].action!=='cone')st=await step(4)
  assert.equal(st.actors[1].action,'cone')
  st=await step(22)
  await inspect('18-cone-warning')
  const hpBefore=st.actors[0].hp
  st=await step(32)
  await inspect('19-cone-impact')
  assert.ok(st.actors[0].hp<hpBefore,'锥形吐息应命中扇内英雄')
  assert.ok(st.actors[1].hp>0)
  console.log('冰晶守卫 · 工坊装束与锥形预警、战斗命中通过')
}
async function workshop(){
  await visit('?studio')
  await page.locator('#hold').click()
  await page.getByLabel('装束').selectOption('星辉祭司')
  await page.getByLabel('场景').selectOption('oath')
  await page.getByLabel('动作').selectOption('cast')
  await page.getByLabel('转向').fill('65')
  await page.getByLabel('进度').fill('450')
  await inspect('12-studio')
  const sceneSelect=page.getByLabel('场景')
  assert.ok((await sceneSelect.locator('option').allTextContents()).includes('废弃庭院'))
  await sceneSelect.selectOption('courtyard')
  await inspect('15-courtyard')
  await sceneSelect.selectOption('oath')
  const select=page.getByLabel('特效')
  for(const id of await select.locator('option').allTextContents()){
    await select.selectOption(id)
    await page.locator('#emit').click()
  }
  await page.waitForTimeout(350)
  assert.deepEqual(errors,[])
}
try{
  if(visual)await mkdir('screenshots',{recursive:true})
  if(!visual)await realClock()
  await viewAudit()
  await route()
  await classSelect()
  await affixUI()
  await keyboardUI()
  await conflictUI()
  await storageBlocked()
  await metaUI()
  await ruleUI()
  await endlessUI()
  await outfitUI()
  await eventUI()
  await shopPanel()
  await frostguardUI()
  await workshop()
  console.log('Chrome '+browser.version()+' · file:// 断网 · 工坊全特效无异常'+(visual?' · 已写入 screenshots/':''))
} catch(error){
  if(errors.length)console.error(errors)
  console.error('失败位置',page.url(),(await page.locator('body').innerText()).slice(0,260))
  throw error
} finally {await browser.close()}
