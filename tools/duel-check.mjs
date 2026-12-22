import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import { Duel } from '../src/game/duel.ts'

const dir='.tmp/v11/',url=name=>pathToFileURL(dir+name+'.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const errors=[],report=[]
const p=await browser.newPage({offline:true,viewport:{width:1012,height:834}})
p.setDefaultTimeout(10000)
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(!r.url().startsWith(pathToFileURL(dir).href))errors.push(r.url())})
const cdp=await p.context().newCDPSession(p)
const read=()=>p.evaluate(()=>duelPreview.read())
const seek=n=>p.evaluate(n=>duelPreview.seek(n),n)
const shot=name=>p.screenshot({path:dir+'screenshots/'+name+'.png'})
async function open(name){
  await p.goto(url(name)+'?capture')
  await p.waitForSelector('body[data-ready]')
  assert.equal(await p.evaluate(()=>localStorage.length),0)
}
const setup=async(hero,formation,plan,seed)=>{
  await p.evaluate(({hero,formation,plan,seed})=>{
    for(const e of document.querySelectorAll('article .hero-pick')) e.value=hero
    const right=document.querySelector('article:last-child')
    right.querySelector('.formation').value=formation
    right.querySelector('.plan').value=plan
    document.querySelector('#seed').value=seed
    document.querySelector('#restart').click()
    duelPreview.seek(0)
  },{hero,formation,plan,seed})
}
try{
  for(const [name,formation] of [['original','original'],['dynamic-combat','limited'],['comparison','limited']]){
    await open(name)
    assert.equal(await p.locator('canvas').count(),name==='comparison'?2:1)
    assert.equal((await read()).panels.at(-1).formation,formation)
  }
  await open('index')
  await p.click('[data-mode=roles]')
  await seek((await read()).end)
  assert.equal(await p.textContent('#play'),'重播')
  await p.click('#back')
  assert.equal(await p.textContent('#play'),'继续')
  await p.click('#turn')
  const turn=await read()
  assert.ok(turn.playing && turn.frame>=381 && turn.frame<429)
  await p.check('#clean')
  for(const frame of [118,270,405,422,448,460,464,473,477,480,484,491,521,637,765,815,839,865]){
    await seek(frame)
    await shot('roles-42-'+frame)
  }
  await p.uncheck('#clean')
  await p.check('#debug')
  await seek(449)
  await shot('intent-42')
  const saved=await read()
  await p.waitForTimeout(200)
  assert.deepEqual(await read(),saved)
  await p.click('#step')
  assert.equal((await read()).frame,450)
  await p.click('#back')
  assert.deepEqual((await read()).panels,saved.panels)
  await p.uncheck('#debug')
  await p.click('[data-mode=compare]')
  for(const hero of ['knight','priest']) for(const seed of [42,49,55,185]){
    for(const [formation,strategy] of [['fixed','pair'],['limited','nearest'],['limited','pair'],['limited','threat'],['limited','class']]){
      await setup(hero,formation,strategy,seed)
      const {end}=await read()
      if(seed===42 && strategy==='class'){
        await seek(458)
        await shot('compare-'+hero)
      }
      await seek(end)
      const result=await read()
      for(const [i,side] of result.panels.entries()){
        const d=new Duel(seed,hero,i?formation:'original',i?strategy:'nearest')
        while(d.run.phase==='battle') d.step()
        assert.deepEqual([side.rng,side.hp,side.step,side.shot],[d.run.rng,d.run.actors[0].hp,d.frame,d.shots])
      }
      report.push(result)
    }
  }
  await p.click('[data-mode=tactics]')
  await setup('knight','limited','threat',42)
  await seek(520)
  await shot('nearest-vs-threat')
  for(const seed of [55,185]){
    await setup('priest','limited','class',seed)
    await seek(378)
    await shot('priest-'+seed)
  }
  await setup('knight','limited','threat',42)
  for(const width of [480,320]){
    await p.setViewportSize({width,height:width*9/8})
    await p.click('#focus')
    await seek(459)
    for(const state of ['left','right']){
      await p.click('#swap')
      assert.equal(await p.locator('[data-side='+state+']').getAttribute('aria-pressed'),'true')
      assert.equal((await read()).frame,459)
    }
    for(const low of [false,true]){
      await p.evaluate(low=>{
        const box=document.querySelector('#low')
        if(box.checked!==low) box.click()
      },low)
      await seek(459)
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight))
      await shot('focus-'+width+'-'+(low?'low':'high'))
    }
    await p.click('#focus')
    await p.click('[data-side=left]')
    await p.click('[data-side=right]')
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  await p.setViewportSize({width:1012,height:834})
  await p.click('[data-mode=solo]')
  assert.equal(await p.locator('canvas').count(),1)
  await p.selectOption('article:last-child .formation','original')
  assert.equal(await p.inputValue('article:last-child .plan'),'nearest')
  await p.selectOption('article:last-child .formation','limited')
  assert.equal(await p.inputValue('article:last-child .plan'),'class')
  for(const speed of [1,2,3]){
    await setup('priest','limited','class',42)
    await p.click('[data-speed="'+speed+'"]')
    await seek(425)
    await p.click('#play')
    await p.waitForFunction(()=>duelPreview.read().frame>=505)
    await p.click('#play')
    const s=await read(),d=new Duel(42,'priest','limited','class')
    while(d.frame<s.frame) d.step()
    const v=s.panels[0]
    assert.deepEqual([v.rng,v.hp,v.x,v.z],[d.run.rng,d.run.actors[0].hp,d.run.actors[0].x,d.run.actors[0].z])
  }
  const samples=[]
  for(let i=0;i<20;i++){
    await setup('knight','limited','class',42)
    await seek(453)
    await cdp.send('HeapProfiler.collectGarbage')
    const {usedSize}=await cdp.send('Runtime.getHeapUsage')
    const {geometries,textures,programs}= (await read()).panels[0]
    samples.push({geometries,textures,programs,heap:+(usedSize/1048576).toFixed(2)})
  }
  for(const key of ['geometries','textures','programs']) assert.equal(samples[1][key],samples.at(-1)[key])
  assert.deepEqual(errors,[])
  assert.equal(await p.evaluate(()=>localStorage.length),0)
  assert.doesNotMatch(readFileSync('dist/legacy/index.html','utf8'),/duelPreview|duel-[12]|离开瞄线|限次弩手|arbalest/)
  writeFileSync(dir+'reports/browser.json',JSON.stringify({errors,report,samples}))
  console.log('离线浏览器与 Node 同步通过',report.length,'组；20 次重开',samples[1],samples.at(-1))
}finally{await browser.close()}
