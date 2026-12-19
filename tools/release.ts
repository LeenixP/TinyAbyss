import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { assemble, metadata, verify, checkNotice } from './package.ts'

const [command, tag, ...extra] = process.argv.slice(2)
assert(!extra.length && ['metadata', 'pack', 'verify'].includes(command), '用法：release.ts metadata|pack|verify [v版本]')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
assert.equal(lock.version, version)
assert.equal(lock.packages[''].version, version)
const release = metadata(version, readFileSync('CHANGELOG.md', 'utf8'), tag)

if (command === 'metadata') {
  console.log('prerelease=' + release.prerelease)
} else {
  const root = '.tmp/releases/' + release.tag
  const dir = root + '/assets'
  const html = readFileSync('dist/index.html')
  const license = readFileSync('THIRD_PARTY.md')
  checkNotice(html, license.toString(), readFileSync('node_modules/three/LICENSE', 'utf8'))
  assert(html.includes("connect-src 'none'") && !/<(?:script|link)\b[^>]*\s(?:src|href)=/i.test(html.toString()),
    '请检查单文件的网络限制和外部依赖')
  if (command === 'pack') {
    mkdirSync(dir, { recursive: true })
    const files = assemble(release, html, license)
    for (const name in files) writeFileSync(dir + '/' + name, files[name])
    writeFileSync(root + '/notes.md', release.notes)
  }
  const files = Object.fromEntries(readdirSync(dir).map(name => [name, readFileSync(dir + '/' + name)]))
  assert.equal(readFileSync(root + '/notes.md', 'utf8'), release.notes)
  verify(files, release, html, license)
  console.log(root + ' · 发行说明、HTML、ZIP、SHA-256 验证通过')
}
