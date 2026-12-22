import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const visual=process.argv.includes('--visual')
const screenshots=process.env.TINY_ABYSS_SCREENSHOTS||'.tmp/visual'
const url=pathToFileURL('dist/legacy/index.html').href
// Linux 无显卡的 CI 显式选用 Mesa lavapipe。保留 Chrome 默认的文件访问和 Web 安全限制。
const mesa=process.platform==='linux' && process.env.TINY_ABYSS_MESA==='1'
const browser=await chromium.launch({channel:'chrome',headless:true,
  executablePath:process.env.TINY_ABYSS_CHROME,
  args:mesa?['--enable-gpu','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface','--ignore-gpu-blocklist']:[],
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const page=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:480,height:540}})
// 软件渲染在逐帧推进后可能仍有积压的绘制命令，只放宽驱动等待，保留真实时钟断言。
page.setDefaultTimeout(mesa?60000:8000)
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
  if(visual)await target.screenshot({path:screenshots+'/'+name+'.png',animations:'disabled'})
  assert.deepEqual(errors,[])
}
const inspect=name=>inspectOn(page,name)
/** 轮末休整面板内容较长，允许在面板内部滚动；不允许页面、面板或其按钮横向溢出/越出视口。 */
async function inspectCamp(name){
  await page.mouse.move(1,1)
  await page.waitForTimeout(160)
  const layout=await page.evaluate(()=>{
    const failures=[]
    if(scrollX||scrollY)failures.push('文档滚动')
    const panel=document.querySelector('.panel')
    if(!panel)return ['无面板']
    const r=panel.getBoundingClientRect()
    if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)failures.push('面板越出视口')
    if(panel.scrollWidth>panel.clientWidth+1)failures.push('面板横向溢出 '+panel.scrollWidth+'/'+panel.clientWidth)
    if(panel.scrollHeight<=panel.clientHeight)failures.push('面板不可滚动')
    for(const b of panel.querySelectorAll('button')){
      const q=b.getBoundingClientRect()
      if(q.width>panel.clientWidth+1)failures.push('按钮宽于面板 '+(b.dataset.action||b.textContent.trim().slice(0,8)))
    }
    for(const el of document.querySelectorAll('main,canvas,header,footer')){
      const q=el.getBoundingClientRect()
      if(q.width&&q.height&&(q.left<-.5||q.top<-.5||q.right>innerWidth+.5||q.bottom>innerHeight+.5))failures.push(el.className||el.tagName)
    }
    return failures
  })
  assert.deepEqual(layout,[],name+' 布局越界 '+layout.join(','))
  if(visual)await page.screenshot({path:screenshots+'/'+name+'.png',animations:'disabled'})
  assert.deepEqual(errors,[])
}
async function scrollCampBottom(){
  await page.evaluate(()=>{const p=document.querySelector('.panel');if(p)p.scrollTop=p.scrollHeight})
  await page.waitForTimeout(120)
}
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
    if(visual)await page.screenshot({path:screenshots+'/view-01-'+sample.frame+'.png',clip:{x:110,y:120,width:280,height:260},animations:'disabled'})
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
  // E14 规则重采样：种子 6 首项+商店策略可通关，种子 4 首项策略在锻王二阶段战败。
  await visit('?capture&seed=6')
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
  assert.equal(retry.seed,6);assert.equal(retry.room,0);assert.equal(retry.phase,'battle')
  await visit('?capture&seed=4')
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
  console.log('固定种子 · 6 通关、4 战败、重开及三档视口通过 · 雷击帧 '+budget.calls+' 次绘制 / '+budget.triangles+' 三角面')
}
async function classSelect(){
  await visit('?capture&seed=6')
  assert.equal(await page.locator('.class-row').isVisible(), true)
  assert.equal(await page.locator('[data-action^="class-"]').count(), 2)
  assert.equal((await step(1)).classId, 'knight')
  await click('class-priest')
  const picked=await step(1)
  assert.equal(picked.classId, 'priest')
  assert.equal(picked.seed, 6)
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
  await visit('?capture&seed=6')
  await click('pack')
  await page.locator('.affix-chip').first().waitFor()
  assert.equal(await page.locator('.affix-chip').count(), 5)
  // 准备阶段背包只读预览，没有免费换装按钮。
  assert.equal(await page.locator('[data-action^="affix-"]').count(), 0)
  assert.ok((await page.locator('.affix-list').innerText()).includes('防御 +1'))
  await page.keyboard.press('Escape')
  // 走正常流程在第一间商店用 36 金购买守御铭文。
  await click('start')
  assert.equal((await reach(3600)).phase, 'choice')
  await click('pick-0')
  let r = await page.evaluate(()=>preview.read())
  assert.equal(r.phase, 'shop')
  const ai = r.shop.findIndex(o=>o.kind === 'affix')
  assert.equal(r.shop[ai].id, 'ward'); assert.equal(r.shop[ai].cost, 36)
  const gold = r.gold, beforeDef = r.actors[0].def, beforeMax = r.actors[0].maxHp
  await click('shop-buy-'+ai)
  r = await page.evaluate(()=>preview.read())
  assert.equal(r.affix, 'ward'); assert.equal(r.gold, gold-36)
  assert.equal(r.actors[0].def, beforeDef+1); assert.equal(r.actors[0].maxHp, beforeMax+10)
  await page.keyboard.press('Escape')
  // 战斗与暂停中同样只读；守御转锋刃显式显示负差值并完整换行。
  await click('pause')
  await click('pack')
  await page.locator('.affix-chip').first().waitFor()
  await inspect('14-affix')
  const text = await page.locator('.affix-list').innerText()
  assert.ok(text.includes('守御铭文') && text.includes('当前装备'))
  assert.ok(text.includes('攻击 +2') && text.includes('防御 -1') && text.includes('生命 -10'))
  assert.equal(await page.locator('[data-action^="affix-"]').count(), 0)
  await page.setViewportSize({width:320,height:360})
  await page.waitForTimeout(180)
  const fit = await page.evaluate(()=>{const p=document.querySelector('.panel');return {sw:p.scrollWidth,cw:p.clientWidth,doc:document.documentElement.scrollWidth,win:innerWidth}})
  assert.ok(fit.sw <= fit.cw + 1, '320 宽背包不应横向滚动 '+JSON.stringify(fit))
  assert.ok(fit.doc <= fit.win, '文档不应横向滚动')
  await inspect('14-affix-320')
  await page.setViewportSize({width:480,height:540})
  await page.keyboard.press('Escape')
  console.log('武器词条 · 仅行脚商购买、显式差值、320 宽不横滚、准备/战斗/暂停不可白拿通过')
}
async function keyboardUI(){
  await visit('?capture&seed=6')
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
  // 首店只卖恢复与词条：方向键移到词条，回车只买一次，连按不会重复扣款，Esc 离开。
  assert.deepEqual(st.shop.map(o=>o.kind),['heal','affix'])
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'shop-buy-0')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')), 'shop-buy-1')
  const gold=st.gold
  await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'shop'); assert.equal(st.upgrades.length,1); assert.equal(st.affix!==null,true); assert.equal(st.gold,gold-36)
  assert.equal(st.shop[1].sold,true)
  await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.affix!==null,true); assert.equal(st.gold,gold-36)
  await page.keyboard.press('Escape')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'battle'); assert.equal(st.room,1)
  console.log('键盘选卡 · 方向键移动、回车只领取一次、首店键盘购买与连按不重复扣款、Esc 离开通过')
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
async function recoveryUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:320,height:360}})
  const p=await ctx.newPage(), key='tiny-abyss.v1', errs=[]
  p.on('pageerror',e=>errs.push(e.message))
  p.setDefaultTimeout(8000)
  const act=id=>p.locator('[data-action="'+id+'"]').first().click()
  const read=()=>p.evaluate(k=>localStorage.getItem(k),key)
  try{
    // 先由真实预览生成一份可导入的局。仅在独立浏览器上下文中模拟存档损坏。
    await p.goto(url+'?capture&seed=129')
    await act('start')
    const copy=await p.evaluate(()=>{preview.advance(48);return preview.read()})
    for(const raw of ['{',JSON.stringify({run:{version:99},revision:31})]){
      await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw])
      await p.goto(url)
      await act('settings')
      assert.equal(await read(),raw)
      if(raw==='{'){
        await act('restart')
        await act('fresh')
        assert.equal(JSON.parse(await read()).run.phase,'ready')
      }else{
        const [chooser]=await Promise.all([p.waitForEvent('filechooser'),act('import')])
        await chooser.setFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))})
        assert.equal(await read(),raw)
        await act('accept')
        const stored=JSON.parse(await read())
        assert.equal(stored.revision,32)
        assert.deepEqual(stored.run,copy)
        await p.reload()
        await p.getByText('继续冒险').waitFor()
        assert.deepEqual(JSON.parse(await read()).run,copy)
      }
    }
    assert.deepEqual(errs,[])
  }finally{await ctx.close()}
  console.log('坏档明确确认 · 截断 JSON 重开、未知版本导入、修订号与暂停重载通过')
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
  await p.reload();await p.waitForSelector('body[data-ready] canvas')
  await act('settings')
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).imported),true)
  assert.equal(await p.evaluate(()=>localStorage.getItem('tiny-abyss.archive.v1')),sentinel)
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('独立图鉴档案 · 首次击杀入独立键、图鉴面板与导入不覆盖档案通过')
}
async function eventUI(){
  // E11 新规则：种子 8 清场触发幽泉，但不再单独进入事件页；直接在选卡页预览，商店药剂替换为幽泉。
  await visit('?capture&seed=8')
  await click('start')
  let st=await reach(3600)
  assert.equal(st.phase,'choice'); assert.equal(st.room,0); assert.equal(st.event,null); assert.equal(st.spring,true)
  const choiceText=await page.locator('.panel').innerText()
  assert.ok(choiceText.includes('预计入场')&&choiceText.includes('选后直接走')&&choiceText.includes('进店'))
  assert.equal(await node('choice-visit').getAttribute('aria-pressed'),'true')
  await click('choice-pass')
  st=await page.evaluate(()=>preview.read()); assert.equal(st.visitShop,false)
  assert.equal(await node('choice-pass').getAttribute('aria-pressed'),'true')
  await click('choice-visit')
  st=await page.evaluate(()=>preview.read()); assert.equal(st.visitShop,true)
  await inspect('e11-480-choice-preview')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('e11-320-choice-preview')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  await click('pick-0')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'shop'); assert.equal(st.room,0)
  assert.deepEqual(st.shop.map(o=>o.kind),['heal','affix'])
  assert.equal(st.shop[0].spring,true); assert.equal(st.shop[0].cost,15)
  const shopText=await page.locator('.panel').innerText()
  assert.ok(shopText.includes('幽泉')&&shopText.includes('预计下房入场'))
  await inspect('16-spring-shop')
  const before=st
  await click('shop-buy-0')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.gold,before.gold-15); assert.equal(st.shop[0].sold,true)
  assert.equal(st.actors[0].hp, Math.min(before.actors[0].maxHp, before.actors[0].hp+40))
  // 选后直接走：不打开商店，幽泉也随换房清空。
  await visit('?capture&seed=8'); await click('start'); await reach(3600)
  await click('choice-pass'); await click('pick-0')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'battle'); assert.equal(st.room,1); assert.equal(st.shop,null); assert.equal(st.spring,false)
  console.log('幽泉与选卡页 · 清场直接选卡预览、选后安排切换、幽泉替换药剂与直接走跳过通过')
}
async function endlessUI(){
  // 种子 1 自动选首项并按策略购物：首轮三房走经典三选一，首领后进入 E15 轮末休整营地。
  // 营地内实测休整、换候选、换铭文、收下馈赠、接招安排及离营提交下一轮。
  await visit('?capture&seed=1')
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
  let c=await reach(3600)
  assert.equal(c.phase,'camp'); assert.equal(c.room,3); assert.equal(c.cycle,0); assert.equal(c.endless,true)
  assert.ok(c.camp && c.camp.taken===false && c.camp.candidate==='spark')
  assert.equal(c.upgrades.length,3); assert.ok(!c.upgrades.includes(c.camp.candidate))
  let text=await page.locator('.panel').innerText()
  assert.ok(text.includes('轮末休整') && text.includes('首领馈赠') && text.includes('下轮预告') && text.includes('确认离营'))
  assert.ok(text.includes('第 2 轮') && text.includes('强化 3 / 6'))
  await inspectCamp('e15-480-camp-top')
  await scrollCampBottom()
  await inspectCamp('e15-480-camp-bottom')
  await page.evaluate(()=>{const p=document.querySelector('.panel');if(p)p.scrollTop=0})
  // 320 宽兜底：长面板只允许在面板内竖滚，不横溢、不撑出视口。
  await page.setViewportSize({width:320,height:360}); await page.waitForTimeout(150)
  await inspectCamp('e15-320-camp-top')
  await scrollCampBottom()
  await inspectCamp('e15-320-camp-bottom')
  await page.setViewportSize({width:480,height:540}); await page.waitForTimeout(150)
  await page.evaluate(()=>{const p=document.querySelector('.panel');if(p)p.scrollTop=0})
  // 休整：按面板价扣除 24 金，回血 35 且本轮只能一次。
  let before=await page.evaluate(()=>preview.read())
  await click('camp-heal')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.gold,before.gold-24); assert.equal(r.actors[0].hp,Math.min(before.actors[0].maxHp,before.actors[0].hp+35))
  assert.equal(r.camp.healed,true); assert.ok((await page.locator('.panel').innerText()).includes('本轮已休整'))
  // 换候选：30 金、与当前强化不重复、原候选不再出现；换后仍可收下。
  const oldCandidate=before.camp.candidate
  before=r
  await click('camp-reroll')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.gold,before.gold-30); assert.equal(r.camp.rerolled,true)
  assert.notEqual(r.camp.candidate,oldCandidate); assert.ok(!r.upgrades.includes(r.camp.candidate))
  assert.ok((await page.locator('.panel').innerText()).includes('已换过候选'))
  // 铭文更换：36 金一次，买后旧铭文失效、按钮闭锁。
  before=r
  await click('camp-affix-keen')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.affix,'keen'); assert.equal(r.gold,before.gold-36); assert.equal(r.camp.affixSold,true)
  assert.ok((await page.locator('.panel').innerText()).includes('本轮已在营地换过铭文'))
  // 收下本轮候选，常规强化从 3 件变 4 件，本轮不能再次收取。
  before=r
  await click('camp-take')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.taken,true); assert.equal(r.upgrades.length,4); assert.equal(r.upgrades.at(-1),r.camp.candidate)
  assert.equal(await node('camp-take').count(),0)
  // 下一轮接招安排在轮末即可调整；营地中切换不消耗本场机会。
  if(await node('tactic-second').count()){
    await click('tactic-second')
    r=await page.evaluate(()=>preview.read())
    assert.equal(r.guard.plan,'second'); assert.equal(r.guard.used,false)
  }
  // 离营：单次提交下一轮，自动进入轮次 2 首房。
  const priorPlan=(await page.evaluate(()=>preview.read())).plan.join(',')
  await click('camp-leave')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.room,0); assert.equal(r.cycle,1); assert.equal(r.endless,true)
  assert.equal(r.camp,null); assert.equal(r.endlessCamp,true); assert.notEqual(r.plan.join(','),priorPlan)
  await step(20)
  assert.equal(await page.locator('.floor small').innerText(),'轮2 1/4')
  await inspect('25-endless-cycle2')
  console.log('E15 无尽营地 · 首轮三房、休整/换候选/铭文、收下与离营进入第 2 轮通过')
}

async function stepToBorrow(limit=3000){
  return page.evaluate(limit=>{
    for(let i=0;i<limit;i++){
      preview.advance(1)
      const r=preview.read()
      if(r.borrowUsed)return r
    }
    throw new Error('借招未在 '+limit+' 帧内触发')
  },limit)
}
async function cycleUI(){
  // 种子 1 真实操作链（无造档）：借寒霜回响打完枯泉轮，回营收下候选；再借熔火余震进入护送轮。
  // 覆盖借招/取消与接招互斥、HUD 轮换提示、首次有效普攻触发、护送盾、第二轮营地和轮换预告。
  await visit('?capture&seed=1')
  await click('settings')
  await page.locator('[data-action="endless"]').click()
  await page.waitForTimeout(2550)
  await page.locator('[data-action="close"]').last().click()
  await click('start')
  for(let i=0;i<3;i++){const c=await reach(3600);assert.equal(c.phase,'choice');await click('pick-0')}
  let c=await reach(3600)
  assert.equal(c.phase,'camp'); assert.equal(c.cycle,0); assert.equal(c.room,3); assert.equal(c.camp.borrow,null)
  assert.equal(c.guard.plan,'first')
  let text=await page.locator('.panel').innerText()
  for(const k of ['轮末休整','下轮地脉','枯泉','再下一轮','护送','24 护盾','下轮借招 · 每房一次','寒霜回响','确认离营'])
    assert.ok(text.includes(k),'E16 营地预告缺少 '+k)
  assert.equal(await page.locator('.cycle-bar').isVisible(),false)
  await page.locator('.camp-borrow-sec').scrollIntoViewIfNeeded()
  await inspectCamp('e16-480-camp-borrow')
  // 借招即锁接招：按钮闭锁、仍展示当前预设但不能改；取消后恢复可点。
  await click('camp-borrow-frost')
  let r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.borrow,'frost'); assert.equal(r.guard.plan,'first')
  assert.equal(await page.locator('[data-action="tactic-first"]').isDisabled(),true)
  assert.equal(await page.locator('[data-action="tactic-second"]').isDisabled(),true)
  assert.ok((await page.locator('.panel').innerText()).includes('已借招 · 下轮接招锁定；取消借招可恢复接招'))
  await page.locator('.camp-borrow-sec').scrollIntoViewIfNeeded()
  await inspectCamp('e16-480-camp-borrow-frost')
  await page.setViewportSize({width:320,height:360}); await page.waitForTimeout(150)
  await page.locator('.camp-borrow-sec').scrollIntoViewIfNeeded()
  await inspectCamp('e16-320-camp-borrow-frost')
  await page.setViewportSize({width:480,height:540}); await page.waitForTimeout(150)
  await click('camp-borrow-clear')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.borrow,null)
  assert.equal(await page.locator('[data-action="tactic-second"]').isDisabled(),false)
  await click('tactic-second')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.guard.plan,'second'); assert.equal(r.guard.used,false)
  await click('camp-borrow-frost')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.borrow,'frost'); assert.equal(r.guard.plan,'second')
  assert.equal(await page.locator('[data-action="tactic-second"]').isDisabled(),true)
  // 首轮营地按既定策略休整、换候选、换铭文、收下并离营；借招从离营那一刻才生效。
  let before=r
  await click('camp-heal')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.gold,before.gold-24); assert.equal(r.actors[0].hp,Math.min(r.actors[0].maxHp,before.actors[0].hp+35)); assert.equal(r.camp.healed,true)
  before=r
  await click('camp-reroll')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.gold,before.gold-30); assert.notEqual(r.camp.candidate,before.camp.candidate); assert.equal(r.camp.rerolled,true)
  before=r
  await click('camp-affix-keen')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.affix,'keen'); assert.equal(r.gold,before.gold-36); assert.equal(r.camp.affixSold,true)
  await click('camp-take')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.taken,true); assert.equal(r.upgrades.length,4); assert.equal(r.camp.borrow,'frost')
  await click('camp-leave')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.cycle,1); assert.equal(r.condition,'drought'); assert.equal(r.borrow,'frost'); assert.equal(r.borrowUsed,false)
  assert.equal(r.camp,null); assert.equal(r.room,0)
  let bar=await page.locator('.cycle-bar').innerText()
  assert.ok(bar.includes('地脉 · 枯泉')&&bar.includes('换房恢复 15'),'E16 枯泉 HUD '+bar)
  assert.ok(bar.includes('借招 · 寒霜回响')&&bar.includes('待首击'),'E16 借招 HUD '+bar)
  assert.equal(await page.locator('.floor small').innerText(),'轮2 1/4')
  assert.equal(await page.locator('[data-action="tactic-first"]').count(),0)
  await step(16)
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.borrowUsed,false)
  await inspect('e16-480-drought-ready')
  // 枯泉轮首次有效普攻：寒霜回响追加寒扇；借招锁住接招，营地外不显示接招切换。
  r=await stepToBorrow()
  assert.equal(r.borrowUsed,true); assert.equal(r.borrow,'frost'); assert.equal(r.cycle,1); assert.equal(r.condition,'drought')
  assert.ok((await page.locator('.cycle-bar').innerText()).includes('已触发'))
  await inspect('e16-480-borrow-frost')
  let c1=await reach(3600)
  assert.equal(c1.phase,'camp'); assert.equal(c1.cycle,1); assert.equal(c1.room,3); assert.equal(c1.borrow,null); assert.equal(c1.borrowUsed,false)
  assert.equal(c1.camp.clearedBorrow,'frost'); assert.equal(c1.upgrades.length,4); assert.ok(c1.actors[0].hp>0)
  await click('showcase')
  assert.deepEqual(await step(50),c1)
  await click('report')
  text=await page.locator('.panel').innerText()
  assert.ok(text.includes('下轮地脉')&&text.includes('护送'),'E16 第二营地预告 '+text.slice(0,80))
  await page.evaluate(()=>{const p=document.querySelector('.panel');if(p)p.scrollTop=0})
  await inspectCamp('e16-480-camp1-escort-preview')
  // 第二营地先选留给狂暴，再借熔火余震锁住接招。
  assert.equal(await page.locator('[data-action="tactic-second"]').isDisabled(),false)
  await click('tactic-second')
  r=await page.evaluate(()=>preview.read()); assert.equal(r.guard.plan,'second')
  await click('camp-heal')
  await click('camp-reroll')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.rerolled,true); const gift=r.camp.candidate
  await click('camp-affix-tempo')
  await click('camp-take')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.affix,'tempo'); assert.ok(r.upgrades.includes(gift)); assert.equal(r.upgrades.length,5)
  await click('camp-borrow-hammer')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.camp.borrow,'hammer'); assert.equal(await page.locator('[data-action="tactic-second"]').isDisabled(),true)
  await page.locator('.camp-borrow-sec').scrollIntoViewIfNeeded()
  await inspectCamp('e16-480-camp1-borrow-hammer')
  await click('camp-leave')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.cycle,2); assert.equal(r.condition,'escort'); assert.equal(r.borrow,'hammer'); assert.equal(r.borrowUsed,false); assert.equal(r.room,0)
  assert.equal(await page.locator('.floor small').innerText(),'轮3 1/4')
  bar=await page.locator('.cycle-bar').innerText()
  assert.ok(bar.includes('地脉 · 护送')&&bar.includes('最远敌人护盾 +24'),'E16 护送 HUD '+bar)
  assert.ok(bar.includes('借招 · 熔火余震')&&bar.includes('待首击'),'E16 余震 HUD '+bar)
  const shielded=r.actors.filter(a=>a.shield>0)
  assert.equal(shielded.length,1,'护送普通房应恰有一个护盾目标')
  const far=r.actors.slice(1).filter(a=>a.hp>0).sort((a,b)=>Math.hypot(b.x-r.actors[0].x,b.z-r.actors[0].z)-Math.hypot(a.x-r.actors[0].x,a.z-r.actors[0].z))[0]
  assert.equal(shielded[0].id,far.id,'护送盾应落在最远存活敌人')
  assert.equal(shielded[0].shield,24)
  await step(2)
  r=await page.evaluate(()=>preview.read())
  assert.ok(r.actors.some(a=>a.shield>0),'护送盾入场即应可见')
  await inspect('e16-480-escort-shield')
  // 护送轮首次有效普攻触发熔火余震溅射；本房不再二次触发。
  r=await stepToBorrow()
  assert.equal(r.borrowUsed,true); assert.equal(r.borrow,'hammer'); assert.equal(r.condition,'escort')
  await inspect('e16-480-borrow-hammer')
  const c2=await reach(3600)
  assert.equal(c2.cycle,2); assert.equal(c2.room,3)
  assert.equal(c2.guard.used,false); assert.equal(c2.guard.lock,null)
  if(c2.phase==='camp')assert.equal(c2.camp.clearedBorrow,'hammer')
  else{
    assert.equal(c2.phase,'lost'); assert.equal(c2.camp,null)
    assert.match(await page.locator('.panel').innerText(),/借招已触发/)
    await inspect('e16-480-borrow-lost')
  }
  console.log('E16 轮换地脉 · 借招/取消/接招互斥 · 枯泉→第二营地→护送 · 借招触发、护送盾和轮末状态通过')
}
async function showcaseUI(){
  await visit('?capture&seed=6')
  await click('start')
  for(let i=0;i<3;i++){assert.equal((await reach(3600)).phase,'choice');await click('pick-0')}
  const r=await reach(3600)
  assert.equal(r.phase,'won')
  await click('showcase')
  assert.equal(await page.locator('.overlay .panel').count(),0)
  assert.deepEqual(await step(120),r)
  assert.equal((await page.evaluate(()=>preview.look())).pose,'idle')
  await inspect('e17-480-victory')
  await page.setViewportSize({width:320,height:360})
  await inspect('e17-320-victory')
  await page.keyboard.press('Escape')
  assert.equal(await node('showcase').isVisible(),true)
  assert.deepEqual(await page.evaluate(()=>preview.read()),r)
  await page.setViewportSize({width:480,height:540})
  console.log('E17 胜局桌角展示 · 480/320、仅更新表现时钟、返回战报状态一致通过')
}
async function lanternUI(){
  await visit('?capture&seed=8')
  await click('start')
  assert.equal((await reach(3600)).phase,'choice')
  await click('lantern-chase')
  await inspect('e18-480-lantern-choice')
  await page.setViewportSize({width:320,height:360})
  await inspect('e18-320-lantern-choice')
  await click('choice-pass');await click('pick-0')
  let r=await step(45)
  assert.equal(r.lantern.result,'lit')
  assert.match(await page.locator('.cycle-bar').innerText(),/追灯.*亮灯倒计时/s)
  await inspect('e18-320-lantern-battle')
  await page.setViewportSize({width:480,height:540})
  await inspect('e18-480-lantern-battle')
  r=await reach(3600)
  assert.equal(r.phase,'choice');assert.equal(r.lantern.result,'quenched')
  await click('lantern-reroll')
  const changed=await page.evaluate(()=>preview.read())
  assert.notDeepEqual(changed.choices,r.choices)
  assert.equal(changed.rng,r.rng)
  assert.equal(await node('lantern-reroll').count(),0)
  await inspect('e18-480-lantern-reward')
  console.log('E18 执灯者 · 两种视口实拍、追灯熄灯与一次免费换牌通过')
}
async function shopPanel(){
  await visit('?capture&seed=6')
  await click('start')
  assert.equal((await reach(3600)).phase,'choice')
  await click('pick-0')
  let r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'shop'); assert.deepEqual(r.shop.map(o=>o.kind),['heal','affix'])
  const text=await page.locator('.panel').innerText()
  assert.ok(text.includes('行脚商') && text.includes('离开商店') && text.includes('余烬药剂') && text.includes('预计下房入场'))
  await inspect('26-shop')
  // 词条购买：扣金币、替换当前词条、同一件不能买两次，重复点击无变化。
  const i=r.shop.findIndex(o=>o.kind==='affix'), before=r.gold
  assert.ok(before>=r.shop[i].cost)
  await click('shop-buy-'+i)
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.gold,before-r.shop[i].cost); assert.equal(r.affix,r.shop[i].id); assert.equal(r.shop[i].sold,true)
  assert.ok((await page.locator('[data-action="shop-buy-'+i+'"]').innerText()).includes('已售出'))
  const snap=await page.evaluate(()=>preview.read())
  await click('shop-buy-'+i)
  assert.deepEqual(await page.evaluate(()=>preview.read()),snap)
  // Esc 离开商店进入下一房。
  await page.keyboard.press('Escape')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.room,1); assert.equal(r.shop,null)
  console.log('关间商店 · 首店恢复与词条、预览差额、购买限购与离开通过')
}
async function reserveShopUI(){
  // 种子 2：首房选后直接走到第二房选卡，保留最左未选卡；第二店按首店价 90 挂出预留卡。
  await visit('?capture&seed=2')
  await click('start')
  let c=await reach(3600); assert.equal(c.phase,'choice'); assert.equal(c.room,0)
  const left=c.choices.find((_,i)=>i!==0)
  await click('choice-pass'); await click('pick-0')
  let r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.room,1); assert.equal(r.reserve,left)
  r=await reach(3600)
  assert.equal(r.phase,'choice'); assert.equal(r.room,1); assert.equal(r.reserve,left)
  await click('choice-visit')
  const pick=r.choices.findIndex(id=>id!==left); assert.ok(pick>=0)
  await click('pick-'+pick)
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'shop'); assert.equal(r.reserve,null)
  const up=r.shop.find(o=>o.kind==='upgrade')
  assert.equal(up.id,left); assert.equal(up.cost,90); assert.equal(up.reserved,true)
  const text=await page.locator('.panel').innerText()
  // 金币不足时面板显示差额而非标价；90 金的预留价已由 up.cost 断言。
  assert.ok(text.includes('首店预留')&&text.includes('寒霜刻印')&&text.includes('金币不足')&&text.includes('预计下房入场'))
  await inspect('e11-480-reserve-shop')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('e11-320-reserve-shop')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  await page.keyboard.press('Escape')
  r=await page.evaluate(()=>preview.read())
  assert.equal(r.phase,'battle'); assert.equal(r.room,2); assert.equal(r.reserve,null)
  console.log('首店预留 · 直接走到第二店、首店价 90 预留卡、到店到期与两尺寸实拍通过')
}
async function soundUI(){
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs=[]; p.on('pageerror',e=>errs.push(e.message))
  await p.goto(url); await p.waitForSelector('body[data-ready] canvas')
  // 默认静音；顶栏按钮开启后写入本机设置，刷新后保持；再点一次回到静音。
  const btn=p.locator('[data-action="sound"]')
  assert.equal(await btn.getAttribute('aria-pressed'),'false')
  await btn.click()
  assert.equal(await btn.getAttribute('aria-pressed'),'true')
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).sound),true)
  await p.locator('[data-action="start"]').first().click()
  await p.waitForTimeout(700)
  await p.reload(); await p.waitForSelector('body[data-ready] canvas')
  assert.equal(await p.locator('[data-action="sound"]').getAttribute('aria-pressed'),'true')
  await p.locator('[data-action="settings"]').click()
  assert.ok((await p.locator('[data-action="voice"]').innerText()).includes('已开启'))
  await p.locator('[data-action="voice"]').click()
  assert.equal(await p.locator('[data-action="sound"]').getAttribute('aria-pressed'),'false')
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).sound),false)
  // 开启后战斗事件确实触发音效（capture 模式读取播放计数）。
  await p.goto(url+'?capture&seed=2'); await p.waitForSelector('body[data-ready] canvas')
  await p.locator('[data-action="sound"]').click()
  await p.locator('[data-action="start"]').first().click()
  await p.evaluate(()=>preview.advance(240))
  const played=await p.evaluate(()=>preview.sound())
  assert.equal(played.enabled,true); assert.ok(played.played>0,'战斗事件应触发音效')
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('声音 · 默认静音、顶栏与设置开关、持久化、战斗音效触发通过')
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
  // E14：标准 1.01/1.07、困难 1.10/1.07；两档共用攻击倍率，困难只抬高生命。
  assert.equal(st.actors[1].maxHp,Math.round(normalFirst.maxHp*1.10/1.01)); assert.equal(st.actors[1].atk,normalFirst.atk)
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
async function inputParityUI(){
  // 1× / 3× 在同一批固定帧输入下模拟结果一致；低画质与开启声音不改变模拟状态。
  const probe=async(speed,soundLow)=>{
    await visit('?capture&seed=3')
    if(speed>1){await click('speed');if(speed===3)await click('speed')}
    if(soundLow){
      await click('sound')
      await click('settings');await click('quality');await click('close')
    }
    await click('start')
    return step(90)
  }
  const a=await probe(1,false),b=await probe(3,false)
  assert.deepEqual(b,a,'1× 与 3× 固定帧输入状态一致')
  const c=await probe(1,true)
  assert.deepEqual(c,a,'低画质与开启声音不改模拟状态与事件')
  console.log('输入一致性 · 固定帧下 1×/3× 状态一致、低画质与声音不改模拟通过')
}
async function toThirdChoice(){
  await visit('?capture&seed=14')
  await click('start')
  for(let i=0;i<2;i++){
    const c=await reach(3600)
    assert.equal(c.phase,'choice');assert.equal(c.room,i)
    await click('pick-0')
    const st=await page.evaluate(()=>preview.read())
    if(st.phase==='shop')await shopUI()
  }
  const third=await reach(3600)
  assert.equal(third.phase,'choice');assert.equal(third.room,2)
  return third
}
async function tacticUI(){
  // A：默认接首招。第三房选卡页显示锤形与两项切换，键盘可切换，默认不点击也能通关。
  let st=await toThirdChoice()
  assert.equal(st.guard.plan,'first')
  assert.equal(await node('tactic-first').getAttribute('aria-pressed'),'true')
  assert.equal(await node('tactic-second').getAttribute('aria-pressed'),'false')
  const panelText=await page.locator('.panel').innerText()
  assert.ok(panelText.includes('接首招')&&panelText.includes('留给狂暴')&&panelText.includes('下一层'))
  assert.ok(panelText.includes('首记重锤伤害减半'),'选卡页说明当前安排的效果')
  await inspect('evolution/e07-480-preset')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e07-320-preset')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  // 键盘：聚焦第二项回车切换，焦点保留；Shift+Tab 回第一项再切回。
  await node('tactic-second').focus();await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read());assert.equal(st.guard.plan,'second')
  assert.ok((await page.locator('.panel').innerText()).includes('放过第一阶段'),'切到留给狂暴后说明同步变化')
  assert.ok((await page.locator('.panel').innerText()).includes('盾与治疗冷却补至 6 秒'))
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')),'tactic-second')
  await page.keyboard.press('Shift+Tab');await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read());assert.equal(st.guard.plan,'first')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')),'tactic-first')
  // 选卡进入首领房（不点击任何接招按钮，沿用默认接首招）。
  await click('pick-0')
  st=await page.evaluate(()=>preview.read())
  if(st.phase==='shop')await shopUI()
  // 第三张卡可能触发技能进化提示，等它自然消失后再验证接招不额外弹提示。
  await page.waitForFunction(()=>!document.querySelector('.toast.visible'),null,{timeout:4000})
  st=await step(1)
  let guard=0
  while(guard++<120&&st.actors[1].action!=='slam')st=await step(2)
  assert.equal(st.actors[1].action,'slam');assert.equal(st.guard.lock,'parry')
  await step(14)
  await inspect('evolution/e07-480-warning')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e07-320-warning')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  const hpBeforeParry=(await page.evaluate(()=>preview.read())).actors[0].hp
  guard=0
  while(guard++<80){st=await step(2);if(st.guard.used)break}
  assert.equal(st.guard.used,true);assert.equal(st.guard.lock,null);assert.equal(st.keyResult.kind,'parry')
  assert.ok(st.keyResult.saved>0,'接首招只结算半伤'); assert.ok(st.actors[0].hp<=hpBeforeParry)
  assert.ok((await page.locator('.float.status').allTextContents()).includes('接首招'))
  assert.equal(await page.locator('.float.tag.parry').first().innerText(),'接首招','接招标签按战术着色')
  assert.equal(await page.locator('.toast.visible').count(),0,'接招不弹提示遮挡画面')
  await inspect('evolution/e07-480-parry')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e07-320-parry')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  const won=await reach(3600)
  assert.equal(won.phase,'won')
  const resultText=await page.locator('.panel').innerText()
  assert.ok(resultText.includes('接首招挡下锻王重锤 · 减伤 26，反击 15'))
  await inspect('evolution/e07-480-result-parry')

  // B：留给狂暴预设；暂停时改尚未锁定的安排；首锤错过承伤；再切回留给狂暴截下二阶段开场重锤并通关。
  st=await toThirdChoice()
  await click('tactic-second')
  st=await page.evaluate(()=>preview.read());assert.equal(st.guard.plan,'second')
  await click('pick-0')
  st=await page.evaluate(()=>preview.read())
  if(st.phase==='shop')await shopUI()
  await page.waitForFunction(()=>!document.querySelector('.toast.visible'),null,{timeout:4000})
  st=await step(1)
  guard=0
  while(guard++<120&&st.actors[1].action!=='slam')st=await step(2)
  assert.equal(st.guard.lock,null,'一阶段首锤留招未锁定')
  await click('pause')
  assert.equal((await page.evaluate(()=>preview.read())).guard.plan,'second')
  const hudFirst=page.locator('.tactic-bar [data-action="tactic-first"]')
  assert.equal(await hudFirst.isDisabled(),false)
  await hudFirst.focus();await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.guard.plan,'first');assert.equal(st.guard.lock,null,'改变安排不改变本招未锁定的结算')
  assert.ok((await page.locator('.tactic-bar').innerText()).includes('本招未锁定 · 下招接首招'),'切招后 HUD 明确区分本招未锁定与下招安排')
  assert.equal(await page.locator('.tactic-bar').getAttribute('data-state'),'pending')
  assert.equal(await page.locator('.toast.visible').count(),0,'暂停切招不弹提示')
  await click('pause')
  const hpBeforeMiss=st.actors[0].hp
  guard=0
  while(guard++<80){st=await step(2);if(st.actors[0].hp<hpBeforeMiss)break}
  assert.ok(st.actors[0].hp<hpBeforeMiss,'未锁定的首锤仍然命中')
  assert.equal(st.guard.used,false);assert.equal(st.keyResult,null)
  await inspect('evolution/e07-480-miss')
  assert.ok((await page.locator('.tactic-bar').innerText()).includes('本招已过 · 下招接首招'),'冲击之后本招显示为已过')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e07-320-miss')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  // 命中结算后锁定清空且机会仍在：暂停改回留给狂暴。
  await click('pause')
  const hudSecond=page.locator('.tactic-bar [data-action="tactic-second"]')
  assert.equal(await hudSecond.isDisabled(),false)
  await hudSecond.click()
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.guard.plan,'second');assert.equal(st.guard.used,false)
  await click('pause')
  guard=0
  while(guard++<1200){st=await step(6);if(st.keyResult&&st.keyResult.kind==='reserve')break}
  assert.equal(st.keyResult.kind,'reserve')
  assert.ok(st.cooldowns[2]>3 && st.cooldowns[3]>4,'留招生效后盾和治疗均有可见的剩余冷却')
  assert.equal(st.guard.used,true);assert.equal(st.guard.lock,null)
  assert.ok((await page.locator('.float.status').allTextContents()).includes('留招截下'))
  assert.equal(await page.locator('.float.tag.reserve').first().innerText(),'留招截下','留招标签按战术着色')
  await inspect('evolution/e07-480-reserve')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e07-320-reserve')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  const won2=await reach(3600)
  assert.equal(won2.phase,'won')
  const result2=await page.locator('.panel').innerText()
  assert.ok(result2.includes('留招挡下锻王重锤 · 免伤 63'))
  await inspect('evolution/e07-480-result-reserve')
  console.log('锻王接招 · 第三房预设、键盘切换、暂停改招、接住/错过/留招实拍与结算文案通过')
}
const boxOverlap=(a,b)=>a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5
/** 用 capture 布局快照核对：血条互不相压、让开英雄头手/首领头/危险边/HUD，飘字不压硬障碍且不超上限。 */
async function layoutAudit(label){
  const L=await page.evaluate(()=>preview.layout())
  const labels=L.labels.map(l=>({left:l.x-l.w/2,top:l.top-l.h/2,right:l.x+l.w/2,bottom:l.top+l.h/2,text:l.text,priority:l.priority}))
  for(let i=0;i<L.bars.length;i++){
    const b=L.bars[i]
    assert(b.left>=3&&b.right<=477&&b.top>=47&&b.bottom<=466,label+' 血条越界 '+JSON.stringify(b))
    for(let j=i+1;j<L.bars.length;j++)assert(!boxOverlap(b,L.bars[j]),label+' 血条互压 '+i+'/'+j)
    for(const p of L.protect)assert(!boxOverlap(b,p),label+' 血条压英雄头手/首领头 '+JSON.stringify({bar:b,p}))
    for(const d of L.danger)assert(!boxOverlap(b,d),label+' 血条压危险边')
    for(const h of L.hud)assert(!boxOverlap(b,h),label+' 血条压 HUD')
  }
  for(let i=0;i<labels.length;i++){
    const f=labels[i]
    for(const b of L.bars)assert(!boxOverlap(f,b),label+' 飘字压血条 '+f.text)
    for(const p of L.protect)assert(!boxOverlap(f,p),label+' 飘字压英雄头手/首领头 '+f.text)
    for(const d of L.danger)assert(!boxOverlap(f,d),label+' 飘字压危险边 '+f.text)
    for(const h of L.hud)assert(!boxOverlap(f,h),label+' 飘字压 HUD '+f.text)
    for(let j=i+1;j<labels.length;j++)assert(!boxOverlap(f,labels[j]),label+' 飘字互压 '+f.text+'/'+labels[j].text)
  }
  assert(L.labels.length<=12,label+' 飘字数量超上限 '+L.labels.length)
  return L
}
async function denseReadabilityUI(){
  // 种子 2 第三房 182/262 帧（两尺寸）与种子 3 第三房满配群雷合并实拍。
  await visit('?capture&seed=2')
  await click('start')
  for(let i=0;i<2;i++){
    const c=await reach(3600);assert.equal(c.phase,'choice');assert.equal(c.room,i)
    await click('pick-0')
    if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
  }
  let st=await step(1)
  assert.equal(st.room,2);assert.equal(st.actors.length,6)
  await step(181)
  st=await page.evaluate(()=>preview.read());assert.equal(Math.round(st.roomTime*60),182)
  await layoutAudit('dense-182-480')
  await inspect('e09-480-dense-182')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await layoutAudit('dense-182-320')
  await inspect('e09-320-dense-182')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  await step(80)
  st=await page.evaluate(()=>preview.read());assert.equal(Math.round(st.roomTime*60),262)
  await layoutAudit('dense-262-480')
  await inspect('e09-480-dense-262')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await layoutAudit('dense-262-320')
  await inspect('e09-320-dense-262')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  // 种子 32 骑士：首房取回响、第二房取寒霜激活天罚，第三房群雷命中合并侧移。
  await visit('?capture&seed=32')
  await click('start')
  for(let i=0;i<2;i++){
    const c=await reach(3600);assert.equal(c.phase,'choice');assert.equal(c.room,i)
    if(i===1){const ice=c.choices.indexOf('ice');assert.ok(ice>=0,'种子 32 第二房应出现寒霜');await click('pick-'+ice)}
    else{const echo=c.choices.indexOf('echo');assert.ok(echo>=0,'种子 32 首房应出现回响');await click('pick-'+echo)}
    if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
  }
  st=await step(1)
  assert.equal(st.room,2);assert.ok(st.upgrades.includes('echo')&&st.upgrades.includes('ice'),'种子 32 应取得天罚材料')
  let sawArc=false,merged=false
  for(let i=0;i<600;i++){
    st=await step(1)
    if(st.phase!=='battle')break
    if(st.actors[0].action==='arc')sawArc=true
    if(sawArc&&await page.evaluate(()=>document.querySelectorAll('.float.damage.merged').length>0)){
      await layoutAudit('thunder-merged-480')
      const peak=await page.evaluate(()=>preview.info())
      console.log('种子 32 进化群雷合并帧 · '+peak.calls+' 次绘制 / '+peak.triangles+' 三角面')
      assert.ok(peak.calls<300,'进化群雷峰值绘制次数')
      await inspect('e09-480-thunder-merged')
      await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
      await layoutAudit('thunder-merged-320')
      await inspect('e09-320-thunder-merged')
      await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
      merged=true;break
    }
  }
  assert.ok(sawArc,'第三房应施放进化群雷')
  assert.ok(merged,'群雷同帧同目标普通伤害应合并显示')
  const cost=await page.evaluate(()=>{const t0=performance.now();for(let i=0;i<30;i++)preview.advance(1);return (performance.now()-t0)/30})
  assert.ok(cost<25,'密集帧平均推进耗时应受控，实际 '+cost.toFixed(2)+'ms')
  console.log('密战可读性 · 第三房 182/262 两尺寸、满配群雷合并侧移与保护框避让通过（平均推进 '+cost.toFixed(2)+'ms/帧）')
}
async function e13UI(){
  // E13 让装备长在模型上：两职业初始/进化/失去配方/首击四帧，320 遮 HUD 剪影，重载与换房资源核对。
  const expected={knight:'judgment',priest:'frostnova'}
  if(visual){await mkdir(screenshots+'/evolution/e13-480',{recursive:true});await mkdir(screenshots+'/evolution/e13-320',{recursive:true})}
  const importState=async state=>{
    await click('settings')
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('import')])
    await chooser.setFiles({name:'e13.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))})
    await click('accept')
    return page.evaluate(()=>preview.read())
  }
  const resume=async()=>{const st=await page.evaluate(()=>preview.read());if(st.phase==='battle')await click('start')}
  const shot=async path=>{
    await page.evaluate(()=>{let s=document.getElementById('e13-clean');if(!s){s=document.createElement('style');s.id='e13-clean';document.head.append(s)}s.textContent='.toast{visibility:hidden!important}'})
    await page.mouse.move(1,1);await page.waitForTimeout(180)
    if(visual)await page.screenshot({path,animations:'disabled'})
    await page.evaluate(()=>document.getElementById('e13-clean')?.remove())
  }
  const shotHidden=async path=>{
    await page.evaluate(()=>{const s=document.createElement('style');s.id='e13-hide';s.textContent='.hud,.labels{visibility:hidden!important}';document.head.append(s)})
    await page.waitForTimeout(120)
    if(visual)await page.screenshot({path,animations:'disabled'})
    await page.evaluate(()=>document.getElementById('e13-hide')?.remove())
    await page.waitForTimeout(60)
  }
  const to320=async(fn)=>{await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150);await fn();await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)}
  for(const cls of ['knight','priest']){
    await visit('?capture&seed=32')
    if(cls==='priest')await click('class-priest')
    await click('start')
    for(let i=0;i<2;i++){
      const c=await reach(3600);assert.equal(c.phase,'choice');assert.equal(c.room,i)
      if(i===0){const echo=c.choices.indexOf('echo');assert.ok(echo>=0,'种子 32 首房应出现回响');await click('pick-'+echo)}
      else{const ice=c.choices.indexOf('ice');assert.ok(ice>=0,'种子 32 第二房应出现寒霜');await click('pick-'+ice)}
      if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
    }
    const base=await page.evaluate(()=>preview.read())
    assert.equal(base.phase,'battle');assert.equal(base.room,2);assert.equal(base.roomTime,0)
    assert.ok(base.upgrades.includes('echo')&&base.upgrades.includes('ice'))
    const natural=await page.evaluate(()=>preview.look())
    assert.deepEqual(natural.parts,[expected[cls]],cls+' 自然进入下一房应带上进化挂件')
    assert.equal(natural.attachments,1);assert.equal(natural.grow,true);assert.equal(natural.pose,'grow')
    // 首击：立即使用远程施法（快捷键 2），在入场成长 0.5s 窗口内施法起手优先于 grow。
    await page.keyboard.press('2')
    let cast=await step(1)
    for(let i=0;i<12&&!(cast.actors[0].action&&cast.actors[0].motion==='cast');i++)cast=await step(1)
    assert.ok(cast.actors[0].action&&cast.actors[0].motion==='cast',cls+' 首击应进入施法')
    assert.ok(cast.roomTime<.5,cls+' 首击应在成长窗口内')
    cast=await step(8)
    const castLook=await page.evaluate(()=>preview.look())
    assert.equal(castLook.pose,'cast',cls+' 施法起手应优先于成长姿态')
    assert.equal(castLook.grow,false);assert.deepEqual(castLook.parts,[expected[cls]]);assert.equal(castLook.attachments,1)
    await shot(screenshots+'/evolution/e13-480/'+cls+'-cast.png')
    await to320(async()=>{
      assert.equal((await page.evaluate(()=>preview.look())).pose,'cast')
      await shotHidden(screenshots+'/evolution/e13-320/'+cls+'-cast.png')
    })
    // 只换外观，不改变已结算的攻防属性：这些强化不提供 atk/def/crit/maxHp，且不含回响+寒霜配方。
    const initial={...base,upgrades:['echo','ruby','amber']}
    const lost={...base,upgrades:['echo','amber']}
    // 重载/导入：只重建外观，不重播获得（pose 不为 grow，grow=false）。
    await importState(initial)
    let look=await page.evaluate(()=>preview.look())
    assert.deepEqual(look.parts,[]);assert.equal(look.attachments,0);assert.equal(look.grow,false);assert.notEqual(look.pose,'grow')
    await resume()
    await shot(screenshots+'/evolution/e13-480/'+cls+'-initial.png')
    await to320(async()=>{await shotHidden(screenshots+'/evolution/e13-320/'+cls+'-initial.png')})
    await importState(base)
    look=await page.evaluate(()=>preview.look())
    assert.deepEqual(look.parts,[expected[cls]]);assert.equal(look.attachments,1);assert.equal(look.grow,false);assert.notEqual(look.pose,'grow')
    await resume()
    await shot(screenshots+'/evolution/e13-480/'+cls+'-evolved.png')
    const infoBase=await page.evaluate(()=>preview.info())
    await to320(async()=>{
      await shotHidden(screenshots+'/evolution/e13-320/'+cls+'-evolved.png')
      // 低画质仅关阴影与减少粒子，进化轮廓仍保留。
      await click('settings');await click('quality');await click('close');await page.waitForTimeout(150)
      const lowLook=await page.evaluate(()=>preview.look());assert.deepEqual(lowLook.parts,[expected[cls]]);assert.equal(lowLook.attachments,1)
      await shotHidden(screenshots+'/evolution/e13-320/'+cls+'-evolved-low.png')
      await click('settings');await click('quality');await click('close');await page.waitForTimeout(150)
    })
    await importState(lost)
    look=await page.evaluate(()=>preview.look())
    assert.deepEqual(look.parts,[]);assert.equal(look.attachments,0);assert.equal(look.grow,false);assert.notEqual(look.pose,'grow')
    await resume()
    await shot(screenshots+'/evolution/e13-480/'+cls+'-lost.png')
    await to320(async()=>{await shotHidden(screenshots+'/evolution/e13-320/'+cls+'-lost.png')})
    // 连续重载/重建：只保留当前一件挂件，几何/纹理/着色器数量不随重建持续增长。
    for(let i=0;i<3;i++){
      await importState(base)
      const l=await page.evaluate(()=>preview.look())
      assert.deepEqual(l.parts,[expected[cls]]);assert.equal(l.attachments,1)
      const info=await page.evaluate(()=>preview.info())
      assert.equal(info.geometries,infoBase.geometries,cls+' 重载后几何数量应稳定')
      assert.equal(info.textures,infoBase.textures,cls+' 重载后纹理数量应稳定')
      assert.equal(info.programs,infoBase.programs,cls+' 重载后着色器数量应稳定')
    }
    // 实际换房：清掉第三房进入首领房，挂件仍为 1 组，且无资源持续增长。
    await resume()
    const c=await reach(3600)
    assert.equal(c.phase,'choice',cls+' 第三房应可清场')
    await click('pick-0')
    if((await page.evaluate(()=>preview.read().phase))==='shop')await shopUI()
    const room3=await page.evaluate(()=>preview.read())
    assert.equal(room3.room,3);assert.equal(room3.phase,'battle')
    const r3look=await page.evaluate(()=>preview.look())
    assert.deepEqual(r3look.parts,[expected[cls]]);assert.equal(r3look.attachments,1)
    const infoRoom3=await page.evaluate(()=>preview.info())
    assert.ok(infoRoom3.geometries<=infoBase.geometries+32,cls+' 换房瞬时几何应受控，实际 '+infoRoom3.geometries+'/'+infoBase.geometries)
    await step(70)
    const settled=await page.evaluate(()=>preview.info())
    assert.equal((await page.evaluate(()=>preview.look())).attachments,1)
    await importState(room3)
    assert.equal((await page.evaluate(()=>preview.look())).attachments,1)
    await resume()
    await step(70)
    const fresh=await page.evaluate(()=>preview.info())
    assert.equal(settled.geometries,fresh.geometries,cls+' 换房结算后几何不应叠加')
    assert.equal(settled.textures,fresh.textures,cls+' 换房后纹理不应增长')
    assert.equal(settled.programs,fresh.programs,cls+' 换房后着色器不应增长')
  }
  // 工坊可预览两职业进化挂件，切换模型时禁用英雄进化。
  await visit('?studio')
  await page.locator('#hold').click()
  const evo=page.getByLabel('进化')
  assert.deepEqual(await evo.locator('option').allTextContents(),['无','天罚雷暴','霜华新星'])
  await page.getByLabel('装束').selectOption('星辉祭司')
  await evo.selectOption('frostnova');await page.waitForTimeout(120)
  assert.equal(await evo.inputValue(),'frostnova')
  await page.getByLabel('模型').selectOption('boss')
  assert.equal(await evo.isDisabled(),true)
  await page.getByLabel('模型').selectOption('hero')
  await page.getByLabel('装束').selectOption('默认')
  await evo.selectOption('judgment');await page.waitForTimeout(120)
  if(visual)await page.screenshot({path:screenshots+'/evolution/e13-480/studio-judgment.png',animations:'disabled'})
  assert.deepEqual(errors,[])
  console.log('装备长在模型上 · 两职业四帧实拍、320 遮 HUD 剪影、重载不重播与换房无叠加通过')
}

async function frostTacticUI(){
  // 真实第四房（非试装）：种子 2 默认计划首领为冰晶守卫；第三房预设留给狂暴，二阶段固定开扇被截下。
  await visit('?capture&seed=2')
  await click('start')
  for(let i=0;i<3;i++){
    const c=await reach(3600);assert.equal(c.phase,'choice');assert.equal(c.room,i)
    if(i===2){
      const text=await page.locator('.panel').innerText()
      assert.ok(text.includes('首记冰扇')&&text.includes('冰晶守卫决斗'),'冰卫接招说明按冰扇措辞')
      await inspect('evolution/e08-480-frost-preset')
      await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
      await inspect('evolution/e08-320-frost-preset')
      await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
      await click('tactic-second')
      const s=await page.evaluate(()=>preview.read());assert.equal(s.guard.plan,'second')
    }
    await click('pick-0')
    const st=await page.evaluate(()=>preview.read())
    if(st.phase==='shop')await shopUI()
  }
  let st=await step(1)
  assert.equal(st.room,3);assert.equal(st.actors[1].name,'冰晶守卫');assert.equal(st.guard.plan,'second')
  let guard=0
  while(guard++<600&&!(st.bossPhase===2&&st.actors[1].action==='cone'&&st.guard.lock==='reserve'))st=await step(2)
  assert.equal(st.bossPhase,2);assert.equal(st.actors[1].action,'cone');assert.equal(st.guard.lock,'reserve')
  assert.equal(st.guard.phase2Start,true);assert.equal(st.actors[1].phase,2)
  const frostLayout=await layoutAudit('frost-warning-480')
  assert.ok(frostLayout.danger.length>0,'冰扇预警边缘应纳入保护框')
  await inspect('evolution/e08-480-frost-warning')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e08-320-frost-warning')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  guard=0
  while(guard++<100&&!st.guard.used){st=await step(2)}
  assert.equal(st.guard.used,true);assert.equal(st.guard.lock,null)
  assert.equal(st.keyResult.kind,'reserve');assert.equal(st.keyResult.move,'cone');assert.equal(st.keyResult.phase,2)
  assert.ok((await page.locator('.float.status').allTextContents()).includes('留招截下'))
  assert.equal(await page.locator('.float.tag.reserve').first().innerText(),'留招截下')
  await inspect('evolution/e08-480-frost-reserve')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e08-320-frost-reserve')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  guard=0
  while(guard++<300&&(await page.evaluate(()=>preview.read().phase))==='battle')await step(60)
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'won')
  assert.ok((await page.locator('.panel').innerText()).includes('留招挡下冰扇'))
  await inspect('evolution/e08-480-frost-result')
  console.log('冰晶守卫 · 真实第四房预设、二阶段固定开扇预警与留招截下实拍通过')
}
async function frostParryUI(){
  // 真实第四房：阶段 II 转阶段间隙暂停改回接首招，接住固定开扇并折返冰扇。
  await visit('?capture&seed=2')
  await click('start')
  for(let i=0;i<3;i++){
    const c=await reach(3600);assert.equal(c.phase,'choice');assert.equal(c.room,i)
    if(i===2)await click('tactic-second')
    await click('pick-0')
    const st=await page.evaluate(()=>preview.read())
    if(st.phase==='shop')await shopUI()
  }
  let st=await step(1)
  assert.equal(st.room,3);assert.equal(st.actors[1].name,'冰晶守卫');assert.equal(st.guard.plan,'second')
  let guard=0
  while(guard++<600){
    if(st.bossPhase===2&&st.actors[1].action===''&&!st.guard.phase2Start&&st.guard.lock===null)break
    st=await step(2)
  }
  assert.equal(st.bossPhase,2);assert.equal(st.actors[1].action,'');assert.equal(st.guard.phase2Start,false);assert.equal(st.guard.lock,null)
  await click('pause')
  await click('tactic-first')
  st=await page.evaluate(()=>preview.read());assert.equal(st.guard.plan,'first')
  await click('pause')
  guard=0
  while(guard++<120&&!(st.actors[1].action==='cone'&&st.guard.lock==='parry'))st=await step(2)
  assert.equal(st.actors[1].action,'cone');assert.equal(st.guard.lock,'parry');assert.equal(st.actors[1].phase,2)
  await step(10)
  await inspect('evolution/e08-480-frost-parry-warning')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e08-320-frost-parry-warning')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  guard=0
  while(guard++<80&&!st.guard.used)st=await step(1)
  assert.equal(st.guard.used,true);assert.equal(st.guard.lock,null)
  assert.equal(st.keyResult.kind,'parry');assert.equal(st.keyResult.move,'cone');assert.equal(st.keyResult.phase,2)
  await step(8)
  assert.ok((await page.locator('.float.status').allTextContents()).includes('接首招'))
  assert.equal(await page.locator('.float.tag.parry').first().innerText(),'接首招')
  await inspect('evolution/e08-480-frost-rebound')
  await page.setViewportSize({width:320,height:360});await page.waitForTimeout(150)
  await inspect('evolution/e08-320-frost-rebound')
  await page.setViewportSize({width:480,height:540});await page.waitForTimeout(150)
  const final=await reach(3600)
  assert.equal(final.phase,'won')
  assert.ok((await page.locator('.panel').innerText()).includes('接首招挡下冰扇'))
  console.log('冰晶守卫 · 真实第四房阶段 II 改招接住开扇与折返冰扇实拍通过')
}
async function reloadWarningUI(){
  await visit('?capture&seed=2')
  await click('settings')
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('import')])
  await chooser.setFiles('tests/fixtures/e07-warning.json')
  await click('accept')
  let st=await page.evaluate(()=>preview.read())
  assert.equal(st.phase,'battle');assert.equal(st.room,3);assert.equal(st.actors[1].action,'slam')
  assert.ok(st.actors[1].progress>0.05&&st.actors[1].progress<0.45)
  assert.equal(st.guard.lock,'parry')
  assert.ok((await page.locator('.tactic-bar').innerText()).includes('已锁定 · 接首招'))
  assert.equal(await page.locator('.tactic-bar').getAttribute('data-state'),'parry')
  await inspect('evolution/e07-480-reload-warning')
  await click('start')
  let guard=0
  while(guard++<80){st=await step(2);if(st.guard.used)break}
  assert.equal(st.guard.used,true);assert.equal(st.guard.lock,null);assert.equal(st.keyResult.kind,'parry')
  assert.ok(st.actors[0].hp<154,'读档后续接仍按原预警进度结算半伤')
  console.log('重载预警 · 读档恢复剩余预警进度、锁定状态与接招结算通过')
}
async function realtimeSpeedUI(){
  // 真实实时循环（非 capture）以 3× 打完锻王接招战：读档预警中段，恢复后自动流转到结算。
  const ctx=await browser.newContext({offline:true,viewport:{width:480,height:540}})
  const p=await ctx.newPage();p.setDefaultTimeout(15000)
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
  await p.goto(url);await p.waitForSelector('body[data-ready] canvas')
  const fixture=JSON.parse(await readFile('tests/fixtures/e07-warning.json','utf8'))
  await p.evaluate(run=>localStorage.setItem('tiny-abyss.v1',JSON.stringify({run,low:false,speed:3,sound:false,revision:1})),fixture)
  await p.reload();await p.waitForSelector('body[data-ready] canvas')
  assert.equal(await p.locator('[data-action="speed"]').innerText(),'3×')
  await p.locator('[data-action="start"]').first().click()
  const started=Date.now()
  await p.locator('.key-line').waitFor({timeout:30000})
  const elapsed=(Date.now()-started)/1000
  const result=await p.locator('.panel').innerText()
  assert.ok(result.includes('接首招挡下锻王重锤'))
  const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run)
  assert.equal(stored.phase,'won');assert.equal(stored.guard.used,true);assert.equal(stored.keyResult.kind,'parry')
  assert.ok(stored.time>fixture.time&&stored.time<fixture.time+45)
  assert.ok(elapsed<25,'3× 实时首领战应在合理真实时间内完成，实际 '+elapsed.toFixed(1)+'s')
  assert.deepEqual(errs,[])
  await ctx.close()
  console.log('真实 3× 实时 · 读档进入锻王战、接首招与结算关键事实通过（真实耗时 '+elapsed.toFixed(1)+'s）')
}
try{
  if(visual){await mkdir(screenshots,{recursive:true});await mkdir(screenshots+'/evolution',{recursive:true})}
  if(!visual)await realClock()
  await viewAudit()
  await route()
  await classSelect()
  await affixUI()
  await keyboardUI()
  await conflictUI()
  await recoveryUI()
  await storageBlocked()
  await metaUI()
  await ruleUI()
  await endlessUI()
  await cycleUI()
  await showcaseUI()
  await lanternUI()
  await outfitUI()
  await eventUI()
  await shopPanel()
  await reserveShopUI()
  await soundUI()
  await frostguardUI()
  await inputParityUI()
  await tacticUI()
  await denseReadabilityUI()
  await e13UI()
  await frostTacticUI()
  await frostParryUI()
  await reloadWarningUI()
  await realtimeSpeedUI()
  await workshop()
  console.log('Chrome '+browser.version()+' · file:// 断网 · 工坊全特效无异常'+(visual?' · 已写入截图目录':''))
} catch(error){
  if(errors.length)console.error(errors)
  console.error('失败位置',page.url(),(await page.locator('body').innerText()).slice(0,260))
  throw error
} finally {await browser.close()}
