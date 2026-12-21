import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='.tmp/v2',root=pathToFileURL(dir+'/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const ctx=await browser.newContext({viewport:{width:480,height:540},offline:true})
const errors=[],report={errors,chrome:browser.version(),rebuilds:[]}
ctx.on('page',p=>{
  p.on('pageerror',err=>errors.push(err.message))
  p.on('request',r=>{if(!r.url().startsWith(root))errors.push(r.url())})
  p.on('dialog',d=>d.accept())
})
const game=async mode=>{
  const p=await ctx.newPage()
  await p.goto(root+mode)
  await p.waitForSelector('body[data-ready]')
  return p
}
const read=p=>p.evaluate(()=>valley.read())
const info=p=>p.evaluate(()=>valley.info())
const click=async(p,...buttons)=>{for(const id of buttons)await p.click('#'+id)}
const snap=async(p,name)=>{
  await p.waitForTimeout(250)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight))
  await p.screenshot({path:dir+'/screenshots/'+name+'.png'})
}
const download=async p=>{
  const save=p.waitForEvent('download')
  await click(p,'settings','export','close')
  return readFile(await (await save).path(),'utf8')
}
const upload=async(p,raw)=>{
  await click(p,'settings')
  await p.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(raw)})
  await p.waitForSelector('dialog',{state:'hidden'})
  await p.waitForTimeout(100)
}
try{
  // 无查询参数的入口，不依赖调试 API。
  const original=await game('')
  assert.ok(await original.evaluate(()=>!('valley' in window)&&!!document.querySelector('canvas').getContext('webgl2')))
  await original.evaluate(()=>{
    localStorage.setItem('tiny-abyss.v1','原版')
    localStorage.setItem('tiny-abyss.archive.v1','档案')
  })
  await snap(original,'welcome')
  await click(original,'llm-skip')
  await original.waitForTimeout(1000)
  await original.close()
  const capture=await game('?capture&seed=42')
  const advance=n=>capture.evaluate(k=>valley.advance(k),n)
  // 点地面与跟拍不改变自主模拟，点模型进入神谕。
  await advance(30*2)
  const start=await read(capture)
  await capture.mouse.click(98,161)
  assert.deepEqual(await read(capture),start)
  await capture.mouse.click(240,265)
  await capture.waitForSelector('dialog[data-tab="oracle"]',{timeout:3000})
  await snap(capture,'oracle-manual')
  await capture.locator('[data-choice-id$="-bold"]').click()
  const responded=await read(capture)
  assert.equal(responded.w.mind.history.length,1)
  assert.equal(responded.w.mind.goal,'survey')
  assert.equal(await capture.textContent('#message'),'你 · '+responded.w.mind.history[0].choice)
  await snap(capture,'oracle-answer')
  await click(capture,'leave')
  await advance(90)
  assert.notDeepEqual((await read(capture)).w.goal,start.w.goal)
  await click(capture,'log','watch-merchant')
  await capture.waitForTimeout(950)
  assert.equal((await info(capture)).mode,'watch')
  await snap(capture,'merchant')
  await click(capture,'hero')
  await capture.reload()
  await capture.waitForSelector('body[data-ready]')
  for(let i=0;i<150&&!(await read(capture)).w.mind.question;i++)await advance(30)
  assert.ok((await read(capture)).w.mind.question)
  await snap(capture,'question')
  await click(capture,'call')
  await snap(capture,'oracle-active')
  await click(capture,'say-0','leave')
  assert.equal((await read(capture)).w.mind.history.length,1)
  await capture.reload()
  await capture.waitForSelector('body[data-ready]')
  await advance(30*12)
  await snap(capture,'crossing')
  const uninterrupted=await read(capture)
  await click(capture,'log')
  await capture.locator('[id^="watch-"]:not(#watch-merchant):enabled').first().click()
  await capture.waitForTimeout(950)
  assert.equal((await info(capture)).mode,'watch')
  assert.deepEqual(await read(capture),uninterrupted)
  await snap(capture,'wildlife')
  await click(capture,'hero')
  for(let i=0;i<220&&!(await read(capture)).w.society.rescues;i++)await advance(30)
  await snap(capture,'rescue')
  const favor=await download(capture)
  const rescue=JSON.parse(favor).w
  assert.ok(rescue.society.rescues>rescue.society.gifts)
  await advance(30*60)
  await snap(capture,'journey')
  await advance(30*480)
  const built=await read(capture)
  assert.ok(built.w.trips>2&&built.w.bow&&built.w.kills>0&&built.w.level===3)
  assert.ok(built.w.society.built.beacon&&built.w.society.rescues&&built.w.society.gifts)
  assert.ok(built.w.mind.history.some(h=>h.choice==='未回应'))
  await click(capture,'locate')
  await capture.waitForTimeout(1100)
  await snap(capture,'lodge-complete')
  for(const tab of ['portrait','mind','memory','home','log']){
    await click(capture,tab)
    await snap(capture,'valley-'+tab)
    await click(capture,'close')
  }
  const raw=await download(capture)
  assert.deepEqual(JSON.parse(raw),built)
  await capture.close()

  // 在自然解围与送礼之间关页；重新打开后只调倍速，等待商人兑现承诺。
  const between=await game('?probe')
  await click(between,'pause')
  await upload(between,favor)
  assert.deepEqual((await read(between)).w,rescue)
  await between.close()
  const after=await game('?probe')
  await click(after,'speed','speed')
  await after.waitForFunction(g=>valley.read().w.society.gifts>g,rescue.society.gifts)
  const gift=(await read(after)).w
  assert.ok(gift.mind.memories.some(m=>m.kind==='gift'))
  report.returnGift={before:rescue.time,after:gift.time,gifts:gift.society.gifts,bond:gift.society.bond}
  await snap(after,'promise-kept')
  await click(after,'speed')
  await after.close()
  const p=await game('?probe')
  await click(p,'pause')
  await upload(p,raw)
  assert.deepEqual(await read(p),built)
  await snap(p,'bow')
  await click(p,'settings')
  await p.setInputFiles('#file',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":0}')})
  await p.waitForTimeout(200)
  await click(p,'close')
  assert.deepEqual(await read(p),built)
  for(let i=0;i<5;i++){
    await upload(p,raw)
    await click(p,'atlas')
    await p.waitForTimeout(900)
    report.rebuilds.push((await info(p)).memory)
  }
  assert.deepEqual(report.rebuilds.at(-1),report.rebuilds.at(-2))
  await snap(p,'atlas')
  await click(p,'hero','speed','speed','settings','low','close')
  assert.equal((await info(p)).speed,4)
  await p.setViewportSize({width:320,height:360})
  await p.waitForTimeout(1100)
  await snap(p,'corner')
  for(const tab of ['portrait','mind','memory','home','log','settings']){
    await click(p,tab)
    assert.ok(await p.evaluate(()=>document.querySelector('dialog').scrollTop===0))
    await snap(p,'corner-'+tab)
    if(tab==='portrait')await p.evaluate(()=>document.querySelector('dialog').scrollTop=900)
    await click(p,'close')
  }
  assert.deepEqual(await read(p),built)
  await p.close()
  // 在新文档第一次动画回调前取得真实存档恢复结果。
  const again=await ctx.newPage()
  await again.addInitScript(()=>{
    const raf=requestAnimationFrame
    window.requestAnimationFrame=fn=>raf.call(window,t=>{
      if(!window.firstState&&window.valley)window.firstState=window.valley.read()
      fn(t)
    })
  })
  await again.goto(root+'?probe')
  await again.waitForFunction(()=>!!window.firstState)
  assert.deepEqual(await again.evaluate(()=>window.firstState),built)
  assert.equal((await info(again)).low,true)
  assert.equal((await info(again)).speed,4)
  assert.deepEqual(await again.evaluate(()=>['tiny-abyss.v1','tiny-abyss.archive.v1'].map(k=>localStorage.getItem(k))),['原版','档案'])
  report.restored={level:built.w.level,time:built.w.time,position:[built.w.hero.x,built.w.hero.z],destination:built.w.site,
    explored:built.known.reduce((a,b)=>a+b),weapon:built.w.weapon,stock:built.w.stock}
  await click(again,'pause')
  const free=await read(again)
  await again.mouse.move(170,220)
  await again.mouse.down()
  await again.mouse.move(80,290,{steps:6})
  await again.mouse.up()
  await again.mouse.wheel(0,-180)
  await again.waitForTimeout(900)
  assert.equal((await info(again)).mode,'free')
  await snap(again,'drag-zoom')
  await again.mouse.click(190,210)
  assert.deepEqual(await read(again),free)
  await click(again,'hero','atlas')
  await again.waitForTimeout(1150)
  await again.mouse.click(222,177)
  assert.deepEqual(await read(again),free)
  await click(again,'hero','pause','oracle')
  const time=(await read(again)).w.time
  await again.waitForFunction(t=>valley.read().w.time>t+2,time)
  await snap(again,'corner-oracle')
  await click(again,'close','pause')
  const concurrent=await game('?probe')
  await click(concurrent,'settings','notify','close')
  await again.waitForFunction(()=>valley.info().status==='conflict'&&valley.info().paused)
  await concurrent.close()
  await again.close()
  assert.deepEqual(errors,[])
  console.log('Chrome 离线、双尺寸、观察、神谕、商路、建设、JSON 往返、关闭恢复、双窗口和重建通过',report)
}finally{
  await writeFile(dir+'/reports/browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
