// 在隔离的 file 页真实拖动绘制地形，验证预览、半径/强度、撤销、读档与窄屏布局。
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
const open=async(width,height)=>{
  const p=await context.newPage()
  await p.setViewportSize({width,height})
  await p.goto(root+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await p.waitForTimeout(1200)
  return p
}
const read=p=>p.evaluate(()=>valley.read())
const info=p=>p.evaluate(()=>valley.info())
const screen=(p,x,z)=>p.evaluate(([u,v])=>valley.screen(u,v),[x,z])
const snap=async(p,name)=>{
  await p.waitForTimeout(320)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),name+' 页面溢出')
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],#targeting:not([hidden])')].every(d=>d.scrollWidth<=d.clientWidth+1)),name+' 面板横向溢出')
  await p.screenshot({path:dir+'/screenshots/'+name+'.png'})
}
const pick=async(p,k)=>{
  await p.click('#powers')
  await p.waitForSelector('dialog[open]')
  const nature=p.locator('#nature')
  if(!(await nature.evaluate(el=>el.open)))await p.locator('#nature summary').click()
  await p.click('#power-'+k)
  await p.waitForSelector('body.aiming')
  await p.waitForTimeout(120)
}
const drag=async(p,from,to,hold)=>{
  const a=await screen(p,from[0],from[1]),b=await screen(p,to[0],to[1])
  await p.mouse.move(a.x,a.y)
  await p.mouse.down()
  await p.mouse.move((a.x+b.x)/2,(a.y+b.y)/2,{steps:8})
  await p.mouse.move(b.x,b.y,{steps:8})
  if(hold)await hold()
  await p.mouse.up()
  await p.waitForTimeout(160)
}
async function run(width,height){
  const p=await open(width,height)
  const entry={width,height}
  const initial=await read(p)
  assert.equal(initial.version,11)
  assert.equal(initial.w.divine.strokes.length,0)
  // 选择山脉：检查控件与循环，再设为 2.5 米 / 中级强度。
  await pick(p,'ridge')
  assert.equal(await p.locator('#radius').isVisible(),true)
  assert.equal(await p.locator('#strength').isVisible(),true)
  assert.equal(await p.locator('#strength').textContent(),'强度 中')
  assert.equal((await info(p)).brushRadius,1.5)
  for(const label of ['2.5 米','4 米','6 米','1.5 米']){
    await p.click('#radius')
    assert.equal((await p.locator('#radius').textContent()).trim(),label)
  }
  await p.click('#radius');assert.equal((await info(p)).brushRadius,2.5)
  await p.click('#strength');assert.equal(await p.locator('#strength').textContent(),'强度 强')
  await p.click('#strength');assert.equal(await p.locator('#strength').textContent(),'强度 轻')
  await p.click('#strength');assert.equal(await p.locator('#strength').textContent(),'强度 中')
  // 真实按住拖动：松开前只显示路径预览，不提前改地。
  let held=false
  await drag(p,[-18,10],[-12,10],async()=>{
    held=true
    assert.equal((await read(p)).w.divine.strokes.length,0,'松开前不应改地')
    const hint=await p.textContent('#aim-hint')
    assert.match(hint,/松开左键|拖动/)
    await snap(p,'terrain-preview-'+width)
  })
  assert.ok(held)
  let state=await read(p)
  assert.equal(state.w.divine.strokes.length,1)
  assert.equal(state.w.divine.strokes[0].kind,'ridge')
  assert.ok(state.w.divine.strokes[0].points.length>=2,'拖动应保留连续路径')
  assert.equal(state.w.divine.light,initial.w.divine.light-2)
  assert.equal(state.w.divine.used.ridge,state.w.time)
  entry.ridge={points:state.w.divine.strokes[0].points.length,light:state.w.divine.light}
  await snap(p,'terrain-ridge-'+width)
  // 神力面板直接撤销地形，不扣星辉。
  await p.click('#powers');await p.waitForSelector('dialog[open]')
  if(!(await p.locator('#nature').evaluate(el=>el.open)))await p.locator('#nature summary').click()
  await p.click('#power-undo');await p.waitForTimeout(180)
  state=await read(p)
  assert.equal(state.w.divine.strokes.length,0)
  assert.equal(state.w.divine.light,initial.w.divine.light-2)
  assert.equal(state.w.divine.undo.length,0)
  await p.click('#close')
  // 创造模式 + 连施：连续两条裂谷后右键结束，不消耗星辉。
  await pick(p,'canyon')
  // 进入前先切到创造模式并打开连施。
  // pick 已关闭面板并进入瞄准；右键退出后重新设置。
  await p.keyboard.press('Escape')
  await p.click('#powers');await p.waitForSelector('dialog[open]')
  await p.click('#creative')
  if(!(await p.locator('#nature').evaluate(el=>el.open)))await p.locator('#nature summary').click()
  await p.click('#power-canyon');await p.waitForSelector('body.aiming')
  await p.click('#repeat')
  const light= (await read(p)).w.divine.light
  await drag(p,[-18,10],[-12,10],async()=>{await snap(p,'terrain-canyon-preview-'+width)})
  assert.equal((await info(p)).aiming,'canyon','连施应保持瞄准')
  assert.equal((await read(p)).w.divine.strokes.length,1)
  await drag(p,[-18,12],[-16,12])
  state=await read(p)
  assert.equal(state.w.divine.strokes.length,2)
  assert.equal(state.w.divine.strokes[1].kind,'canyon')
  assert.equal(state.w.divine.light,light)
  entry.canyon={strokes:state.w.divine.strokes.length,light:state.w.divine.light}
  await p.mouse.click(width/2,height/2,{button:'right'})
  await p.waitForSelector('body:not(.aiming)')
  await snap(p,'terrain-canyon-'+width)
  // 导出的世界能在新页面原样恢复，随后键盘撤销最近一条。
  const saved=JSON.stringify(state)
  const q=await open(width,height)
  await q.click('#settings')
  await q.setInputFiles('#file',{name:'terrain.json',mimeType:'application/json',buffer:Buffer.from(saved)})
  await q.waitForSelector('dialog',{state:'hidden'})
  await q.waitForTimeout(180)
  const loaded=await read(q)
  assert.equal(loaded.w.divine.strokes.length,2)
  assert.deepEqual(loaded.w.divine.strokes,state.w.divine.strokes)
  assert.equal(loaded.w.divine.creative,true)
  await q.screenshot({path:dir+'/screenshots/terrain-reload-'+width+'.png'})
  await q.keyboard.press('Control+z')
  await q.waitForTimeout(120)
  assert.equal((await read(q)).w.divine.strokes.length,1,'读档后应可撤销最近笔迹')
  // 保护区（家园附近）拒绝施放并给出提示，不污染笔迹。
  await pick(q,'ridge')
  const home=await screen(q,-14,6.5)
  await q.mouse.click(home.x,home.y)
  await q.waitForTimeout(150)
  assert.equal((await read(q)).w.divine.strokes.length,1)
  assert.match(await q.textContent('#hint'),/避开|有人/)
  await q.keyboard.press('Escape')
  await q.close()
  entry.ok=true
  report.runs.push(entry)
  await p.close()
}
try{
  await run(480,540)
  await run(320,360)
  assert.deepEqual(report.errors,[])
  console.log(report.runs)
}finally{
  await writeFile(dir+'/reports/terrain-browser.json',JSON.stringify(report,null,2))
  await browser.close()
}
