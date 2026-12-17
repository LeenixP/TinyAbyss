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
async function reach(frames){
  let x=await step(frames)
  while(x.phase==='event'){ await click('event-skip'); x=await page.evaluate(()=>preview.read()) }
  return x
}
async function inspect(name){
  await page.mouse.move(1,1)
  await page.waitForTimeout(220)
  const layout=await page.evaluate(()=>{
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
  if(visual)await page.screenshot({path:'screenshots/'+name+'.png',animations:'disabled'})
  assert.deepEqual(errors,[])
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
    if(i===1)await inspect('06-vault')
  }
  await inspect('07-forge')
  const warning=await step(86)
  assert.equal(warning.actors[1].action,'slam')
  await inspect('08-warning')
  await step(38)
  await inspect('09-impact')
  const won=await reach(3600)
  assert.equal(won.phase,'won')
  assert.equal(won.bossPhase,2)
  await inspect('10-victory')
  await click('same')
  const retry=await step(1)
  assert.equal(retry.seed,2);assert.equal(retry.room,0);assert.equal(retry.phase,'battle')
  await visit('?capture&seed=6')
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
  console.log('固定种子 · 2 通关、6 战败、重开及三档视口通过 · 雷击帧 '+budget.calls+' 次绘制 / '+budget.triangles+' 三角面')
}
async function classSelect(){
  await visit('?capture&seed=1')
  assert.equal(await page.locator('.class-row').isVisible(), true)
  assert.equal(await page.locator('[data-action^="class-"]').count(), 2)
  assert.equal((await step(1)).classId, 'knight')
  await click('class-priest')
  const picked=await step(1)
  assert.equal(picked.classId, 'priest')
  assert.equal(picked.seed, 1)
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
  assert.equal(st.phase,'battle'); assert.equal(st.room,1); assert.equal(st.upgrades.length,1)
  await page.keyboard.press('Enter')
  st=await page.evaluate(()=>preview.read())
  assert.equal(st.room,1); assert.equal(st.upgrades.length,1)
  console.log('键盘选卡 · 方向键移动、回车只领取一次、关闭面板焦点回到触发按钮通过')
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
async function eventUI(){
  await visit('?capture&seed=1')
  await click('start')
  assert.equal((await reach(3600)).phase,'choice')
  await click('pick-0')
  const before=await step(3600)
  assert.equal(before.phase,'event'); assert.equal(before.event,'spring')
  await inspect('16-event')
  await click('event-buy')
  let after=await page.evaluate(()=>preview.read())
  assert.equal(after.phase,'choice'); assert.equal(after.gold, before.gold-15)
  assert.equal(after.actors[0].hp, Math.min(after.actors[0].maxHp, before.actors[0].hp+40))
  await visit('?capture&seed=1'); await click('start'); await reach(3600); await click('pick-0')
  assert.equal((await step(3600)).phase,'event')
  await click('event-skip')
  after=await page.evaluate(()=>preview.read())
  assert.equal(after.phase,'choice'); assert.equal(after.event,null); assert.equal(after.choices.length,3)
  console.log('随机泉水 · 事件阶段、购买回血与跳过通过')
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
  await eventUI()
  await frostguardUI()
  await workshop()
  console.log('Chrome '+browser.version()+' · file:// 断网 · 工坊全特效无异常'+(visual?' · 已写入 screenshots/':''))
} catch(error){
  if(errors.length)console.error(errors)
  console.error('失败位置',page.url(),(await page.locator('body').innerText()).slice(0,260))
  throw error
} finally {await browser.close()}
