// Chrome 实拍验收：望河城建筑、城市面板、关系与中立职业跟拍。
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'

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
async function openLog(p){
  if(!(await p.locator('dialog[open]').count())){await p.click('#log');await p.waitForSelector('dialog[open]')}
}
async function run(width,height){
  const p=await context.newPage()
  await p.setViewportSize({width,height})
  p.setDefaultTimeout(20000)
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await p.evaluate(()=>valley.advance(30*150))
  await p.waitForTimeout(220)
  const state=await p.evaluate(()=>valley.read())
  const w=state.w,c=w.city
  assert.equal(state.version,11)
  assert.equal(w.actors.length,44)
  assert.ok(c.trades>0&&c.deliveries>0,'城市应有真实交易与入库')
  assert.equal(c.citizens,6)
  assert.ok(c.facilities.wall>0&&c.facilities.gate>0&&c.facilities.market>0)
  const roles=w.actors.filter(a=>a.id>=35&&a.id<=44)
  assert.ok(roles.filter(a=>a.hp>0).length>=8,'城卫与中立单位应有人员活动')
  await openLog(p)
  const details=p.locator('details',{hasText:'望河城'}).first()
  assert.ok(await details.count(),'世界面板应显示望河城')
  if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click()
  await details.scrollIntoViewIfNeeded()
  await snap(p,'city-panel-'+width)
  const watch=p.locator('dialog [id^="watch-"]').filter({hasText:/望河城|旅行商人|独立冒险者|猎人 青羽|农人 禾谷|矿工 石鸣|工匠 木岚|流浪者 云舟/}).first()
  assert.ok(await watch.count(),'观察列表应列出望河城守卫或中立职业')
  const label=(await watch.textContent())||''
  const watchId=await watch.getAttribute('id')
  await watch.click()
  await p.waitForTimeout(1100)
  assert.equal((await p.evaluate(()=>valley.info())).mode,'watch')
  await snap(p,'city-watch-'+width)
  await openLog(p)
  const regions=p.locator('details',{hasText:'广域地域'}).first()
  if(!(await regions.evaluate(el=>el.open)))await regions.locator('summary').click()
  await p.locator('#region-8').click()
  await p.waitForTimeout(1050)
  await snap(p,'city-view-'+width)
  report.runs.push({width,height,trades:c.trades,deliveries:c.deliveries,food:c.food,wood:c.wood,ore:c.ore,goods:c.goods,coins:c.coins,citizens:c.citizens,alive:roles.filter(a=>a.hp>0).length,watchId,label})
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/city-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
