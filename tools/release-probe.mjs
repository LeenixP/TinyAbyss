// 可选参数为对照版 HTML。截图只写入独立目录。所有操作使用临时浏览器上下文。
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'

const dir='.tmp/release'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try {
  const page=await browser.newPage({offline:true,viewport:{width:480,height:540}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
  const act=id=>page.locator('[data-action="'+id+'"]').first().click()
  const advance=n=>page.evaluate(n=>{preview.advance(n);return preview.read()},n)
  const shoot=name=>page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
  const current=pathToFileURL('dist/legacy/index.html').href
  for (const path of [...process.argv.slice(2),'dist/legacy/index.html']){
    const url=pathToFileURL(path).href, version=url===current?'after':'before'
    await page.goto(url+'?capture&seed=32')
    await act('start')
    for (const card of ['echo','ice']){
      const c=await advance(3600)
      assert.equal(c.phase,'choice')
      await act('pick-'+c.choices.indexOf(card))
      for(const kind of ['upgrade','heal','affix']){
        const s=await advance(0), h=s.actors[0], i=s.shop.findIndex(o=>o.kind===kind)
        if(i<0||kind==='heal'&&h.hp>h.maxHp*.6||kind==='affix'&&s.affix)continue
        const id='shop-buy-'+i
        if(!await page.locator('[data-action="'+id+'"] .price.off').count())await act(id)
      }
      await act('shop-leave')
    }
    const metrics=await page.evaluate(()=>{
      const series=[]
      for(let f=1;f<=120;f++){
        preview.advance(1)
        const {calls,triangles,geometries}=preview.info()
        series.push({f,calls,triangles,geometries})
        if(document.querySelector('.float.damage.merged'))return {impact:series.at(-1),peak:series.reduce((a,b)=>b.calls>a.calls?b:a)}
      }
    })
    assert.ok(metrics)
    console.log(version,'种子 32 第三房满配群雷',metrics)
    await shoot(version+'-arc')
    for(const dt of [3,4,7,10]){
      const r=await advance(dt)
      await shoot(version+'-arc-'+Math.round(r.roomTime*60))
    }
  }

  // 真实时钟 3×。无头 Chrome 最小化不改变可见性，因此在此页模拟 hidden 及其事件，保留真实帧循环。
  await page.goto(current)
  await act('speed');await act('speed');await act('start')
  await page.waitForTimeout(950)
  const visibility=hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{value,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)
  const time=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tiny-abyss.v1')).run.time)
  await page.evaluate(()=>{window.changes=[];document.addEventListener('visibilitychange',()=>changes.push([document.hidden,JSON.parse(localStorage.getItem('tiny-abyss.v1')).run.time]))})
  await visibility(true)
  await page.waitForTimeout(1700)
  await visibility(false)
  const changes=await page.evaluate(()=>changes)
  assert.deepEqual(changes.map(x=>x[0]),[true,false])
  assert.equal(changes[0][1],changes[1][1])
  await page.waitForTimeout(420)
  await act('pause')
  const after=await time()
  assert.ok(after>changes[1][1] && after-changes[1][1]<3)
  console.log('3× 模拟页面隐藏与恢复时保存的模拟秒数',changes,'继续后',after.toFixed(2))

  // 直接打包项目音源，用离线上下文合成固定长度的单声道电平样本，不调用系统扬声器。
  const built=await build({entryPoints:['src/engine/sound.ts'],bundle:true,write:false,format:'iife',globalName:'TinyAudio'})
  const audio=await browser.newPage({offline:true})
  await audio.addScriptTag({content:built.outputFiles[0].text})
  const values=await audio.evaluate(async()=>{
    const rows=[]
    for(const cues of [[],['hurt'],['slam'],['bolt','bolt','bolt','hit','crit','frost','kill','coin'],['parry','guard','hit'],['ward']]){
      const context=new OfflineAudioContext(1,48000,48000)
      window.AudioContext=function(){return context}
      const sound=new TinyAudio.Sound()
      sound.play('hit')
      if(sound.enabled||sound.played)throw Error('未默认静音')
      sound.setEnabled(true)
      for(const id of cues)sound.play(id)
      const data=(await context.startRendering()).getChannelData(0)
      let peak=0,power=0
      for(const x of data){peak=Math.max(peak,Math.abs(x));power+=x*x}
      rows.push([cues.join('+')||'ambient',sound.played,+peak.toFixed(4),+Math.sqrt(power/data.length).toFixed(4)])
    }
    return rows
  })
  assert.equal(values[3][1],6)
  assert.ok(values.every(row=>row[2]<1&&row[3]>0))
  console.log('48 kHz 单声道一秒，音色 / 实际次数 / 峰值 / RMS',JSON.stringify(values))
  assert.deepEqual(errors,[])
} finally {await browser.close()}
