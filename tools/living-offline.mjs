// 不用调试接口，直接检验玩家拿到的文件，也可传入回下载的 HTML。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'

const {version}=JSON.parse(readFileSync('package.json','utf8'))
const visual=process.argv.includes('--visual')
const file=process.argv.slice(2).find(x=>x!=='--visual')||'dist/index.html'
const url=pathToFileURL(file).href
const mesa=process.platform==='linux'&&process.env.TINY_ABYSS_MESA==='1'
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.TINY_ABYSS_CHROME,
  args:mesa?['--enable-gpu','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface','--ignore-gpu-blocklist']:[],
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const errors=[]
async function play(width,height){
  const ctx=await browser.newContext({offline:true,viewport:{width,height}})
  ctx.setDefaultTimeout(mesa?90000:20000)
  ctx.on('request',r=>{if(r.url()!==url)errors.push('意外请求 '+r.resourceType())})
  ctx.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  })
  async function open(){
    const p=await ctx.newPage()
    await p.goto(url)
    await p.waitForSelector('body[data-ready]')
    assert.equal(await p.title(),'Tiny Abyss '+version+' · 松灯谷')
    assert.ok(await p.evaluate(()=>!('valley' in window)&&!!document.querySelector('canvas').getContext('webgl2')))
    return p
  }
  const page=await open()
  async function shot(name){
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      document.documentElement.scrollHeight<=innerHeight&&
      [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),name+' 布局溢出')
    if(visual)await page.screenshot({path:'.tmp/v2/screenshots/release-'+width+'-'+name+'.png'})
  }
  const start=page.locator('#llm-skip')
  assert.equal(await start.innerText(),'开始观察')
  const rect=await start.boundingBox()
  assert.ok(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height)
  await shot('welcome')
  await start.click()
  const state=()=>JSON.parse(localStorage.getItem('tiny-abyss.living.2'))
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('tiny-abyss.living.2'))?.w.time>0)
  const saved=await page.evaluate(state)
  assert.equal(saved.format,'TinyAbyss/Living')
  await shot('follow')
  await page.keyboard.press('Space')
  assert.equal(await page.getAttribute('#pause','aria-pressed'),'true')
  await page.keyboard.press('m')
  await page.waitForTimeout(1100)
  await shot('atlas')
  await page.keyboard.press('f')
  await page.click('#settings')
  assert.ok((await page.innerText('dialog[open]')).includes('松灯谷 '+version))
  await shot('settings')
  await page.click('#close')
  await page.close()
  const again=await open()
  const restored=await again.evaluate(state)
  assert.ok(saved.id&&saved.id===restored.id&&restored.w.time>=saved.w.time)
  assert.ok(!await again.isVisible('#llm-skip'))
  await ctx.close()
  console.log(width+'×'+height+' 首次引导、自动保存、暂停、全图、设置、重开恢复通过')
}
try{
  for(const size of visual?[[320,360],[480,540],[1280,720],[1920,1080]]:[[480,540]])await play(...size)
  assert.deepEqual(errors,[])
  console.log(file,'Chrome',browser.version(),'断网，外部请求和页面错误均为 0')
}finally{await browser.close()}
