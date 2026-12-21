import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// 与实钟录像分开跑。按批提交，主动 GC 后看存活堆，不把 CPU 提交时间当作 GPU 帧时。
const root=pathToFileURL('.tmp/v2/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try{
  const p=await browser.newPage({offline:true,viewport:{width:480,height:540}})
  const errors=[],samples=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith(root))errors.push(r.url())})
  await p.goto(root+'?capture&seed=42')
  const client=await p.context().newCDPSession(p)
  for(const index of [0,1,2,3,4]){
    if(index===0){
      await p.click('#atlas')
      await p.waitForTimeout(1000)
    }
    const metrics=await p.evaluate(()=>{
      const samples=[]
      let peak=0,near=0
      // 每批 5 分钟模拟、150 次全图渲染。所有角色都在画面范围内。
      for(let i=0;i<150;i++){
        const start=performance.now()
        valley.advance(60)
        samples.push(performance.now()-start)
        const {w}=valley.read()
        peak=Math.max(peak,valley.info().triangles)
        near=Math.max(near,w.actors.filter(a=>a.hp&&Math.hypot(a.x-w.hero.x,a.z-w.hero.z)<6).length)
      }
      const {w}=valley.read()
      samples.sort((a,b)=>a-b)
      return {time:Math.round(w.time),trips:w.trips,peak,near,batchMs95:samples[142],...valley.info().memory}
    })
    await client.send('HeapProfiler.collectGarbage')
    const heap=await client.send('Runtime.getHeapUsage')
    const nodes=await client.send('Memory.getDOMCounters')
    samples.push({...metrics,heap:heap.usedSize,backing:heap.backingStorageSize,nodes:nodes.nodes})
  }
  await p.setViewportSize({width:1280,height:720})
  await p.click('#hero')
  await p.waitForTimeout(1100)
  await p.mouse.move(700,300)
  await p.mouse.down()
  await p.mouse.move(370,280,{steps:20})
  await p.mouse.up()
  await p.waitForTimeout(1000)
  assert.equal(await p.evaluate(()=>valley.info().mode),'free')
  await p.screenshot({path:'.tmp/v2/screenshots/pan-wide.png'})
  await p.close()
  const active=await browser.newPage({offline:true,viewport:{width:480,height:540}})
  await active.goto(root+'?probe')
  // 合成事件仅验证页面分支，不代替操作系统最小化测试。
  if(await active.locator('#llm-skip').isVisible())await active.click('#llm-skip')
  const visibility=await active.evaluate(async()=>{
    const sleep=()=>new Promise(done=>setTimeout(done,700))
    const t=()=>valley.read().w.time
    const before=t()
    dispatchEvent(new Event('blur'))
    await sleep()
    const blurred=t()
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    await sleep()
    const hidden=t()
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    await sleep()
    return {before,blurred,hidden,visible:t()}
  })
  assert.ok(visibility.blurred>visibility.before&&visibility.hidden===visibility.blurred&&visibility.visible>visibility.hidden)
  await writeFile('.tmp/v2/reports/perf.json',JSON.stringify({samples,visibility,errors},null,2))
  console.table(samples)
  console.log(visibility)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
