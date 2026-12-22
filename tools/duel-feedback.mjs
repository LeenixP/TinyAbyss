import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdirSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'

// 用正式入口的合法输入看第一锤和点灯。保留候选 HTML 时，同步核对每个采样点的完整 Run。
const dir='.tmp/v11/screenshots'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const errors=[]
async function observe(file,capture){
  const p=await browser.newPage({offline:true,viewport:{width:480,height:540}})
  p.on('pageerror',e=>errors.push(e.message))
  const click=id=>p.locator('[data-action="'+id+'"]').first().click()
  const read=()=>p.evaluate(()=>preview.read())
  const samples=[]
  async function step(frames){
    const r=await p.evaluate(n=>{preview.advance(n);return preview.read()},frames)
    samples.push(r)
    return r
  }
  async function shot(mark){
    if(capture) await p.screenshot({path:dir+'/feedback-'+mark+'.png'})
  }
  async function start(seed){
    await p.goto(pathToFileURL(file).href+'?capture&seed='+seed)
    await p.waitForSelector('body[data-ready]')
    await click('start')
  }
  await start(14)
  for(let i=0;i<3;i++){
    assert.equal((await step(3600)).phase,'choice')
    await click('pick-0')
    if((await read()).phase!=='shop') continue
    for(const kind of ['upgrade','heal','affix']){
      const r=await read(),h=r.actors[0],n=r.shop.findIndex(x=>x.kind===kind)
      if(n<0 || (kind==='heal' && h.hp>h.maxHp*.6) || (kind==='affix' && r.affix)) continue
      if(r.shop[n].cost<=r.gold) await click('shop-buy-'+n)
    }
    await click('shop-leave')
  }
  let r=await read()
  assert.ok(r.upgrades.includes('amber'))
  for(let n=0;n<300 && !r.guard.used;n++) r=await step(1)
  assert.equal(r.keyResult.kind,'parry')
  await shot('impact')
  for(const n of [4,8,12,16,20]){
    await step(4)
    await shot('response-'+n)
  }
  await step(3600)
  for(const chase of [false,true]){
    await start(8)
    assert.equal((await step(3600)).phase,'choice')
    if(chase) await click('lantern-chase')
    await click('choice-pass')
    await click('pick-0')
    r=await step(240)
    for(let n=240;r.lantern.result==='lit' && n<365;n++){
      if(n===350){
        await shot('lifting')
        if(capture){
          await p.setViewportSize({width:320,height:360})
          await shot('lifting-320')
          await p.setViewportSize({width:480,height:540})
        }
      }
      r=await step(1)
    }
    assert.equal(r.lantern.result,chase?'quenched':'shielded')
    await shot(r.lantern.result)
    await step(13)
    await shot(r.lantern.result+'-13')
    await step(3600)
  }
  await p.close()
  return samples
}
try{
  const next=await observe('dist/legacy/index.html',true)
  const old=process.argv[2]||'.tmp/v11/v1.html'
  if(existsSync(old)){
    const base=await observe(old,false)
    assert.deepEqual(next,base)
    console.log('候选版与当前版同输入，完整 Run 一致',next.length,'个采样点')
  }else console.log('未提供候选版，只检查当前版')
  assert.deepEqual(errors,[])
  console.log('锻王首锤、截灯和传盾实拍通过')
}finally{await browser.close()}
