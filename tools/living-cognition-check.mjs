// Chrome 实拍验收：S07 真实施法后禾音的新认识/信仰面板、神迹记录与英雄目睹危险的紧张状态。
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
  await p.waitForTimeout(300)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),name+' 页面溢出')
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],#targeting:not([hidden])')].every(d=>d.scrollWidth<=d.clientWidth+1)),name+' 面板横向溢出')
  await p.screenshot({path:dir+'/screenshots/'+name+'.png'})
}
async function run(width,height){
  const p=await context.newPage()
  await p.setViewportSize({width,height})
  p.setDefaultTimeout(30000)
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await p.evaluate(()=>valley.advance(30))
  const at=async()=>{const s=await p.evaluate(()=>valley.read());return s.w}
  const screen=async()=>{const w=await at();return p.evaluate(({x,z})=>valley.screen(x,z),{x:w.hero.x,z:w.hero.z})}
  // 甘霖落在洛安与禾音身边
  await p.click('#powers');await p.waitForSelector('#power-shower');await p.click('#power-shower')
  await p.waitForSelector('body.aiming');await p.waitForTimeout(420)
  const pos=await screen()
  await p.mouse.move(pos.x,pos.y);await p.mouse.click(pos.x,pos.y)
  await p.waitForSelector('body:not(.aiming)')
  const w1=await at()
  assert.ok(w1.village.faith>0,'禾音或洛安目击甘霖后应增长信仰')
  assert.ok(w1.village.npc.memory.some(e=>e.text.includes('守护神')),'禾音应记下具体的守护神见闻')
  assert.ok(w1.village.history.some(e=>e.text.includes('亲眼看见守护神')),'禾音的新认识应写入聚落历史')
  assert.ok(w1.divine.events[0].kind==='shower'&&w1.divine.events[0].hero,'洛安应真实目睹甘霖')
  // 禾音面板：信仰/畏惧与见闻
  await p.click('#home');await p.waitForSelector('dialog[open]');await p.click('#farmer')
  const farmerText=(await p.locator('dialog[open]').textContent())||''
  assert.match(farmerText,/对守护神/)
  assert.match(farmerText,/信仰/)
  assert.match(farmerText,/守护神听见了/)
  await snap(p,'cognition-farmer-'+width)
  await p.click('#close')
  // 世界面板神迹记录
  await p.click('#log');await p.waitForSelector('dialog[open]')
  const wonders=p.locator('#wonders')
  assert.ok(await wonders.count(),'世界面板应有神迹记录')
  if(!(await wonders.evaluate(el=>el.open)))await wonders.locator('summary').click()
  const wonderText=(await wonders.textContent())||''
  assert.match(wonderText,/甘霖/)
  assert.match(wonderText,/洛安/)
  assert.match(wonderText,/目睹/)
  await snap(p,'cognition-wonders-'+width)
  await p.click('#close')
  // 落雷在洛安身边落下：目睹后紧张，禾音受惊留下记忆，远处城镇不知情
  await p.click('#powers');await p.waitForSelector('#power-bolt');await p.click('#power-bolt')
  await p.waitForSelector('body.aiming');await p.waitForTimeout(420)
  const pos2=await screen()
  await p.mouse.move(pos2.x,pos2.y);await p.mouse.click(pos2.x,pos2.y)
  await p.waitForSelector('body:not(.aiming)')
  await p.evaluate(()=>valley.advance(30))
  const w2=await at()
  assert.equal(w2.divine.events[0].kind,'bolt')
  assert.equal(w2.divine.events[0].hero,true)
  assert.ok(w2.mind.memories.some(e=>e.kind==='miracle'),'洛安应记得目睹的落雷')
  assert.ok(['紧张','沮丧'].includes(w2.mind.mood),'目睹近身落雷后不应平静如常，实际 '+w2.mind.mood)
  assert.ok(w2.village.npc.fearUntil>w2.time,'禾音应被近处雷击吓到')
  assert.ok(w2.log.some(e=>e.text.includes('雷声')||e.text.includes('落雷')||e.text.includes('守护神')))
  await snap(p,'cognition-shock-'+width)
  report.runs.push({width,height,faith:w1.village.faith,npcMemory:w1.village.npc.memory[0]?.text,events:w2.divine.events.slice(0,2).map(e=>({kind:e.kind,hero:e.hero,merchant:e.merchant})),mood:w2.mind.mood,heroHp:w2.hero.hp,memories:w2.mind.memories.slice(0,2).map(e=>e.text)})
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/cognition-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
