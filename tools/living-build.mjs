import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const dir='.tmp/v2'
for(const part of ['screenshots','videos','reports'])await mkdir(dir+'/'+part,{recursive:true})
const {outputFiles}=await build({entryPoints:['src/living/main.ts'],bundle:true,write:false,
  minify:true,charset:'utf8',target:'chrome110',format:'iife',legalComments:'inline'})
const css=await readFile('src/living/valley.css','utf8')
const license=(await readFile('THIRD_PARTY.md','utf8')).split('<!-- development-only -->')[0]
const code=outputFiles[0].text.replaceAll('</script','<\\/script')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src https: http://localhost:* http://127.0.0.1:*">
<title>微型深渊 · 松灯谷 | Tiny Abyss 2.0</title><!-- ${license} --><style>${css}</style></head>
<body><main id="field"><canvas id="overlay"></canvas></main><div id="hud"></div><script>${code}</script></body></html>`
await writeFile(dir+'/index.html',html)
console.log(dir+'/index.html · '+Buffer.byteLength(html)+' bytes')
