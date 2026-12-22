import {build, context} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const world=process.argv.includes('--world')
const dir=world?'.tmp/v2':'dist'
await mkdir(dir,{recursive:true})
if(world)for(const part of ['screenshots','videos','reports'])await mkdir(dir+'/'+part,{recursive:true})
const options={
  entryPoints:['src/living/main.ts'],bundle:true,write:false,
  minify:true,charset:'utf8',target:'chrome110',format:'iife',legalComments:'inline',
  plugins:[{name:'valley-html',setup(ctx){
    ctx.onLoad({filter:/[\\/]living[\\/]main\.ts$/},()=>({
      watchFiles:['src/living/valley.css','THIRD_PARTY.md','package.json']
    }))
    ctx.onEnd(async result=>{
      if(result.errors.length)return
      const {version}=JSON.parse(await readFile('package.json','utf8'))
      const css=await readFile('src/living/valley.css','utf8')
      const [license]=(await readFile('THIRD_PARTY.md','utf8')).split('\n<!-- development-only -->')
      const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
      const html=`<!doctype html><html lang="zh-CN" data-version="${version}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src https: http://localhost:* http://127.0.0.1:*">
<title>Tiny Abyss ${version} · 松灯谷</title><!-- ${license} --><style>${css}</style></head>
<body><main id="field"><canvas id="overlay"></canvas></main><div id="hud"></div><script>${code}</script></body></html>`
      await writeFile(dir+'/index.html',html)
      console.log(dir+'/index.html · '+Buffer.byteLength(html)+' bytes')
    })
  }}]
}
if(process.argv.includes('--dev'))await (await context(options)).watch()
else await build(options)
