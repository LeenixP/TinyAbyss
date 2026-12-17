import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const browser = await chromium.launch({channel:'chrome', headless:true,
  ignoreDefaultArgs: ['--enable-unsafe-swiftshader', '--allow-file-access-from-files','--disable-web-security']})
try {
  const page = await browser.newPage({viewport:{width:480,height:540}, offline:true})
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', msg=> { if(msg.type()==='error') errors.push(msg.text()) })
  page.on('request', r => { if (!r.url().startsWith('file:')) errors.push(r.url()) })
  await page.goto(pathToFileURL('dist/index.html').href)
  assert.deepEqual(errors, [])
  await page.waitForSelector('body[data-ready] canvas')
  await page.evaluate(()=>localStorage.setItem('probe','ok'))
  await page.reload()
  assert.equal(await page.evaluate(()=>localStorage.getItem('probe')), 'ok')
  assert.deepEqual(errors, [])
  console.log('Chrome',browser.version(),'· file:// · 离线 WebGL2 与刷新存储通过')
} finally { await browser.close() }
