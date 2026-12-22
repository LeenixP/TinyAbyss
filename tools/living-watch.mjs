import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFile,stat} from 'node:fs/promises'
import {readdirSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {homedir} from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const small=process.argv.includes('--small')
const dir='.tmp/v2',root=pathToFileURL(dir+'/index.html').href
const size=small?{width:320,height:360}:{width:480,height:540}
const build=process.argv.includes('--build')
const village=build||process.argv.includes('--village')
const name=build?'house-480-1x':village?(small?'fair-320-4x':'fair-480-1x'):small?'oracle-320-4x':'oracle-480-1x'
const duration=build?248:village?(small?474:1815):small?605:315
// Playwright 自带的录制器把相邻两帧的间隔四舍五入到 1/25 秒，采集帧率不是 25 帧/秒时录像会整体变快或变慢。
// 这里直接取浏览器的投屏帧，按时间戳累计补帧，录像时长与真实运行一致。
function ffmpegPath(){
  const base=process.env.PLAYWRIGHT_BROWSERS_PATH||path.join(process.env.LOCALAPPDATA||path.join(homedir(),'AppData','Local'),'ms-playwright')
  const rev=readdirSync(base).find(d=>d.startsWith('ffmpeg-'))
  if(!rev)throw new Error('找不到 Playwright 自带的 ffmpeg：'+base)
  return path.join(base,rev,process.platform==='win32'?'ffmpeg-win64.exe':process.platform==='darwin'?'ffmpeg-mac':'ffmpeg-linux')
}
async function startRecording(page,file){
  const {width,height}=size
  const ff=spawn(ffmpegPath(),['-loglevel','error','-f','image2pipe','-avioflags','direct','-fpsprobesize','0','-probesize','32','-analyzeduration','0','-c:v','mjpeg','-i','pipe:0','-y','-an','-r','25','-c:v','vp8','-qmin','0','-qmax','50','-crf','8','-deadline','realtime','-speed','8','-b:v','1M','-threads','1','-vf','pad='+width+':'+height+':0:0:gray,crop='+width+':'+height+':0:0',file],{stdio:['pipe','ignore','ignore']})
  const client=await page.context().newCDPSession(page)
  let first=0,written=0,lastFrame=null,queue=Promise.resolve()
  const push=buf=>{queue=queue.then(()=>new Promise(done=>ff.stdin.write(buf,done)))}
  client.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    const ts=metadata.timestamp
    if(!first)first=ts
    const index=Math.round((ts-first)*25),buf=Buffer.from(data,'base64')
    // 投屏比 25 帧/秒快时，同一个时间槽只保留先到的画面；慢时用上一帧补齐空槽。
    if(index>=written){
      if(lastFrame)for(let i=written;i<index;i++)push(lastFrame)
      push(buf);lastFrame=buf;written=index+1
    }
    client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
  })
  await client.send('Page.startScreencast',{format:'jpeg',quality:80,everyNthFrame:1})
  return async()=>{
    await client.send('Page.stopScreencast').catch(()=>{})
    // 收尾最多再补 5 秒，避免两套时钟不一致时拖出长尾。
    const end=Math.min(written+125,Math.round((Date.now()/1000-first)*25))
    if(lastFrame)for(let i=written;i<end;i++)push(lastFrame)
    await queue
    ff.stdin.end()
    await new Promise(done=>ff.on('close',done))
  }
}
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try{
  const p=await browser.newPage({offline:true,viewport:size})
  const stopRecording=await startRecording(p,dir+'/videos/'+name+'.webm')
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
  await p.close()
  await stopRecording()
  assert.ok((await stat(dir+'/videos/'+name+'.webm')).size>100000,'录像应已写入')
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
