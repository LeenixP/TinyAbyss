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

// 30 次换房：种子 2 选首项、不在商店购买，战败后重试本局。
await page.goto(url+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas'); await page.locator('[data-action=start]').click()
const count=()=>page.evaluate(()=>{const i=preview.info();return {geometries:i.geometries,textures:i.textures,programs:i.programs}})
const rows=[(await count())]
let transitions=0,sampleDue=false
while(transitions<30){
  const phase=await page.evaluate(()=>preview.read().phase)
  if(phase==='battle')await page.evaluate(()=>preview.advance(3600))
  else if(phase==='choice'){await page.locator('[data-action=pick-0]').click();transitions++;sampleDue=transitions%3===0}
  else if(phase==='event')await page.locator('[data-action=event-skip]').click()
  // 离开商店、进入下一房并等入场特效结束后再采样：不同房间的几何数不同，采样点固定在进房之后。
  else if(phase==='shop'){await page.locator('[data-action=shop-leave]').first().click();await page.evaluate(()=>preview.advance(120));if(sampleDue){rows.push(await count());sampleDue=false}}
  else if(phase==='won'||phase==='lost')await page.locator('[data-action=same]').click()
  else throw new Error('意外阶段 '+phase)
}
const value=(k)=>rows.map(r=>r[k])
for(const k of ['geometries','textures','programs']) console.log('换房 '+k+' · '+value(k).join(' '))
// 房间里的单位数不同，几何数会随房间变化；泄漏表现为后段最大值高于前段。
const bounded=(k)=>{const v=value(k).slice(1),n=Math.max(1,Math.floor(v.length/3));return Math.max(...v.slice(-n))<=Math.max(...v.slice(0,n))+2}
const stable=['geometries','textures','programs'].every(bounded)
console.log('持续增长 · '+(stable?'未发现（30 次换房后资源数在固定区间内波动）':'疑似增长'))
assert(stable,'30 次换房资源计数持续增长')
await browser.close()
