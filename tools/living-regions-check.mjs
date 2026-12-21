// Chrome 实拍验收：长时固定步探索外层区域、广域地域列表与跟拍远方生灵。
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'

const dir='.tmp/v2',root=pathToFileURL(dir+'/index.html').href
await mkdir(dir+'/screenshots',{recursive:true});await mkdir(dir+'/reports',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const report={errors:[],runs:[],chrome:browser.version()}
const context=await browser.newContext({offline:true})
context.on('page',p=>{
  p.on('pageerror',e=>report.errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith(root)&&!r.url().startsWith('file:'))report.errors.push(r.url())})
  p.on('dialog',d=>d.accept())
})
const snap=async(p,name)=>{
  await p.waitForTimeout(320)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),name+' 页面溢出')
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],#targeting:not([hidden])')].every(d=>d.scrollWidth<=d.clientWidth+1)),name+' 面板横向溢出')
  await p.screenshot({path:dir+'/screenshots/'+name+'.png'})
}
async function run(width,height){
  const p=await context.newPage()
  await p.setViewportSize({width,height})
  p.setDefaultTimeout(15000)
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  // 推进 30 个模拟分钟：前期取得星枝弓，随后踏勘并发现外层地标。
  await p.evaluate(()=>valley.advance(30*1800))
  await p.waitForTimeout(220)
  const state=await p.evaluate(()=>valley.read())
  const w=state.w
  assert.equal(state.version,11)
  assert.equal(w.actors.length,44)
  assert.ok(w.bow,'长时模拟应取得星枝弓')
  const outerSeen=w.sites.slice(13).filter(s=>s.seen).length
  assert.ok(outerSeen>=3,'应实际发现多个外层地标，实际 '+outerSeen)
  assert.ok(w.mind.surveyed.some(i=>i>=12),'应完成外层踏勘')
  // 打开世界面板，核对广域地域与按区域分组的外层跟拍项。
  await p.click('#log')
  await p.waitForSelector('dialog[open]')
  const regionDetails=p.locator('details',{hasText:'广域地域'})
  await regionDetails.locator('summary').click()
  const regions=await p.locator('[id^="region-"]').count()
  assert.ok(regions>=9,'应列出外层地域')
  const watch=p.locator('dialog [id^="watch-"]').filter({hasText:/翠冠密林|霜脊山脉|月镜湖|风语草原|黑牙|望河城|古王遗庭/}).first()
  assert.ok(await watch.count(),'观察列表应包含外层区域生灵')
  const watchId=await watch.getAttribute('id')
  await snap(p,'regions-log-'+width)
  await watch.click()
  await p.waitForTimeout(1100)
  assert.equal((await p.evaluate(()=>valley.info())).mode,'watch')
  const watched=await p.evaluate(()=>valley.info())
  await snap(p,'regions-watch-'+width)
  // 地域按钮可定位到远方聚落/山脉，镜头自由观察。
  await p.click('#log');await p.waitForSelector('dialog[open]')
  await p.locator('details',{hasText:'广域地域'}).locator('summary').click()
  const city=p.locator('#region-8')
  if(await city.count())await city.click()
  await p.waitForTimeout(900)
  await snap(p,'regions-city-'+width)
  report.runs.push({width,height,outerSeen,surveyed:w.mind.surveyed.length,actors:w.actors.length,watchId,watchedMode:watched.mode,outerAlive:w.actors.slice(13).filter(a=>a.hp).length})
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/regions-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
