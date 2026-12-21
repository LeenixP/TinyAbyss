import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='.tmp/v11', root=pathToFileURL(dir+'/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const small=process.argv.includes('--small')
const name=small?'corner-320-3x':'roles-480-1x'
const size=small?{width:320,height:360}:{width:1012,height:834}
const seconds=small?62:302
await mkdir(dir+'/videos',{recursive:true})
try{
  const p=await browser.newPage({offline:true,viewport:size,recordVideo:{dir:dir+'/videos',size}})
  const errors=[],samples=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith(root)) errors.push(r.url())})
  await p.goto(root+'?capture')
  await p.waitForSelector('body[data-ready]')
  if(small) await p.click('#focus')
  await p.click('[data-mode='+(small?'solo':'roles')+']')
  await p.check('#loop')
  if(small){
    await p.check('#low')
    await p.click('[data-speed="3"]')
    await p.selectOption('article:last-child .hero-pick','priest')
    await p.evaluate(()=>{document.querySelector('#seed').value='185'})
  }else await p.check('#clean')
  await p.evaluate(small=>{
    document.querySelector('#restart').click()
    if(small) document.querySelector('#focus').click()
    window.startTime=performance.now()
  },small)
  const begin=performance.now()
  const marks=small?[3,18,39,60]:[7.6,8.2,12,60,120,180,240,300]
  while(performance.now()-begin<seconds*1000){
    const sample=await p.evaluate(()=>({time:(performance.now()-window.startTime)/1000,...duelPreview.read(),
      overflow:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]}))
    samples.push(sample)
    if(marks.length && sample.time>=marks[0]){
      const mark=marks.shift()
      await p.screenshot({path:dir+'/screenshots/'+name+'-'+mark+'.png'})
      console.log(name,mark,sample.seed,sample.frame,sample.overflow)
    }
    await p.waitForTimeout(200)
  }
  const video=p.video()
  await p.close()
  await rename(await video.path(),dir+'/videos/'+name+'.webm')
  await writeFile(dir+'/reports/'+name+'.json',JSON.stringify({samples,errors}))
  assert.deepEqual(errors,[])
  assert.ok(samples.every(s=>s.playing && s.overflow[0]===0))
  assert.ok(samples.at(-1).time>=seconds-1)
  console.log('完成',name,samples.length,'采样，涉及',new Set(samples.map(s=>s.seed)).size,'种子')
}finally{await browser.close()}
