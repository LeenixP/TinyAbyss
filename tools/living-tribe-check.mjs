// Chrome 实拍验收：黑牙部落营地建筑、职业成员、状态面板与跟拍。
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
async function run(width,height){
  const p=await context.newPage()
  await p.setViewportSize({width,height})
  p.setDefaultTimeout(15000)
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await p.evaluate(()=>valley.advance(30*120))
  await p.waitForTimeout(200)
  const state=await p.evaluate(()=>valley.read())
  const w=state.w,t=w.tribe
  assert.equal(state.version,10)
  assert.equal(w.actors.length,34)
  assert.equal(t.collapsed,false)
  assert.ok(t.gathered>0,'部落应已有真实采集产出')
  const roles=w.actors.filter(a=>[25,26,29,30,31,32,33,34].includes(a.id))
  assert.equal(roles.filter(a=>a.hp>0).length,8)
  await p.click('#log');await p.waitForSelector('dialog[open]')
  const details=p.locator('details',{hasText:'黑牙部落'}).first()
  assert.ok(await details.count(),'世界面板应显示黑牙部落')
  if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click()
  await details.scrollIntoViewIfNeeded()
  await snap(p,'tribe-panel-'+width)
  const watch=p.locator('dialog [id^="watch-"]').filter({hasText:/黑牙首领|黑牙战士|黑牙弓手|黑牙采集者|黑牙巡逻者/}).first()
  assert.ok(await watch.count(),'跟拍列表应显示黑牙职业成员')
  const label=(await watch.textContent())||''
  const watchId=await watch.getAttribute('id')
  await watch.click()
  await p.waitForTimeout(1150)
  assert.equal((await p.evaluate(()=>valley.info())).mode,'watch')
  await snap(p,'tribe-watch-'+width)
  await p.click('#log');await p.waitForSelector('dialog[open]')
  const regions=p.locator('details',{hasText:'广域地域'}).first()
  if(!(await regions.evaluate(el=>el.open)))await regions.locator('summary').click()
  await p.locator('#region-7').click()
  await p.waitForTimeout(1000)
  await snap(p,'tribe-camp-'+width)
  report.runs.push({width,height,gathered:t.gathered,food:t.food,wood:t.wood,ore:t.ore,hut:Math.round(t.facilities.hut),store:Math.round(t.facilities.store),watch:Math.round(t.facilities.watch),palisade:Math.round(t.facilities.palisade),watchId,label})
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/tribe-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
