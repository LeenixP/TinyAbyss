import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { readFileSync } from 'node:fs'
import { metadata, assemble, verify, checkNotice } from '../tools/package.ts'

const log = '## [Unreleased]\n\n## [1.0.0-rc.1]\n\n### Added\n首领\n\n## [0.9.0]\n旧说明'
const rc = metadata('1.0.0-rc.1', log, 'v1.0.0-rc.1')
test('发行标签只允许与包版本相同的正式版或候选版，说明按版本隔离', () => {
  assert.equal(rc.prerelease, true)
  assert.match(rc.notes, /首领/)
  assert.doesNotMatch(rc.notes, /旧说明|Unreleased/)
  assert.equal(metadata('1.0.0', '## [1.0.0] - 2026-12-19\n正式版', 'v1.0.0').prerelease, false)
  for (const tag of ['', 'v1.0.0', '1.0.0-rc.1', 'v1.0.0-rc.1-extra']) {
    assert.throws(() => metadata('1.0.0-rc.1', log, tag))
  }
  for (const version of ['01.0.0', '1.0.0-rc.01', '1.0.0-rc', '1.0.0-beta.1', '../x']) {
    assert.throws(() => metadata(version, '## [' + version + ']\n说明'))
  }
  for (const invalid of ['', log + '\n' + log, '## [1.0.0-rc.1]\n\n## [0.1.0]\n旧']) {
    assert.throws(() => metadata('1.0.0-rc.1', invalid))
  }
})
test('便携包保留原 HTML 和许可，附件可复建，缺件或篡改不得通过', () => {
  const html = Buffer.from('<html>微型深渊</html>')
  const license = Buffer.from('test notice')
  const release = metadata('2.0.0', '## [2.0.0] - 2026-12-22\n首发')
  const source = Buffer.from('tracked tree')
  const pkg = assemble(release, html, license, source)
  assert.deepEqual(Object.keys(pkg).sort(), ['SHA256SUMS.txt','TinyAbyss-2.0.0-source.zip','TinyAbyss.html','TinyAbyss.zip'])
  assert.equal(strFromU8(pkg['SHA256SUMS.txt']).trim().split('\n').length, 3)
  assert.match(release.notes, /TinyAbyss.html/)
  assert.match(release.notes, /开始观察/)
  assert.doesNotMatch(release.notes, /微型深渊|自动施法/)
  assert.deepEqual(assemble(release, html, license, source), pkg)
  verify(pkg, release, html, license, source)
  const zip = unzipSync(pkg['TinyAbyss.zip'])
  assert.equal(strFromU8(zip['index.html']), html.toString())
  assert.equal(strFromU8(zip['THIRD_PARTY.md']), license.toString())
  assert.match(strFromU8(zip['简明中文游玩说明.txt']), /导出存档/)
  assert.throws(() => verify(pkg, release, html, license, Buffer.from('different tree')))
  for (const key of Object.keys(pkg)) {
    const broken = { ...pkg }
    delete broken[key]
    assert.throws(() => verify(broken, release, html, license, source))
    broken[key] = Buffer.from('corrupt')
    assert.throws(() => verify(broken, release, html, license, source))
  }
})

test('发行许可与锁定的 Three.js 一致，开发说明不进入游戏', () => {
  const upstream = readFileSync('node_modules/three/LICENSE', 'utf8')
  const copyright = upstream.slice(upstream.indexOf('Copyright'))
  const notice = readFileSync('THIRD_PARTY.md', 'utf8')
  const html = Buffer.from('<!-- ' + notice.split('\n<!-- development-only -->')[0] + ' -->')
  checkNotice(html, notice, upstream)
  assert.throws(() => checkNotice(html, notice.replace(copyright, ''), upstream))
  assert.throws(() => checkNotice(Buffer.from('<!-- -->'), notice, upstream))
  assert.throws(() => checkNotice(html, notice, upstream + 'new term'))
})
