import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile,rename} from 'node:fs/promises'
import assert from 'node:assert/strict'

const small=process.argv.includes('--small')
const dir='.tmp/v2',root=pathToFileURL(dir+'/index.html').href
const size=small?{width:320,height:360}:{width:480,height:540}
const build=process.argv.includes('--build')
const village=build||process.argv.includes('--village')
const name=build?'house-480-1x':village?(small?'fair-320-4x':'fair-480-1x'):small?'oracle-320-4x':'oracle-480-1x'
const duration=build?248:village?(small?474:1815):small?605:315
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try{
  const p=await browser.newPage({offline:true,viewport:size,recordVideo:{dir:dir+'/videos',size}})
  const errors=[],events=[],samples=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith(root))errors.push(r.url())})
  await p.goto(root+'?probe')
  await p.waitForSelector('body[data-ready]')
  await p.click('#llm-skip')
  if(small){
    for(const id of ['settings','low','close','speed','speed'])await p.click('#'+id)
  }
  const start=performance.now()
  const marks=small?[5,60,180,300,480,600]:[.2,4,9,16,24,35,43,52,60,78,95,120,150,190,240,300,310]
  if(village)marks.splice(0,marks.length,...(small?[7,12,25,40,47,51,75,120,225,300,450]:[5,34,41,48,54,80,105,120,154,157,172,180,183,186,189,192,195,198,200,245,290,300,318,459,581,665,705,835,900,980,1200,1500,1800]))
  let last=-1
  while(performance.now()-start<duration*1000){
    const report=await p.evaluate(()=>{
      const {w,known}=valley.read()
      const {calls,triangles,memory,samples,intervals}=valley.info()
      const pct=(a,n)=>a.length?a.slice().sort((a,b)=>a-b)[Math.floor(n*a.length)]:0
      return {t:w.time,x:w.hero.x,z:w.hero.z,hp:w.hero.hp,action:w.hero.action,intent:w.intent,trips:w.trips,
        goal:w.mind.goal,completed:w.mind.completed,trust:w.mind.trust,mood:w.mind.mood,question:w.mind.question?.text,
        rescues:w.society.rescues,trades:w.society.trades,gifts:w.society.gifts,level:w.level,buildings:{...w.society.built},kills:w.kills,rank:w.rank,falls:w.falls,bow:w.bow,stock:w.stock,area:known.reduce((a,b)=>a+b),
        village:{project:w.village.project,work:w.village.motion,plots:w.village.plots.map(a=>[a.kind,a.level,a.stage,a.uses]),npc:w.village.npc.intent,exchanges:w.village.npc.exchanges,harvests:w.village.npc.harvests,pauses:w.village.pauses},calls,triangles,memory,heap:performance.memory?.usedJSHeapSize,
        cpu50:pct(samples,.5),cpu95:pct(samples,.95),gap50:pct(intervals,.5),gap95:pct(intervals,.95),
        overflow:document.documentElement.scrollWidth-innerWidth,log:w.log}
    })
    for(const evt of report.log.slice().reverse())if(evt.time>last)events.push(evt)
    if(report.log.length)last=report.log[0].time
    delete report.log
    report.elapsed=(performance.now()-start)/1000
    samples.push(report)
    if(marks.length&&report.elapsed>=marks[0]){
      const mark=marks.shift()
      await p.screenshot({path:dir+'/screenshots/'+name+'-'+mark+'.png'})
      console.log(mark,report.t.toFixed(1),report.intent,report.trips,report.cpu95.toFixed(1),report.gap95.toFixed(1))
      await writeFile(dir+'/reports/'+name+'.json',JSON.stringify({samples,events,errors}))
    }
    await p.waitForTimeout(500)
  }
  const video=p.video()
  await p.close()
  await rename(await video.path(),dir+'/videos/'+name+'.webm')
  await writeFile(dir+'/reports/'+name+'.json',JSON.stringify({samples,events,errors}))
  assert.deepEqual(errors,[])
  assert.ok(samples.every(r=>!r.overflow))
  const lastSample=samples.at(-1)
  assert.ok(lastSample.trips>4&&lastSample.t>duration*.9)
  if(village){
    assert.ok(lastSample.village.plots.some(([k,lv])=>k==='house'&&lv>=1))
    if(!build)assert.ok(lastSample.t>=1800&&lastSample.village.exchanges>0)
  }
  console.log('实录完成',name,samples.at(-1))
}finally{await browser.close()}
