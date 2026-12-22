import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// 仅用预览准备固定的开局。重开正式 file 页面后不逐帧跳时，按实际时钟走完整关间流程。
const url=pathToFileURL('dist/legacy/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try{
  const page=await browser.newPage({offline:true,viewport:{width:320,height:360}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
  page.setDefaultTimeout(8000)
  const button=id=>page.locator('[data-action="'+id+'"]').first()
  let clicks=0
  const act=async id=>{await button(id).click();clicks++}
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run)
  await page.goto(url+'?capture&seed=185')
  await act('settings');await act('endless');await act('close')
  await page.evaluate(()=>localStorage.setItem('tiny-abyss.v1',JSON.stringify({
    revision:1,run:preview.read(),low:true,speed:3,sound:false
  })))
  await page.goto(url)
  assert.equal(await page.evaluate(()=>typeof window.preview),'undefined')
  assert.equal(await button('speed').innerText(),'3×')
  clicks=0
  const start=performance.now()
  await act('start')
  let last=0,progress=start,stops=0
  while(performance.now()-start<150000){
    const r=await read()
    if(r.time>last){last=r.time;progress=performance.now()}
    assert.ok(performance.now()-progress<10000,'连续十秒没有推进')
    assert.notEqual(r.phase,'lost')
    if(r.phase==='battle'){await page.waitForTimeout(150);continue}
    stops++
    if(r.phase==='choice')await act('pick-0')
    else if(r.phase==='shop'){
      for(const kind of ['upgrade','heal','affix']){
        const s=await read(),h=s.actors[0],i=s.shop.findIndex(o=>o.kind===kind)
        if(i<0||kind==='heal'&&h.hp>h.maxHp*.6||kind==='affix'&&s.affix)continue
        const id='shop-buy-'+i
        if(!await button(id).locator('.price.off').count())await act(id)
      }
      await act('shop-leave')
    }else if(r.phase==='camp'){
      console.log('轮末',r.cycle+1,'模拟秒',r.time.toFixed(1),'真实秒',((performance.now()-start)/1000).toFixed(1),'累计点击',clicks,'关间停顿',stops)
      if(r.cycle===2)break
      if(r.actors[0].hp<r.actors[0].maxHp-14&&await button('camp-heal').count())await act('camp-heal')
      if(r.upgrades.length<6)await act('camp-take')
      await act('camp-leave')
    }else throw Error(r.phase)
  }
  const lastRun=await read()
  assert.equal(lastRun.phase,'camp')
  assert.equal(lastRun.cycle,2)
  await page.reload()
  await page.locator('.camp').waitFor()
  assert.deepEqual(await read(),lastRun)
  assert.deepEqual(errors,[])
  console.log('Chrome '+browser.version()+' 断网 320 低占用 3× 无尽 185 · 连打三轮后重载一致')
}finally{await browser.close()}
