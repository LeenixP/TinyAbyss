import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const p=await browser.newPage({offline:true,viewport:{width:480,height:540}})
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
const report=[]
// 同一批固定模拟帧。默认背靠背提交用于压测，另测逐次等待浏览器呈现机会时的成本。
const paced=process.argv.includes('--paced')
const profile=process.argv.includes('--profile')
const frames=[]
const quantile=(v,q)=>+v.slice().sort((a,b)=>a-b)[Math.floor(v.length*q)].toFixed(2)
try{
  for(const low of [false,true]) for(const hero of ['knight','priest']){
    const groups={original:[],limited:[]}
    for(let k=0;k<(paced?2:4);k++) for(const formation of k%2?['limited','original']:['original','limited']){
      await p.goto(pathToFileURL('.tmp/v11/dynamic-combat.html').href+'?capture')
      await p.waitForSelector('body[data-ready]')
      const row=await p.evaluate(async({low,hero,formation,paced})=>{
        const right=document.querySelector('article:last-child')
        right.querySelector('.hero-pick').value=hero
        right.querySelector('.formation').value=formation
        if(low) document.querySelector('#low').click()
        document.querySelector('#restart').click()
        duelPreview.seek(300)
        for(let n=0;n<60;n++) duelPreview.advance(1)
        const t=[],calls=[],triangles=[],intervals=[],stage=[]
        let last=0
        for(let n=0;n<216;n++){
          if(paced){
            const now=await new Promise(resolve=>requestAnimationFrame(resolve))
            if(last) intervals.push(now-last)
            last=now
          }
          const start=performance.now()
          duelPreview.advance(1)
          t.push(performance.now()-start)
          const [s]=duelPreview.read().panels
          stage.push(s.stage)
          calls.push(s.calls)
          triangles.push(s.triangles)
        }
        return {t,calls,triangles,intervals,stage}
      },{low,hero,formation,paced})
      groups[formation].push(row)
      if(profile) frames.push({hero,low,formation,round:k,...row})
    }
    for(const [formation,rows] of Object.entries(groups)){
      const t=rows.flatMap(r=>r.t),calls=rows.flatMap(r=>r.calls),triangles=rows.flatMap(r=>r.triangles)
      report.push({hero,low,formation,samples:t.length,p50:quantile(t,.5),p95:quantile(t,.95),p99:quantile(t,.99),
        ...(paced?{raf95:quantile(rows.flatMap(r=>r.intervals),.95)}:{}),
        draws:quantile(calls,.5),peak:Math.max(...calls),triangles:Math.max(...triangles)})
    }
  }
  assert.deepEqual(errors,[])
  console.table(report)
  const file='.tmp/v11/reports/duel-perf'+(paced?'-paced':'')
  writeFileSync(file+(profile?'-profile':'')+'.json',JSON.stringify(profile?{report,frames}:report))
}finally{await browser.close()}
