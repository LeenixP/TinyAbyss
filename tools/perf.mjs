import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import os from 'node:os'
import assert from 'node:assert/strict'

const url=pathToFileURL('dist/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const page=await browser.newPage({offline:true,viewport:{width:480,height:540}})
page.setDefaultTimeout(8000)
const cdp=await page.context().newCDPSession(page)

await page.goto(url+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas')
const gpu=await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');const e=gl.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'未知'})
console.log('硬件 · '+os.cpus()[0].model+' · '+os.cpus().length+' 线程 · '+Math.round(os.totalmem()/2**30)+' GiB · '+gpu+' · Chrome '+browser.version())

function quantile(list,p){const s=[...list].sort((a,b)=>a-b);return +s[Math.min(s.length-1,Math.floor(s.length*p))].toFixed(1)}
async function frameWork(n){
  return await page.evaluate(n=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();preview.advance(1);a.push(performance.now()-t)}return a},n)
}
await page.locator('[data-action=start]').click()
await cdp.send('Emulation.setCPUThrottlingRate',{rate:8})
await frameWork(30) // 预热
const hi=await frameWork(180)
console.log('高画质 · CPU 8× · 帧处理 p50 '+quantile(hi,.5)+' ms · p95 '+quantile(hi,.95)+' ms · p99 '+quantile(hi,.99)+' ms')
await page.locator('[data-action=settings]').click()
await page.locator('[data-action=quality]').click()
await page.locator('[data-action=close]').first().click()
await frameWork(20)
const lo=await frameWork(180)
console.log('低占用 · CPU 8× · 帧处理 p50 '+quantile(lo,.5)+' ms · p95 '+quantile(lo,.95)+' ms · p99 '+quantile(lo,.99)+' ms')
await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})


// 换房采样：记录实际的房间切换，只在进入第二房并推进 120 帧后采样（同一房位、状态可比），共 8 次。
await page.goto(url+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas'); await page.locator('[data-action=start]').click()
const count=()=>page.evaluate(()=>{const i=preview.info();return {geometries:i.geometries,textures:i.textures,programs:i.programs}})
const rows=[]
let transitions=0,key='0:0',guard=0
while(rows.length<8&&guard++<1200){
  const s=await page.evaluate(()=>{const r=preview.read();return {phase:r.phase,key:r.cycle+':'+r.room,room:r.room}})
  if(s.key!==key){
    key=s.key;transitions++
    if(s.room===1&&s.phase==='battle'){await page.evaluate(()=>preview.advance(120));rows.push(await count());continue}
  }
  if(s.phase==='battle')await page.evaluate(()=>preview.advance(3600))
  else if(s.phase==='choice')await page.locator('[data-action=pick-0]').click()
  else if(s.phase==='event')await page.locator('[data-action=event-skip]').click()
  else if(s.phase==='shop')await page.locator('[data-action=shop-leave]').first().click()
  else if(s.phase==='won'||s.phase==='lost')await page.locator('[data-action=same]').click()
  else throw new Error('意外阶段 '+s.phase)
}
console.log('换房 '+transitions+' 次 · 第二房采样 '+rows.length+' 次')
const value=(k)=>rows.map(r=>r[k])
for(const k of ['geometries','textures','programs']) console.log('第二房 '+k+' · '+value(k).join(' '))
const bounded=(k)=>{const v=value(k),n=Math.max(1,Math.floor(v.length/3));return Math.max(...v.slice(-n))<=Math.max(...v.slice(0,n))+2}
const stable=rows.length===8&&['geometries','textures','programs'].every(bounded)
console.log('持续增长 · '+(stable?'未发现（8 次第二房采样，后段最大值不超过前段）':'疑似增长'))
assert(stable,'换房资源计数持续增长或采样不足')
await browser.close()
