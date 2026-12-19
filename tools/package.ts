import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { unzipSync, zipSync } from 'fflate'

type Files = Record<string, Uint8Array>
type Release = ReturnType<typeof metadata>
const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')

export function metadata(version: string, changelog: string, tag = 'v' + version) {
  assert(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-rc\.[1-9]\d*)?$/.test(version), '无效发行版本')
  assert.equal(tag, 'v' + version, '标签与工程版本不符')
  const sections = changelog.replaceAll('\r\n', '\n').split(/^## /m)
    .filter(s => s.startsWith('[' + version + ']\n') || s.startsWith('[' + version + '] - '))
  assert.equal(sections.length, 1, 'CHANGELOG 需要唯一的对应版本')
  const changes = sections[0].split('\n').slice(1).join('\n').trim()
  assert(changes, '更新说明为空')
  const prerelease = version.includes('-rc.')
  const base = 'TinyAbyss-' + tag
  const notes = [
    '## Tiny Abyss · 微型深渊 ' + tag + (prerelease ? '（候选版）' : ''),
    '下载 **TinyAbyss.html**，用桌面 Chrome 打开。便携包 **' + base +
      '.zip** 解压后打开 TinyAbyss/index.html。Source code 是源码。换文件前请先导出本局进度。',
    changes, ''
  ].join('\n\n')
  return { tag, base, prerelease, notes }
}

function portable(release: Release, html: Uint8Array, license: Uint8Array): Files {
  const instructions = [
    'Tiny Abyss · 微型深渊 ' + release.tag + (release.prerelease ? '（候选版）' : ''),
    '请先完整解压，再用支持 WebGL 2 的桌面 Google Chrome 打开 index.html。',
    '离线单机，默认静音。空格暂停，关闭自动施法后按 1–4 预定技能。',
    '换电脑、移动文件或升级前，在齿轮菜单导出本局 JSON。新文件中导入并确认。',
    '本局导出不包含独立冒险档案。第三方许可见 THIRD_PARTY.md。', ''
  ].join('\r\n')
  return {
    'TinyAbyss/index.html': html,
    'TinyAbyss/README.txt': Buffer.from(instructions),
    'TinyAbyss/THIRD_PARTY.md': license
  }
}

function sums(files: Files) {
  return Buffer.from(Object.keys(files).filter(name => name !== 'SHA256SUMS.txt').sort()
    .map(name => sha256(files[name]) + '  ' + name + '\n').join(''))
}

export function assemble(release: Release, html: Uint8Array, license: Uint8Array): Files {
  // ZIP 使用本地日历时间。固定字段，避免时区和执行时间进入包内。
  const zip = zipSync(portable(release, html, license), { level: 9, mtime: new Date(2000, 0, 1) })
  const files = { 'TinyAbyss.html': html, [release.base + '.html']: html, [release.base + '.zip']: zip }
  return { ...files, 'SHA256SUMS.txt': sums(files) }
}

function sameFiles(actual: Files, expected: Files) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), '文件清单不符')
  for (const name in expected) {
    assert.equal(sha256(actual[name]), sha256(expected[name]), name + ' 内容不符')
  }
}

export function verify(files: Files, release: Release, html: Uint8Array, license: Uint8Array) {
  sameFiles(files, assemble(release, html, license))
  sameFiles(unzipSync(files[release.base + '.zip']), portable(release, html, license))
}

export function checkNotice(html: Buffer, notice: string, upstream: string) {
  const start = upstream.indexOf('Copyright')
  assert(start >= 0, '找不到上游版权声明')
  const [runtime] = notice.split('\n<!-- development-only -->')
  assert(runtime.includes(upstream.slice(start)), 'Three.js 版权或许可条款与安装版本不符')
  assert(html.includes('<!-- ' + runtime + ' -->'), 'HTML 未完整嵌入运行时许可')
}
