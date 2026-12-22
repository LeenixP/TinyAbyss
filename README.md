<h1 align="center">Tiny Abyss　·　松灯谷</h1>

<p align="center">
  <strong>在桌面的一角，守望一个自行生长的世界。</strong><br>
  <sub>2.0.0　／　桌面 Chrome　／　单文件离线游玩</sub>
</p>

<p align="center">
  <a href="docs/images/valley.webp"><img src="docs/images/valley.webp" width="100%" alt="松灯谷实机全景，双桥边的小筑已经有了农田、仓库和瞭望塔"></a>
</p>

<p align="center">
  <a href="https://github.com/LeenixP/TinyAbyss/releases/latest/download/TinyAbyss.html"><img width="268" src="docs/images/download.svg" alt="下载 TinyAbyss.html"></a><br>
  <strong><a href="https://github.com/LeenixP/TinyAbyss/releases/latest/download/TinyAbyss.zip">下载便携 ZIP</a></strong>　·　<a href="https://github.com/LeenixP/TinyAbyss/releases/latest">最新版本</a>　·　<a href="https://github.com/LeenixP/TinyAbyss/releases/latest/download/SHA256SUMS.txt">校验和</a>
</p>

<p align="center">
  <a href="#第一次游玩">上手</a>　·　<a href="#谷地见闻">实机画廊</a>　·　<a href="#操作与存档">操作</a>　·　<a href="#常见问题">常见问题</a>　·　<a href="#参与开发">源码</a>　·　<a href="https://github.com/LeenixP/TinyAbyss/issues">反馈</a>
</p>

## 第一次游玩

1. 下载 [TinyAbyss.html](https://github.com/LeenixP/TinyAbyss/releases/latest/download/TinyAbyss.html)，用支持 WebGL 2 的桌面 Chrome 打开。选了 ZIP 就先解压，再打开里面的 `index.html`。
2. 首屏直接点 **开始观察**，留空模型设置。游戏可以全程断网，不需要安装 Node.js 或启动服务器。
3. 跟着洛安出门。等他第一次背着物资回家，点 **家园** 看还差多少木料。也可以点 **世界**，换个角度跟着商人绮罗走一趟。

**换版本、移动或改名之前，先到「设置与存档 → 导出存档」备份 JSON。** 浏览器可能把不同位置的 HTML 当成不同的存储空间。

## 谷地见闻

你是松灯谷的守护神。洛安有自己的目标，会在受伤时撤回，也会为了赶去救人而放下手头的事。你说过的话、他遇见的人、亲眼见到的神迹，都可能影响下一次选择。

<p align="center">
  <a href="docs/images/corner.webp"><img src="docs/images/corner.webp" width="44%" alt="480 × 540 桌角窗口中跟随洛安"></a>
  <a href="docs/images/oracle.webp"><img src="docs/images/oracle.webp" width="44%" alt="传达神谕后，洛安说会优先考虑绘制谷地地图"></a><br>
  <sub>跟随洛安　／　听听他怎样回答你的神谕</sub>
</p>

**从一间小筑到一片聚落。** 禾音照料田地，绮罗带货过桥，洛安采集木矿、建造和升级设施。点开「意识」看他准备做什么，再到「记忆」翻翻那些让他改变主意的经历。

<p align="center">
  <a href="docs/images/city.webp"><img src="docs/images/city.webp" width="49%" alt="望河城内的市集、工坊和城门守卫"></a>
  <a href="docs/images/blackfang.webp"><img src="docs/images/blackfang.webp" width="49%" alt="黑牙部落的营棚、栅栏与巡逻者"></a><br>
  <sub>望河城的市集　／　黑牙营地的木栅</sub>
</p>

**走出旧谷。** 88 × 56 米的连续地图连起十个区域。穿过栖木集，去看望河城的工匠修缮建筑，或把镜头留在黑牙营地。一次袭击过后，部落还得重新采集口粮、修补设施。

<p align="center">
  <a href="docs/images/meteor.webp"><img src="docs/images/meteor.webp" width="49%" alt="流星雨落向赤旗哨营，地面留下弹坑"></a>
  <a href="docs/images/relief.webp"><img src="docs/images/relief.webp" width="49%" alt="用连绵山脉在家园旁抬起岩脊"></a><br>
  <sub>流星雨落向哨营　／　小筑旁新起的山脊</sub>
</p>

**留下一道山，或一场雨。** 流星会引燃草木，甘霖能灭火。沿林缘画出山脉或深渊，再看看商人怎么绕路。神谕由洛安自己权衡，神力则由你选定落点。

<p align="center">
  <a href="docs/images/atlas.webp"><img src="docs/images/atlas.webp" width="75%" alt="松灯谷鸟瞰图，探索足迹和已发现的地标在地图上亮起"></a><br>
  <sub>灯火亮起时，按 M 看看今天走过的路</sub>
</p>

[下载角色与建设演示 · 109 秒](https://github.com/LeenixP/TinyAbyss/releases/download/v2.0.0/life.webm)　·　[下载神力与地形演示 · 65 秒](https://github.com/LeenixP/TinyAbyss/releases/download/v2.0.0/powers.webm)

两段 WebM 均由游戏逐帧推进录制，播放节奏与实时游玩有差异。上图均为游戏实拍，部分使用隐藏界面取景。

## 操作与存档

| 想做什么 | 操作 |
| --- | --- |
| 移动镜头 | 左键拖动平移，滚轮缩放。点生灵跟拍，点洛安传达神谕 |
| 看全图、回家 | <kbd>M</kbd> 切换全图，<kbd>F</kbd> 跟随洛安，点右侧小屋定位家园 |
| 调整节奏 | <kbd>空格</kbd> 暂停或继续，右上角循环 1×、2×、4×。<kbd>H</kbd> 隐藏或恢复界面 |
| 施放神力 | 选神力后左键点目标，右键或 <kbd>Esc</kbd> 取消。可开「连施」或按住 <kbd>Shift</kbd> 施放 |
| 绘制地形 | 「神力 → 自然与地形」选连绵山脉或深渊裂谷，调半径、强度，按住左键拖画，松开生效 |
| 撤销改地 | 「撤销地形」或收起面板按 <kbd>Ctrl</kbd> + <kbd>Z</kbd>，Mac 用 <kbd>⌘</kbd> + <kbd>Z</kbd>。受通行保护限制 |
| 切换规则 | 普通模式消耗星辉并有冷却。「自由创造」免星辉，仍有保护区域与持续效果限制 |
| 备份与恢复 | 右上角「设置与存档」导出或导入 JSON，也可在「本地存档与迁移」保存手动档、关联文件夹 |

游戏运行时自动保存在当前浏览器。**隐藏页面会暂停，关闭后不补算进度。** 导入会替换当前世界。松灯谷可读取早期松灯谷存档，v1 地牢版进度独立。详见[游玩与恢复指南](docs/guides/PLAY.md)。

## 常见问题

<details>
<summary>画面空白、卡顿或只想开个小窗口？</summary>

确认已解压，用开启图形加速、支持 WebGL 2 的桌面 Chrome 打开。可以从 480 × 540 的内容区开始，在设置中切换低占用、减少闪光与震动。默认静音。移动设备和真实低端机尚未充分测试。

</details>

<details>
<summary>大模型需要付费吗？密钥放在哪里？</summary>

离线玩法不需要 API。可选的「设置与存档 → 智慧与认知」支持 OpenAI Chat Completions 兼容接口。测试或启用会向自选服务发请求，服务可能收费。启用后可能发送角色状态、见闻、相关记忆与对话。密钥默认仅本页有效，选择保存并确认后会以明文留在浏览器，可用「清除配置」移除。请先看[兼容性、预算与隐私](docs/development/LIVING_API.md)。

</details>

<details>
<summary>打开后进度不见了，或提示另一窗口已写入？</summary>

先保留当前页面并导出可用进度。检查原文件路径与浏览器用户配置，关闭重复窗口后再恢复。若已清理浏览器数据，需要以前导出的 JSON 或独立目录备份。Markdown 档案仅供阅读。

</details>

## 参与开发

下载 [2.0.0 完整源码](https://github.com/LeenixP/TinyAbyss/releases/download/v2.0.0/TinyAbyss-2.0.0-source.zip) 并解压，或克隆本仓库。GitHub 自动提供的 **Source code** 和 **Code → Download ZIP** 也都是开发源码。只想玩请下载页首的游戏文件。

使用 Node.js 24，在含 `package.json` 的目录执行以下命令。首次安装需要网络或完整的 npm 缓存。

```sh
npm ci
npm run build
```

用 Chrome 打开 `dist/index.html`。运行 `npm test` 做自动化测试，`npm run verify` 再检查类型、文档、内容、示例与离线入口。

<details>
<summary>工程目录、贡献方式与旧版入口</summary>

| 目录 | 入口 |
| --- | --- |
| `src/living/` | [世界设计](docs/design/LIVING_WORLD.md) · [认知与记忆](docs/design/LIVING_COGNITION.md) |
| `tests/`、`tools/` | [构建与测试](docs/development/TESTING.md) · [发行流程](docs/development/RELEASE.md) |
| `src/engine/`、`src/contracts/` | [架构](docs/architecture/ARCHITECTURE.md) · [接口](docs/architecture/API.md) |
| `examples/`、`docs/`、`tasks/` | [扩展示例](examples/recipes.ts) · [开发入口](AGENTS.md) · [当前任务](tasks/CURRENT.md) |

贡献前请阅读开发入口，保留单文件离线运行与存档兼容性。修复问题请附复现步骤、测试结果和必要实拍。旧版地牢使用 `npm run build:legacy`，产物在 `dist/legacy/index.html`。

运行时使用 Three.js。项目自身尚未指定许可证，[第三方许可](THIRD_PARTY.md)适用于相应依赖。

</details>

[更新日志](CHANGELOG.md)　·　[验收记录](docs/reports/RELEASE_2.md)　·　[未来方向](docs/ROADMAP.md)　·　[报告问题](https://github.com/LeenixP/TinyAbyss/issues)
