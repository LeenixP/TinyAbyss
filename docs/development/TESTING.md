# 运行、测试与交付

本机验证环境为 Windows、Node.js 24.15.0、npm 11.13.0、Google Chrome 159.0.8154.59。Playwright Core 使用本机 Chrome，不下载 Chromium。工程命令在仓库根目录执行。

## 松灯谷

用 Node.js 24 和桌面 Chrome。首次安装执行 `npm ci`。所有浏览器测试使用独立临时上下文，避免接触玩家档案。

| 命令 | 检查范围 |
| --- | --- |
| `npm run build`、`npm run dev` | 单次构建、监听构建。打开 dist/index.html，源码改动后刷新 |
| `npm run check`、`npm run check:docs` | TypeScript、文档相对路径与标题锚点 |
| `npm run validate`、`npm test`、`npm run examples` | 保留内容契约与示例，运行两代游戏及打包测试 |
| `npm run test:offline`、`npm run test:visual` | 正式 HTML 的断网首屏、自动存档、操作和恢复。视觉检查覆盖四尺寸，实拍写入 .tmp/v2/screenshots |
| `npm run world`、`npm run world:check` | 专项副本与双尺寸浏览器回归。检查建设、神谕、JSON、损坏导入、冲突、重复重建 |
| `npm run world:api`、`npm run world:vault`、`npm run world:economy` | 本机模型模拟、目录备份与恢复、请求预算 |
| `npm run world:powers`、`npm run world:fords`、`npm run world:terrain`、`npm run world:sculpt` | 施法、渡口、连续地形、通行及撤销 |
| `npm run world:city`、`npm run world:tribe` | 城市、部落与跟拍 |
| `npm run world:soak`、`npm run world:growth` | 多种子长期模拟与建设进度 |

组合入口为 `npm run verify`，完整发行预演见[发布流程](RELEASE.md)。下方为地牢版保留的基准与操作，复现请使用 dist/legacy/index.html。

## 地牢版专用检查

| 命令 | 工作 |
|---|---|
| npm ci | 按锁文件准备本地开发依赖 |
| npm run dev:legacy | 监听源码并重建 HTML。用 Chrome 刷新文件，无开发服务器 |
| npm run check | TypeScript 严格检查 |
| npm run validate | 内容、主题、图标、装束、几何和动作矩阵采样 |
| npm test | 纯模拟回归，包括存档、连锁、命中、抽取、胜败与无效内容 |
| npm run examples | 在单独进程注册试验内容并跑战斗 |
| npm run balance | 默认种子 1–300、两职业分开、四策略（首项、偏攻击、偏生存、不购物），输出通关、胜局时长、分房到达/死亡（占开局与到达）、进房血、敌出手、致死步盾疗剩余冷却帧、首卡三分支对比、首店 27–32 金样本与六组单轴扰动。可追加数量与 `normal/hard`；当前标准摘要 `7575ae2ee43f9153`（规则 6）；见 [BALANCE](../reports/BALANCE.md) |
| npm run perf | 构建后用 Chrome 测 CPU 8× 下的两档帧时分位与 30 次换房的几何/纹理计数；见 [PERF](../reports/PERF.md) |
| npm run studio | 重建并在 Windows 常见 Chrome 安装路径启动素材工坊，同时打印本地 URL |
| npm run build:legacy | 写出 dist/legacy/index.html |
| npm run test:legacy | 重建，真实 Chrome 离线核对普通入口、存档与完整固定路线 |
| npm run test:legacy:visual | 重建，在隔离模式核对布局与路线，默认写入 `.tmp/visual`，基准数据保留在 tests/fixtures |

组合检查、版本校验和 ZIP 复建见[发版流程](RELEASE.md)。本机通常使用已安装的 Chrome，必要时用 TINY_ABYSS_CHROME 指定 Chrome 可执行文件。Linux 无显卡环境的 Mesa 配置见 [CI](../../.github/workflows/ci.yml)。

## 复现

- 在 Chrome 地址栏给本地 HTML 加 `?seed=6`（固定通关样本），默认自动技能，每次选最左，卡页保持默认进店，商店按「买得起强化就买、生命不足六成买药剂、空词条槽买词条」的策略，预期通关；`?seed=4` 同策略预期在第四房锻王二阶段失败；`?seed=8` 首房清场触发幽泉替换商店药剂；`?seed=32` 首房取回响、第二房取寒霜（自然进化霜华新星），第三房可看满配群雷合并；`?seed=2` 为真实第四房冰卫接招样本；`?seed=14` 为接首招胜的固定接招样本。新规则下不购物策略并非必败：E14 普通 1–300 两职业不购物为 31.0% / 29.0%，验收与概率见 [BALANCE](../reports/BALANCE.md)，因此不再以「不买必败」作老提示。种子模式不覆盖常规存档。只有同种子、同模拟帧输入才保证相同结果。
- `?seed=2&capture` 关闭实时时钟。点开始后，在开发者工具执行 `preview.advance(24)` 查看雷击，再推进 50 帧可见斩击。用 `preview.read()` 读取状态副本，`preview.info()` 看上一帧绘制量。推进到三选一会停住，需点选后再继续。锻王房第 86 帧为预警，第 124 帧为冲击。仅 capture 模式提供此接口。
- `?capture&seed=2&trial=frostguard` 隔离试装战斗：首房替换为指定怪物（如冰晶守卫），不读写正式存档；用于验收非默认首领与锥形预警。试装首领时英雄生命 ×4、攻击 ×2，保证能看完全部招式。工坊切到 boss + 冰晶守卫 + warning 可预览锥形预警。
- 旧图仅供人工对照，见 [历史实拍](https://github.com/LeenixP/TinyAbyss/tree/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots)。脚本检查浏览器异常、网络请求、WebGL2、绘制量、视口越界和文档滚动，截图由人复看，未做逐像素断言。雷击帧的 300 次绘制与 10 万三角面是回归报警线，不代表实测帧率。
- 常规测试在隔离浏览器上下文打开无查询参数的 file URL，断网，未关闭 Web 安全限制。走手动施法、暂停、倍速、低占用、导出、刷新、拒绝错误文件、导入和恢复。然后跑固定种子完整路线、职业选择（星辉祭司栏位/装束与自动通关）、武器词条（背包仅预览、新规则行脚商 36 金购买、旧规则 24 金、显式正负差值、320 宽不横滚、准备/战斗/暂停不可白拿）、键盘选卡、多窗口存档冲突、存储被禁、独立图鉴档案、单档困难规则、无尽模式（含新无尽轮末休整 480/320、恢复、换候选、换词条、满六换牌与离营跨轮）、首胜成就与外观、随机泉水、关间商店、声音、冰晶守卫工坊与试装、输入一致性（固定帧下 1×/3× 状态一致、低画质与声音不改模拟）、锻王与冰卫接招、真实实时 3× 读档打完锻王战和工坊全特效。
- 规则版本、接招与无尽回归：`tests/fixtures/v1-extra.json` 固定旧规则商店已售、无尽第 6 轮与冰扇前摇样本；`tests/fixtures/e07-warning.json` 固定锻王预警中段存档供浏览器导入复验 `World.reset` 剩余进度。`tests/simulation.test.ts` 覆盖 E01–E14 的旧档、词条可逆与冷却、商店原子购买/验价、进化查询与预览、命中结果分流、接招全部边界、随机流隔离与 E11/E14 关间流程、E07/E08 固定断言与 E14 规则分派；E15 用例覆盖新无尽首轮三房沿用经典、首领后进入 `camp`、不购物路线只提交一次下一轮预告、重复离营/奔跑拒绝、预览 `campSwapPreview` 不写生命、未满六件直接收下、满六必须点名替换、反复切换预览与失效/新增进化、截顶生命与清冷却、恢复/换候选/词条各自次数与金币及满血禁购、轮末存档往返和非法候选/计数/阶段拒绝、离营后残留营地拒绝、连续 8 轮 `nextPlanOf` 链不连重，以及第二轮清完四房再次进入休整且期间无选卡/商店/事件停顿；`tests/continuity.test.ts` 的 E10 用例保留随机流隔离，E15 用例确认旧无尽满配 26 件原样恢复、不转新营地、不丢物品、新局 `endlessCamp=true` 且旧局 `camp=null`。`tests/appearance.test.ts` 的 E13 用例覆盖进化挂件按差异增删、重复同步不叠加、失去配方释放几何、待机冰环旋转悬浮与 dispose 释放。
- E13 装备长在模型上：浏览器 `e13UI` 用种子 32 两职业按「首房取回响 → 第二房取寒霜」自然取得进化（E14 起不再依赖预留购买），断言自然入场 `pose=grow`、首击快捷键 2 在 0.5s 成长窗口内立刻切到 `cast` 且 `grow=false`、导入初始/进化/失去配方后 `grow=false` 且挂件为 0/1/0 组、连续三次重载几何/纹理/着色器数量稳定、清掉第三房进首领房后挂件仍为 1 组且特效结束后与同存档重载的几何/纹理/着色器一致；同时检查工坊「进化」下拉两档与切换非英雄禁用。`npm run test:legacy:visual` 写入 `.tmp/visual/evolution/e13-480/`（两职业 initial/evolved/lost/cast 与 studio-judgment）与 `e13-320/`（遮 HUD 的 initial/evolved/lost/cast 与两种 evolved-low）。
- E14 数值规则 3：`npm run test:legacy` / `npm run test:legacy:visual` 沿用 E14 调整后的数值。固定路线改为 seed 6 胜、seed 4 败（锻王二阶段失败）；`tacticUI` 用 seed 14（接首招胜）；`affixUI` / `keyboardUI` 首店守御词条 36 金；`reserveShopUI` 第二店预留升级 90 金、不足差 21 金；`ruleUI` 用 `Math.round(normalFirst.maxHp * 1.10 / 1.01)` 与相同攻击倍率 1.07 核对困难数值；密集战斗与进化路线均为首房回响、二房寒霜；`dense` 群雷合并帧与 E08 冰扇、E07 接招样本按新血量/伤害重拍。首店与预留 480/320、接招/留招结算、群雷合并、进化挂件、失败弹窗均已复看，`layoutAudit` 零冲突。
- E15 新无尽休整：`endlessUI` 用种子 1 的无店路线走完首轮三张选卡，击败守卫进入休整；验证营地 480/320 顶部与底部（底部可滚动到达）、金币 94、当前生命 104/151、持有三件与候选 `spark`、恢复后 139/151 扣 24 金、换候选扣 30 金、词条 `keen` 扣 36 金、收下进入第四件、离营进入第 2 轮房 0 并清场直进到房 1、HUD 「轮2 1/4」、计划与 `nextPlanOf` 预告一致且与上轮不同；无店按钮不可用、休整中探索面板不可开、320 无横向溢出。实拍 `.tmp/visual/e15-480-camp-{top,bottom}.png`、`e15-320-camp-{top,bottom}.png` 与更新的 `25-endless-cycle2.png` 已复看。
- 发布前人工检查一次双击入口、暂停后关闭再开、英雄和首领攻击是否穿插、浏览器缩放和较慢电脑表现。工作区里的 HTML 被 Git 忽略，交付源码时须重新构建。

## 近战遮挡基准（VIEW-01）

`tests/fixtures/view-baseline.json` 固定种子 2 首房第 142、204、434 帧的模拟状态摘要与血条外接框（480×540）；E10 随机流隔离后第 434 帧首杀掉金 10→11、rng 随之重算；E09 保持三帧模拟状态不变，血条中心按「避开英雄头手/武器与危险边」规则重算后更新并实拍核对；E14 ruleset 3 后按新英雄生命/攻击、技能与掉金重新采样（142：hp 120 / shield 24；204：hp 120 / shield 13；434：hp 87 / shield 0，掉金与 rng 随新规则变化），血条外接框同步更新。`tools/browser.mjs` 在 capture 模式逐帧对照状态，并断言血条互不相交、血条层在飘字之上；`preview.layout()` 仅 capture 暴露保护框/血条/飘字快照，`layoutAudit` 在旧三帧、第三房 182/262 两尺寸、满配群雷合并帧与冰扇预警帧检查血条互压、让开保护框/危险边/HUD、飘字互压与 12 条上限。`npm run test:legacy:visual` 另写 `.tmp/visual/view-01-142.png`、`view-01-204.png`、`view-01-434.png`、`.tmp/visual/e09-480/320-dense-182.png`、`e09-480/320-dense-262.png` 与 `e09-480/320-thunder-merged.png`。
- 接招实拍：`npm run test:legacy:visual` 会写入 `.tmp/visual/evolution/e07-480-*` 与 `e07-320-*`（锻王第三房预设、首锤预警、接住、错过、留招截下、读档预警与结算）以及 `e08-480-*` / `e08-320-*`（种子 2 真实第四房冰卫：选卡页冰扇预设、二阶段固定开扇预警、留招截下、阶段 II 暂停改招接住开扇与折返冰扇、结算文案）；浏览器回归同时断言标签按战术着色（`.float.tag.parry` / `.float.tag.reserve`）、暂停切招不弹提示、冲击之后接招条显示「本招已过」与选卡页按首领切换「重锤/冰扇」说明。
- 历史前后对照的场景说明与状态在 [优化前](../reports/m4-before.json) 和 [优化后](../reports/m4-after.json)，原图按文件名在[历史截图](STORAGE.md)中查找。
- 音效只能做客观核对：无头环境无法试听。离线渲染每个音色可统计峰值、时长与过零频率，并统计接招/留招命中帧实际触发的音色数；这只能证明电平不削波、层次有区分，不代表听感良好。
E16–E19 回归覆盖轮换条件、首击落空与击杀溅射、借招互斥、轮末复盘、导入后重启、胜局和营地观赏，以及执灯者时限与免费换牌。指定 `TINY_ABYSS_SCREENSHOTS` 可把 `npm run test:legacy:visual` 的截屏写到独立目录，便于保留原有截图。正式发布仍需按[最终评审](../reports/FINAL_RELEASE_REVIEW.md)完成真人与设备验证。
