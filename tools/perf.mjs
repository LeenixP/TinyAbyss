import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import os from 'node:os'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const urls=(process.argv.slice(2).length?process.argv.slice(2):['dist/legacy/index.html']).map(path=>pathToFileURL(path).href)
const browser=await chromium.launch({channel:'chrome',headless:true,ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const page=await browser.newPage({offline:true,viewport:{width:480,height:540}})
page.setDefaultTimeout(8000)
const cdp=await page.context().newCDPSession(page)

await page.goto(urls[0]+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas')
const gpu=await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');const e=gl.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'未知'})
console.log('硬件 · '+os.cpus()[0].model+' · '+os.cpus().length+' 线程 · '+Math.round(os.totalmem()/2**30)+' GiB · '+gpu+' · Chrome '+browser.version())

function quantile(list,p){const s=[...list].sort((a,b)=>a-b);return +s[Math.min(s.length-1,Math.floor(s.length*p))].toFixed(1)}
async function frameWork(n){
  return await page.evaluate(n=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();preview.advance(1);a.push(performance.now()-t)}return a},n)
}
const soakOnly=!!process.env.TINY_ABYSS_SOAK_ONLY
const trials=new Map(urls.map(url=>[url,[]]))
for(let trial=0;trial<(soakOnly?0:3);trial++)for(const url of (trial%2?[...urls].reverse():urls)){
  const pair=[]
  for(const low of [false,true]){
    // 两档从同一个种子和模拟帧起测，避免跨越不同战斗片段。
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
    await page.goto(url+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas')
    if(low){
      await page.locator('[data-action=settings]').click()
      await page.locator('[data-action=quality]').click()
      await page.locator('[data-action=close]').first().click()
    }
    await page.locator('[data-action=start]').click()
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:8})
    await frameWork(30)
    const frames=await frameWork(180)
    pair.push(quantile(frames,.95))
    console.log(`${url} · 第 ${trial+1} 次 · ${low?'低占用':'高画质'} · CPU 8× · p50 ${quantile(frames,.5)} ms · p95 ${pair.at(-1)} ms · p99 ${quantile(frames,.99)} ms`)
  }
  trials.get(url).push(pair)
}
if(!soakOnly){
  const medians=urls.map(url=>[0,1].map(index=>quantile(trials.get(url).map(pair=>pair[index]),.5)))
  console.log('p95 三次中位值（高画质 / 低占用） · '+medians.map(pair=>pair.join(' / ')).join(' → ')+' ms')
  if(medians.length===2)console.log('p95 相对变化 · '+medians[1].map((ms,i)=>((ms/medians[0][i]-1)*100).toFixed(1)+'%').join(' / '))
}
await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})


// 换房采样：记录实际的房间切换，只在进入第二房并推进 120 帧后采样（同一房位、状态可比），共 8 次。
await page.goto(urls.at(-1)+'?capture&seed=2'); await page.waitForSelector('body[data-ready] canvas'); await page.locator('[data-action=start]').click()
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

// 正常输入和正常经济走到第 8 轮并尽量继续。用模拟已验证的种子和同一营地策略。
const evidence=process.env.TINY_ABYSS_ENDLESS_CAPTURE
if(evidence){
  await mkdir(evidence,{recursive:true})
  await page.goto(urls.at(-1)+'?capture&seed=185');await page.waitForSelector('body[data-ready] canvas')
  const act=id=>page.locator('[data-action="'+id+'"]').first().click()
  const read=()=>page.evaluate(()=>preview.read())
  const advance=n=>page.evaluate(n=>preview.advance(n),n)
  await act('settings');await act('endless');await act('close');await act('start')
  // 模拟工具的选择和成本条件来自游戏本身，恢复预览由营地按钮提供。
  let transitions=0,prior='0:0',eighth=false,sampled=-1
  const rooms=[],heap=[]
  for(let iterations=0;iterations<800;iterations++){
    const r=await read(),hero=r.actors[0],key=r.cycle+':'+r.room
    if(key!==prior){transitions++;prior=key}
    if(r.phase==='lost')break
    if(r.phase==='camp'&&r.cycle===19)break
    if(r.phase==='battle'){
      if(r.cycle===7&&r.room===2&&!eighth){
        eighth=true; await advance(180)
        await page.screenshot({path:evidence+'/e19-480-round8.png'})
        await page.setViewportSize({width:320,height:360})
        await act('settings');await act('quality');await act('close')
        await page.screenshot({path:evidence+'/e19-320-round8-low.png'})
        if(r.upgrades.length===6){
          const before=await read()
          await act('pack')
          const scroll=page.locator('.pack-body')
          assert.equal(await scroll.locator('.item').count(),7)
          assert.equal(await page.locator('.cycle-bar').isVisible(),false,'地脉不能盖在装备面板上')
          await page.screenshot({path:evidence+'/pack-six-top.png',animations:'disabled'})
          await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight})
          const result=await scroll.evaluate(el=>[el.scrollTop,el.scrollWidth-el.clientWidth])
          assert.ok(result[0]>0&&result[1]<=1)
          await page.screenshot({path:evidence+'/pack-six-bottom.png',animations:'disabled'})
          await act('close')
          assert.ok(await page.locator('.cycle-bar').isVisible())
          assert.deepEqual(await read(),before)
          console.log('320 低占用六件背包滚动量 / 横向溢出 '+result.join(' / '))
        }
        await page.setViewportSize({width:480,height:540})
        await act('settings');await act('quality');await act('close')
      }
      if(r.room===1&&r.roomTime<2&&sampled!==r.cycle){
        sampled=r.cycle
        await advance(Math.round((2-r.roomTime)*60))
        rooms.push(await count())
        if([0,4,9,14,19].includes(sampled)){
          await cdp.send('HeapProfiler.collectGarbage')
          const {usedSize}=await cdp.send('Runtime.getHeapUsage')
          const {nodes}=await cdp.send('Memory.getDOMCounters')
          heap.push([sampled+1,+(usedSize/1048576).toFixed(2),nodes])
        }
      }
      await advance(r.cycle===0||r.room===3?3600:60)
    } else if(r.phase==='choice')await act('pick-0')
    else if(r.phase==='shop'){
      for(const kind of ['upgrade','heal','affix']){
        const now=await read(),h=now.actors[0],i=now.shop.findIndex(o=>o.kind===kind)
        if(i<0||kind==='heal'&&h.hp>h.maxHp*.6||kind==='affix'&&now.affix)continue
        const offer=page.locator('[data-action="shop-buy-'+i+'"]')
        if(!await offer.locator('.price').evaluate(el=>el.classList.contains('off')))await offer.click()
      }
      await act('shop-leave')
    } else if(r.phase==='camp'){
      if(hero.hp<hero.maxHp-14&&await page.locator('[data-action="camp-heal"]').count())await act('camp-heal')
      if(r.upgrades.length<6)await act('camp-take')
      else{
        // 采用和模拟相同的计分函数，浏览器只通过正常营地按钮提交更换。
        const swap=await page.locator('[data-action^="camp-take-"]').evaluateAll(buttons=>buttons.map(b=>({id:b.dataset.action,text:b.querySelector('small').innerText})))
        const scores=swap.map(entry=>{
          if(entry.text.startsWith('失去 '))return {...entry,score:-1}
          const number=name=>Number(entry.text.match(new RegExp(name+' ([+-][0-9]+)'))?.[1]??0)
          return {...entry,score:3*number('攻击')+2*number('防御')+.1*number('生命')+12*Number(entry.text.startsWith('获得 '))}
        }).sort((a,b)=>b.score-a.score)
        if(scores[0]?.score>0)await act(scores[0].id)
      }
      await act('camp-leave')
    } else throw new Error('无尽性能样本阶段 '+r.phase)
  }
  console.log('无尽第二房强制 GC 后 [轮次, JS 堆 MiB, DOM 节点] '+JSON.stringify(heap))
  const last=await read()
  assert.equal(last.cycle,19)
  assert.equal(last.phase,'camp')
  assert.equal(transitions,79)
  assert(eighth,'无尽性能样本未抵达第 8 轮第三房')
  assert(rooms.length>=8,'长期测试至少采样八次第二房')
  const tail=rooms.slice(-4),head=rooms.slice(0,4)
  const max=(rows,k)=>Math.max(...rows.map(row=>row[k]))
  console.log('无尽同房位 GPU 样本',JSON.stringify(rooms))
  assert(['geometries','textures','programs'].every(k=>max(tail,k)<=max(head,k)+2),'无尽后段同房位资源数异常')
  console.log('无尽种子 185 · 第 '+(last.cycle+1)+' 轮 '+last.phase+' · '+transitions+' 次房间变化')
}
await browser.close()
