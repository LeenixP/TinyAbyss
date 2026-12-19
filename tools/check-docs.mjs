import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import assert from 'node:assert/strict'

const markdown = [
  ...readdirSync('.'),
  ...['docs', 'tasks'].flatMap(dir => readdirSync(dir, { recursive: true }).map(f => join(dir, f)))
].filter(file => file.endsWith('.md'))
const read = file => readFileSync(file, 'utf8')
const slug = title => title.toLowerCase().trim().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-')
let checked = 0
for (const file of markdown) {
  const doc = read(file)
  for (const match of doc.matchAll(/\]\(([^)]+)\)|(?:href|src)="([^"]+)"/g)) {
    const url = match[1] ?? match[2]
    if (/^https:\/\//.test(url)) continue
    const [path, anchor] = decodeURI(url).split('#')
    const target = path ? resolve(dirname(file), path) : resolve(file)
    const local = relative('.', target)
    assert(local && !local.startsWith('..') && statSync(target).isFile(), file + ' → ' + url)
    if (anchor) {
      const headings = [...read(target).matchAll(/^#{1,6} (.+)$/gm)].map(m => slug(m[1]))
      assert(headings.includes(anchor), file + ' → ' + url)
    }
    checked++
  }
}
console.log('文档 ' + markdown.length + ' 份，本地链接与锚点 ' + checked + ' 项')
