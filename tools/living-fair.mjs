/** Chrome 离线验收。仅通过游戏 UI 操作。capture 用来固定观察时点，probe 核对真实关闭重开。 */
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {makeLand,height} from '../src/living/map.ts'

const dir='.tmp/v2/',url=pathToFileURL(dir+'index.html').href,l=makeLand(42)
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--allow-file-access-from-files','--disable-web-security','--enable-unsafe-swiftshader']})
const errors=[],results=[]
async function verify(width){
  const size={width,height:width===480?540:360}
  const ctx=await browser.newContext({viewport:size,offline:true})
  ctx.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('外部请求')})
  ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept())})
  const p=await ctx.newPage()
  p.setDefaultTimeout(9000)
  const read=()=>p.evaluate(()=>valley.read())
  const advance=n=>p.evaluate(n=>valley.advance(n),n)
  const wait=(ms=950)=>p.waitForTimeout(ms)
  const click=async(...ids)=>{for(const id of ids)await p.click('#'+id)}
  const snap=async name=>{
    await wait(200)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      [...document.querySelectorAll('dialog[open],#targeting:not([hidden])')].every(e=>e.scrollWidth<=e.clientWidth+1)),name)
    await p.screenshot({path:dir+'screenshots/fair-'+name+'-'+width+'.png'})
  }
  await p.goto(url+'?capture&seed=42')
  await p.waitForSelector('body[data-ready]')
  await advance(32*30)
  await click('oracle')
  await snap('advice')
  assert.ok(await p.locator('[data-choice-id$="-home"]').count())
  await click('close')
  await advance(160*30)
  await snap('frame')
  await click('home')
  await snap('project')
  await click('close')
  await advance(108*30)
  const marks=[]
  for(let i=1;i<=6;i++){
    if(i>1)await advance(300*30)
    await click('locate')
    await wait(1200)
    const {w}=await read()
    const v=w.village
    marks.push({t:w.time,plots:v.plots.map(p=>[p.kind,p.level,p.uses]),trades:w.society.trades,
      harvests:v.npc.harvests,parcels:v.npc.parcels,latest:v.history[0],work:v.motion})
    if([1,3,6].includes(i))await snap('min'+i*5)
  }
  const {w}=await read()
  assert.ok(w.village.plots.some(b=>b.kind==='market'&&b.uses))
  await click('home')
  await snap('home')
  await click('farmer')
  await snap('farmer')
  await click('watch-101')
  await wait()
  await snap('follow')
  await p.keyboard.press('h');await snap('hidden');await p.keyboard.press('Escape')
  await click('locate')
  await wait()
  await click('powers','creative')
  await p.click('#nature summary')
  await snap('nature')
  await click('power-pond','radius')
  await p.mouse.move(width/2,size.height/2)
  await wait()
  await snap('brush')
  await p.keyboard.press('Escape')
  await click('atlas')
  await wait(1200)
  const scale=width/Math.min(90,Math.max(61,43*width/Math.max(200,size.height-154)))
  const coord=({x,z})=>{
    const h=height(l,x,z),len=Math.hypot(.36,1),mag=Math.hypot(len,1.18)
    return [width/2+(x-.36*z)/len*scale,size.height/2+((.36*x+z)*1.18/len-h*len)*scale/mag]
  }
  const field=w.village.plots.find(a=>a.kind==='field')
  const cast=async(k,pnt)=>{
    const n=(await read()).w.divine.revision
    await click('powers')
    if(k!=='shower')await p.click('#nature summary')
    await click('power-'+k)
    await wait()
    const a=coord(pnt)
    await p.mouse.move(...a)
    await wait(170)
    await p.mouse.click(...a)
    await wait(300)
    const after=await read()
    if(after.w.divine.revision===n)throw Error(k+' '+await p.innerText('#aim-hint'))
    await wait()
    await snap(k)
    if(k!=='vein'){await click('atlas');await wait(1000)}
  }
  await cast('shower',field)
  await cast('pond',{x:6,z:9})
  await cast('forest',l.sites[3])
  await cast('vein',l.sites[5])
  const before=await read()
  assert.ok(before.w.divine.terrain.length===1&&Object.keys(before.w.divine.bounties).length===2)
  const file=p.waitForEvent('download')
  await click('settings','export','close')
  const buffer=await readFile(await (await file).path())
  await p.close()
  await ctx.addInitScript(()=>{
    const start=()=>{
      if(window.valley)window.firstState=valley.read()
      else requestAnimationFrame(start)
    }
    start()
  })
  let q=await ctx.newPage()
  const open=async()=>{
    await q.goto(url+'?probe')
    await q.waitForFunction(()=>!!window.firstState)
  }
  await open()
  await q.click('#llm-skip')
  await q.click('#settings')
  await q.setInputFiles('#file',{name:'fair.json',mimeType:'application/json',buffer})
  await q.waitForSelector('dialog',{state:'hidden'})
  for(let i=0;i<3;i++){
    await q.waitForTimeout(500)
    await q.click('#pause')
    const saved=await q.evaluate(()=>valley.read())
    assert.ok(saved.w.divine.terrain.length===1&&saved.w.village.plots.length===before.w.village.plots.length)
    await q.close()
    q=await ctx.newPage()
    await open()
    assert.deepEqual(await q.evaluate(()=>window.firstState),saved)
  }
  results.push({width,marks,reloads:3,terrain:before.w.divine.terrain,events:before.w.divine.events.slice(0,4)})
  await ctx.close()
  console.log(width,'双尺寸家园、神力、三次重开通过')
}
try{
  await verify(480)
  await verify(320)
  assert.deepEqual(errors,[])
}finally{
  await writeFile(dir+'reports/fair.json',JSON.stringify({errors,results},null,2))
  await browser.close()
}
