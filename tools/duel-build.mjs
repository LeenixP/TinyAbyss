import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'

const dir='.tmp/v11'
for(const part of ['reports','screenshots','videos']) await mkdir(dir+'/'+part,{recursive:true})
const {outputFiles}=await build({entryPoints:['tools/duel-page.ts'],bundle:true,write:false,charset:'utf8',
  minify:true,format:'iife',target:'chrome110',legalComments:'inline'})
const css=await readFile('src/ui/world.css','utf8')
const license=(await readFile('THIRD_PARTY.md','utf8')).split('<!-- development-only -->')[0]
const page=(await readFile('tools/duel.html','utf8')).replace('/* WORLD */',()=>css)
  .replace('<!-- LICENSE -->',()=>'<!-- '+license+' -->')
  .replace('/* SCRIPT */',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
for(const name of ['index','original','dynamic-combat','comparison']) await writeFile(dir+'/'+name+'.html',page)
console.log(dir+'/index.html · '+Math.ceil(Buffer.byteLength(page)/1024)+' KiB')
