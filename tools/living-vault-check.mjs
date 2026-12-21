// 断网，隔离资料。HTTPS 测试页完全由 Playwright 在内存提供，替代文件选择器的
// 只有浏览器私有目录，读写、句柄结构化克隆、锁、IndexedDB 均使用 Chrome 原生实现。
import assert from 'node:assert/strict'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'

const root='.tmp/v2',origin='https://vault.invalid/'
const {outputFiles}=await build({bundle:true,write:false,format:'iife',globalName:'testVault',stdin:{
  resolveDir:process.cwd(),loader:'ts',contents:`
    import {createWorld,step} from './src/living/adventure'
    import {makeLand,KNOWN_CELLS} from './src/living/map'
    import {encode,restore,chart} from './src/living/save'
    import {markdown} from './src/living/chronicle'
    import {Vault} from './src/living/vault'
    const land=makeLand(42)
    export const game={id:crypto.randomUUID(),land,w:createWorld(land),known:Array(KNOWN_CELLS).fill(0)}
    window.showDirectoryPicker=()=>navigator.storage.getDirectory()
    window.confirm=()=>true
    export const fresh=()=>new Vault(markdown,()=>{})
    export const advance=n=>{for(let i=0;i<n;i++){step(game.w,land);chart(game.known,game.w.hero)}}
    export {encode,restore,markdown}
  `}})
const html='<!doctype html><meta charset="utf-8"><script>'+outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>'
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
try{
  const p=await browser.newPage({offline:true})
  await p.route(origin+'**',r=>r.fulfill({contentType:'text/html',body:html}))
  await p.goto(pathToFileURL(root+'/index.html').href+'?capture')
  const file=await p.evaluate(()=>({secure:isSecureContext,picker:typeof window.showDirectoryPicker==='function',
    idb:!!indexedDB,locks:!!navigator.locks}))
  assert.ok(Object.values(file).every(Boolean))
  await p.goto(origin+'original.html')
  const written=await p.evaluate(async()=>{
    const {game,fresh,advance,encode,markdown}=testVault
    const vault=fresh()
    await vault.bind(game)
    const old=encode(game)
    advance(30*240)
    const saved=await vault.save(game,true)
    const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('TinyAbyss-松灯谷')
    const get=async name=>(await (await dir.getFileHandle(name)).getFile()).text()
    const raw=encode(game)
    localStorage.setItem('snapshot',raw)
    return {saved,current:await get('世界.json')===raw,previous:await get('上次备份.json')===old,
      journal:await get('人生档案.md')===markdown(game.w)}
  })
  assert.ok(Object.values(written).every(Boolean))
  await p.reload()
  const reopened=await p.evaluate(async()=>{
    const {restore,fresh}=testVault
    const vault=fresh()
    await vault.resume(restore(localStorage.getItem('snapshot')))
    return vault.active
  })
  assert.ok(reopened)
  await p.goto(origin+'moved.html')
  const moved=await p.evaluate(async()=>{
    const {game,encode,fresh}=testVault
    const vault=fresh()
    await vault.resume(game)
    const detached=!vault.bound
    const other=await vault.bind(game)
    const exact=other&&encode(other)===localStorage.getItem('snapshot')
    await vault.accept(other)
    const connected=vault.active
    await vault.detach()
    const next=fresh()
    await next.resume(other)
    return {detached,exact,connected,forgotten:!next.bound}
  })
  assert.ok(Object.values(moved).every(Boolean))
  await p.close()
  const report={chrome:browser.version(),file,opfs:{written,reopened,moved},app:await appCheck(browser)}
  await mkdir(root+'/reports',{recursive:true})
  await writeFile(root+'/reports/vault-native.json',JSON.stringify(report,null,2))
  console.log(report)
}finally{await browser.close()}

async function appCheck(browser){
  const html=await readFile(root+'/index.html','utf8')
  const p=await browser.newPage({offline:true,viewport:{width:480,height:540}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(7000)
  await p.route(origin+'**',r=>r.fulfill({contentType:'text/html',body:html}))
  await p.addInitScript(()=>{
    window.showDirectoryPicker=()=>navigator.storage.getDirectory()
    const proto=FileSystemHandle.prototype
    const query=proto.queryPermission
    proto.queryPermission=function(options){
      return window.revoked?Promise.resolve('prompt'):query.call(this,options)
    }
    // 只在这个新建的测试浏览器资料中模拟移动 HTML 到新位置且当地没有世界。
    if(location.pathname.endsWith('/copy.html'))localStorage.removeItem('tiny-abyss.living.2')
    window.disk=async(name,data)=>{
      const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('TinyAbyss-松灯谷')
      const f=await dir.getFileHandle(name)
      if(data!==undefined){
        const stream=await f.createWritable()
        await stream.write(data)
        await stream.close()
      }
      return (await f.getFile()).text()
    }
  })
  let accept=true
  p.on('dialog',d=>accept?d.accept():d.dismiss())
  const click=async(...keys)=>{for(const k of keys)await p.click('#'+k)}
  const wait=word=>p.waitForFunction(w=>document.querySelector('#vault-status')?.textContent.includes(w),word)
  const raw=()=>p.evaluate(()=>disk('世界.json'))
  const read=()=>p.evaluate(()=>valley.read())
  await p.goto(origin+'game.html?probe')
  await click('llm-skip','speed','speed')
  await p.waitForFunction(()=>valley.read().w.time>=5)
  await click('settings','backup','bind-folder')
  await wait('已保存')
  const first=await raw()
  assert.deepEqual(JSON.parse(first),await read())
  await click('close')
  // 真实时钟等待一次定时备份，不通过改写进度或测试内部接口触发存储。
  await p.waitForTimeout(32500)
  const auto=await raw()
  assert.ok(JSON.parse(auto).w.time>JSON.parse(first).w.time)
  assert.equal(await p.evaluate(()=>disk('上次备份.json')),first)
  await p.waitForFunction(t=>valley.read().w.time>t+2,JSON.parse(auto).w.time)
  await click('settings','backup','save-now')
  await p.waitForFunction(()=>document.querySelector('#storage-status')?.textContent.includes('手动档和目录'))
  const manual=await raw()
  assert.deepEqual(JSON.parse(manual),await read())
  assert.equal(await p.evaluate(()=>disk('上次备份.json')),auto)
  assert.match(await p.evaluate(()=>disk('人生档案.md')),/洛安[\s\S]*绮罗/)
  await p.screenshot({path:root+'/screenshots/vault-saved.png'})
  await p.reload()
  await click('settings','backup')
  await wait('已保存')
  await p.evaluate(()=>window.revoked=true)
  await click('save-now')
  await wait('待授权')
  assert.equal(await raw(),manual)
  await p.evaluate(()=>window.revoked=false)
  await click('reconnect')
  await wait('已保存')
  await click('detach')
  await wait('解除')
  await p.goto(origin+'copy.html?probe')
  await click('pause','settings','backup')
  const other=await read()
  assert.notEqual(other.id,JSON.parse(manual).id)
  accept=false
  await click('bind-folder')
  await wait('未关联')
  assert.deepEqual(await read(),other)
  assert.equal(await raw(),manual)
  accept=true
  await click('bind-folder')
  await p.waitForSelector('dialog[open]',{state:'hidden'})
  assert.deepEqual(await read(),JSON.parse(manual))
  await click('settings','backup')
  await wait('已保存')
  await p.evaluate(()=>disk('世界.json','broken'))
  await click('save-now')
  await wait('停写')
  assert.equal(await raw(),'broken')
  await click('load-folder')
  await p.waitForSelector('dialog[open]',{state:'hidden'})
  assert.deepEqual(await read(),JSON.parse(auto))
  assert.equal(await raw(),'broken')
  await click('settings','backup')
  await wait('保留原件')
  await p.screenshot({path:root+'/screenshots/vault-recovery.png'})
  await p.close()
  assert.deepEqual(errors,[])
  return {snapshots:[first,auto,manual].map(raw=>JSON.parse(raw).w.time),reconnected:true,migrated:true,
    cancellation:true,externalChange:true,recoveredPrevious:true}
}
