<p align="center">
  <img src="docs/images/banner.webp" width="100%" alt="Tiny Abyss · 微型深渊｜宣传插画，余烬骑士举剑走向星门">
</p>

<p align="center">
  <strong>方寸之间，无尽深渊。</strong><br>
  一款放在桌面角落的 3D Roguelike。<br>四间地牢，三次选牌，一次接招。
</p>

<p align="center">
  <img src="docs/images/platforms.svg" width="414" alt="离线单机 · 单文件 HTML · 桌面 Chrome · WebGL 2">
</p>

<p align="center">
  <strong><a href="#下载与运行">下载运行</a></strong> · <a href="#实机画廊">实机画廊</a> · <a href="#操作与存档">操作存档</a> · <a href="#参与开发">开发</a><br>
  <sub>候选版尚未发布 · <a href="#源码构建">从源码构建</a> · <a href="https://github.com/LeenixP/TinyAbyss/releases">查看 Releases</a></sub>
</p>

<p align="center">
  <a href="docs/images/thunderstorm.webp"><img src="docs/images/thunderstorm.webp" width="480" alt="实机画面，余烬骑士在誓约回廊施展天罚雷暴，闪电在五个敌人之间跳跃"></a><br>
  <sub>实机 · 誓约回廊　／　余烬骑士的「天罚雷暴」</sub>
</p>

## 实机画廊

英雄会自己追敌、挥剑、施法。你可以坐看战局，也可以关掉自动施法，把护盾留到锤子落下的那一刻。**点图可看原尺寸实拍。**

<p align="center">
  <a href="docs/images/priest.webp"><img src="docs/images/priest.webp" width="48%" alt="幽烬地牢，星辉祭司手持星杖，准备开始冒险"></a>
  <a href="docs/images/lantern.webp"><img src="docs/images/lantern.webp" width="48%" alt="紫晶回廊，余烬骑士越过近敌追击执灯者"></a>
</p>

**星杖与灯火**　凑齐「雷鸣回响」和「寒霜刻印」，骑士能召来群雷，祭司则让霜爆进化成「霜华新星」。遇见执灯者时，六秒内追上并击败它能换一次牌。绕过前排的代价，可能是多挨两剑。

<p align="center">
  <a href="docs/images/forge-king.webp"><img src="docs/images/forge-king.webp" width="48%" alt="熔火锻王举锤蓄力，骑士已锁定接首招"></a>
  <a href="docs/images/frost-guardian.webp"><img src="docs/images/frost-guardian.webp" width="48%" alt="冰晶守卫狂暴后开扇，骑士接住冰扇并反击"></a>
</p>

**这一招，接还是留？**　「接首招」让第一记重击伤害减半，活下来就能还击。「留给狂暴」能挡住第二阶段的第一记重招，连盾都保得住，但接下来的护盾和治疗要等一等。

**再下一层**　想换个解法就用原种子重试。想带着战利品继续走，就开无尽模式。在营地调整六件装备的搭配，还能向刚击败的首领借一招。借招的下一轮，你得放弃接招。

## 下载与运行

**当前还没有可下载的发行包。** 仓库为私有，查看源码和发行页需要访问权限。现在可按[源码构建](#源码构建)生成游戏。

发布后，到 [Releases](https://github.com/LeenixP/TinyAbyss/releases) 的 **Assets** 选择一种方式。

- **单文件**　下载 `TinyAbyss.html`，双击或选择用桌面 Google Chrome 打开。
- **便携包**　下载 `TinyAbyss-v版本.zip`，完整解压，打开 `TinyAbyss/index.html`。

两者均可离线游玩，无需安装 Node.js、Git 或 Python。**Source code** 和仓库的 **Code → Download ZIP** 是开发源码，需要先构建。

## 操作与存档

选择余烬骑士或星辉祭司，点击「开始冒险」。第一次可以保留自动施法，等房间清空再挑强化、逛商店。

| 操作 | 方法 |
| --- | --- |
| 暂停 | <kbd>Space</kbd> 或底部暂停键。切到后台也会暂停 |
| 施法 | 关闭「自动」，按 <kbd>1</kbd> 至 <kbd>4</kbd> 或点技能图标 |
| 节奏 | 右下角切换 1×、2×、3×。顶栏喇叭开启音效，默认静音 |
| 构筑 | 点头像或背包查看本局强化和属性 |
| 接招 | 第三次选牌时预设，战斗中可暂停修改尚未锁定的安排 |

**换文件前先导出存档。** 本局会自动保存在当前浏览器里，重新打开战斗时先暂停。移动 HTML、升级、换电脑或清理浏览器数据前，在齿轮菜单导出本局 JSON。打开新文件后导入并确认。独立的图鉴、成就和外观档案不随本局迁移。

<details>
<summary><strong>画面空白、卡顿或窗口太小怎么办？</strong></summary>

使用支持 WebGL 2 的桌面 Chrome，确认图形加速可用。请先解压便携包，用浏览器直接打开本地 HTML。建议内容区为 480 × 540，卡顿时在齿轮菜单打开低占用模式。无需启动服务器或关闭浏览器安全限制。

</details>

## 源码构建

准备 Node.js 24 和 npm。取得源码并解压，在含 `package.json` 的目录运行以下命令。首次安装需要网络或完整的 npm 缓存。

```sh
npm ci
npm run build
```

用 Chrome 打开 `dist/index.html` 即可。只想玩的话，之后只需保留这个文件和导出的存档。

## 参与开发

<details>
<summary><strong>TypeScript · Three.js · esbuild　开发命令与工程地图</strong></summary>

先读 [AGENTS.md](AGENTS.md)、[当前任务](tasks/CURRENT.md)和[交接](tasks/HANDOFF.md)。修改前核对工作区，保持固定步进、旧存档兼容和单文件离线交付。

- `npm run dev` 监听构建，刷新本地文件看变化。`npm run studio` 查看角色、装备与动作。
- `npm run verify` 跑常规检查及真实 Chrome 断网验证。`npm run release:check` 另做视觉回归与发行预演。

| 目录 | 入口 |
| --- | --- |
| `src/` | [架构](docs/architecture/ARCHITECTURE.md) · [接口](docs/architecture/API.md) · [玩法](docs/design/GAME_DESIGN.md) |
| `examples/` | [扩展示例](examples/recipes.ts) · [内容指南](docs/development/CONTENT_GUIDE.md) · [美术指南](docs/development/ART_GUIDE.md) |
| `tests/` · `tools/` | [测试](docs/development/TESTING.md) · [打包与发行](docs/development/RELEASE.md) · [存储规范](docs/development/STORAGE.md) |
| `docs/` · `tasks/` | [候选评审](docs/reports/FINAL_RELEASE_REVIEW.md) · [观战设计](docs/design/PLAY_EXPLORATION.md) · [历史方案](docs/archive/EVOLUTION_PLAN.md) |

</details>

项目尚未指定自身许可证。游戏内嵌 [Three.js 的 MIT 许可声明](THIRD_PARTY.md)。页首为宣传插画，画廊均来自游戏实机。

<p align="center">
  <img src="docs/images/logo.svg" width="54" alt="微型深渊星门徽记"><br>
  <a href="CHANGELOG.md">更新日志</a>　·　<a href="https://github.com/LeenixP/TinyAbyss/releases">发行记录</a>
</p>
