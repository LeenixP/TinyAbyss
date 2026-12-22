import { build, context } from 'esbuild'
import { readFile, mkdir, writeFile } from 'node:fs/promises'

const dev = process.argv.includes('--dev')
const options = {
  entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife',
  target: 'chrome110', minify: !dev, charset: 'utf8', loader: { '.css': 'text' },
  legalComments: 'inline',
  plugins: [{ name: 'file-html', setup(ctx) {
    ctx.onEnd(async result => {
      if (result.errors.length) return
      const code = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
      // 只嵌入运行时许可，旧版无分隔标记的声明仍全文保留。
      const [license] = (await readFile('THIRD_PARTY.md', 'utf8')).split('\n<!-- development-only -->')
      const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'">
<title>Tiny Abyss · 微型深渊</title>
<!-- ${license} -->
<body style="margin:0;background:#091117"><main id="game"></main><script>${code}</script></body></html>`
      await mkdir('dist/legacy', { recursive: true })
      await writeFile('dist/legacy/index.html', html)
      console.log('dist/legacy/index.html · ' + Math.ceil(Buffer.byteLength(html)/1024) + ' KiB' + (dev ? ' · 刷新浏览器查看改动' : ''))
    })
  } }]
}
if (dev) await (await context(options)).watch()
else await build(options)
