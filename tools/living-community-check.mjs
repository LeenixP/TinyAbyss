// Chrome 实拍验收：S06 聚落发展、城市人口上限与栖木集储备面板、禾音生产循环与旧谷家园状态。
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
  p.setDefaultTimeout(40000)
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await p.evaluate(()=>valley.advance(30*1150))
  await p.waitForTimeout(250)
  const state=await p.evaluate(()=>valley.read())
  const w=state.w,c=w.city,t=w.tribe,v=w.village,n=v.npc
  assert.equal(state.version,11)
  assert.equal(w.actors.length,44)
  assert.ok(c.citizens>=8,'城市应已随修缮添至 8 名居民，实际 '+c.citizens)
  assert.ok(c.repairs>=5,'工匠应持续修缮设施，实际 '+c.repairs)
  assert.ok(c.qimu.goods<=16,'栖木集货物不应积压')
  assert.ok(c.coins>0,'城市金币应流转')
  assert.ok(t.gathered>0&&t.repairs>0,'黑牙部落应有采集与维护')
  assert.ok(n.harvests>0&&n.parcels>0,'禾音应有收割与送干粮记录')
  assert.ok(v.plots.some(p=>p.kind==='field'&&p.uses>0),'麦田应投入使用')
  await p.click('#log')
  await p.waitForSelector('dialog[open]')
  const details=p.locator('dialog details',{hasText:'望河城'}).first()
  assert.ok(await details.count(),'世界面板应显示望河城')
  if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click()
  await details.scrollIntoViewIfNeeded()
  const text=(await details.textContent())||''
  assert.match(text,/居民/)
  assert.match(text,/栖木集/)
  await snap(p,'community-panel-'+width)
  // 禾音面板
  await p.click('#close')
  await p.click('#home')
  await p.waitForSelector('dialog[open]')
  await p.click('#farmer')
  await snap(p,'community-farmer-'+width)
  assert.ok(((await p.locator('dialog[open]').textContent())||'').includes('禾音'))
  await p.click('#close')
  // 城市镜头
  await p.click('#log')
  await p.waitForSelector('dialog[open]')
  const regions=p.locator('dialog details',{hasText:'广域地域'}).first()
  if(!(await regions.evaluate(el=>el.open)))await regions.locator('summary').click()
  await p.locator('#region-8').click()
  await p.waitForTimeout(1050)
  await snap(p,'community-city-'+width)
  report.runs.push({width,height,citizens:c.citizens,repairs:c.repairs,trades:c.trades,deliveries:c.deliveries,coins:c.coins,qimuGoods:c.qimu.goods,facilities:c.facilities,
    tribe:{alive:w.actors.filter(a=>[25,26,29,30,31,32,33,34].includes(a.id)&&a.hp>0).length,gathered:t.gathered,repairs:t.repairs},farmer:{harvests:n.harvests,parcels:n.parcels},hero:{trips:w.trips,completed:w.mind.completed}})
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/community-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
