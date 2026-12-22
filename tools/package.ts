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
  const sourceName = 'TinyAbyss-' + version + '-source.zip'
  const repo = 'https://github.com/LeenixP/TinyAbyss'
  const files = repo + '/releases/download/' + tag + '/'
  const notes = [
    '**[下载 TinyAbyss.html](' + files + 'TinyAbyss.html)**　·　[下载便携 ZIP](' + files + 'TinyAbyss.zip)　·　[校验和](' + files + 'SHA256SUMS.txt)',
    '欢迎来到松灯谷。河边只有一座小筑时，洛安就会出门寻找木料。等他带着矿石回家，再看看禾音的田里长出了什么。你可以静静守望，或在林地起火时降下一场甘霖。',
    '![松灯谷的家园与两座木桥](https://raw.githubusercontent.com/LeenixP/TinyAbyss/' + tag + '/docs/images/valley.webp)',
    '### 第一次游玩',
    '用支持 WebGL 2 的桌面 Chrome 打开下载的 HTML。ZIP 请先解压，再打开 index.html。直接点「开始观察」，无需安装开发工具或填写 API。拖动平移，滚轮缩放，M 看全图，F 回到洛安，空格暂停。',
    '点洛安传达神谕，去「世界」跟拍商人，或在「神力 → 自然与地形」拖出一条山脉。页面隐藏时暂停，关闭后不会补算时间。',
    '**先备份再更新。** 移动、改名、替换文件或清理浏览器数据前，在「设置与存档」导出 JSON。换文件后导入。请保留原件。',
    '模型增强完全可选。启用后，角色状态、相关记忆与对话可能发给所选服务并产生费用。[配置与隐私](' + repo + '/blob/' + tag + '/docs/development/LIVING_API.md)',
    changes,
    '### 更多',
    '[操作与恢复](' + repo + '/blob/' + tag + '/docs/guides/PLAY.md) · [反馈问题](' + repo + '/issues) · [后续方向](' + repo + '/blob/' + tag + '/docs/ROADMAP.md)',
    '开发者可下载[完整源码](' + files + sourceName + ')。它和 GitHub 自动提供的 Source code 都需要先构建。', ''
  ].join('\n\n')
  return { tag, sourceName, prerelease, notes }
}

function portable(release: Release, html: Uint8Array, license: Uint8Array): Files {
  const instructions = [
    'Tiny Abyss · 松灯谷 ' + release.tag,
    '完整解压后用支持 WebGL 2 的桌面 Chrome 打开 index.html，点「开始观察」。',
    '无需联网、安装依赖或配置 API。模型增强可选，启用后会向所选服务发送角色信息，可能产生费用。',
    '左键拖动平移，滚轮缩放，M 全图，F 跟随洛安，空格暂停，H 隐藏或恢复界面。',
    '点洛安传达神谕。「神力」中选好目标后点击施放，连绵山脉与深渊裂谷用左键拖画，右键取消瞄准。',
    '隐藏页面会暂停。卡顿时在设置中切换到低占用。',
    '移动、改名、更新或清理浏览器前，请在「设置与存档」导出存档，保留 JSON。新文件中导入会替换进度。',
    '第三方许可见 THIRD_PARTY.md。项目主页 https://github.com/LeenixP/TinyAbyss', ''
  ].join('\r\n')
  return {
    'index.html': html,
    '简明中文游玩说明.txt': Buffer.from(instructions),
    'THIRD_PARTY.md': license
  }
}

function sums(files: Files) {
  return Buffer.from(Object.keys(files).filter(name => name !== 'SHA256SUMS.txt').sort()
    .map(name => sha256(files[name]) + '  ' + name + '\n').join(''))
}

export function assemble(release: Release, html: Uint8Array, license: Uint8Array, source: Uint8Array): Files {
  // ZIP 使用本地日历时间。固定字段，避免时区和执行时间进入包内。
  const zip = zipSync(portable(release, html, license), { level: 9, mtime: new Date(2000, 0, 1) })
  const files = { 'TinyAbyss.html': html, 'TinyAbyss.zip': zip, [release.sourceName]: source }
  return { ...files, 'SHA256SUMS.txt': sums(files) }
}

function sameFiles(actual: Files, expected: Files) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), '文件清单不符')
  for (const name in expected) {
    assert.equal(sha256(actual[name]), sha256(expected[name]), name + ' 内容不符')
  }
}

export function verify(files: Files, release: Release, html: Uint8Array, license: Uint8Array, source: Uint8Array) {
  sameFiles(files, assemble(release, html, license, source))
  sameFiles(unzipSync(files['TinyAbyss.zip']), portable(release, html, license))
}

export function checkNotice(html: Buffer, notice: string, upstream: string) {
  const start = upstream.indexOf('Copyright')
  assert(start >= 0, '找不到上游版权声明')
  const [runtime] = notice.split('\n<!-- development-only -->')
  assert(runtime.includes(upstream.slice(start)), 'Three.js 版权或许可条款与安装版本不符')
  assert(html.includes('<!-- ' + runtime + ' -->'), 'HTML 未完整嵌入运行时许可')
}
