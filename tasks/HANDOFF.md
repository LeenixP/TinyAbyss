# Tiny Abyss 交接

## main 合并与实机复验 · 2026-12-19

- main 从 `9990710` 快进到治理分支的 `ce654e8`。合并时用了独立工作树，核对 258 个本地文件与归档相同。`src/` 与 `tests/fixtures/` 无改动。
- 重新执行 `npm ci`、`npm run package`、`npm run verify`。类型、内容、示例、67 项单测和断网浏览器回归通过，两个 HTML 及 ZIP 与下方验收哈希一致。
- Windows、Chrome 159.0.8154.108 有界面、Intel UHD 750、WebGL 2、480 × 540。临时浏览器资料断网打开候选附件，普通入口手动施法、暂停、关页后重开与续玩通过。实际切换标签和最小化各约 2.7 秒，隐藏前后模拟时间未变，恢复正常。
- 使用 `?seed=` 固定路线，按真实时钟操作，未使用逐帧推进。种子 6 两职业 3× 击败锻王，种子 2 骑士 2× 留招挡下冰扇并胜利，种子 4 骑士 3× 倒在锻王重锤，重试回到首房。未捕获脚本异常或外部请求。另用 `node tools/realtime-soak.mjs` 复验 320 宽低占用 3× 无尽连续三轮和营地重载。
- 本机证据位于 `.tmp/main-check-ce654e8/`。以上为自动化实机操作，五人双局、主观试听和真实低端机长测仍待完成。

## 仓库治理 · 2026-12-19

从含 P01 的 `9c8e1eb` 建立 `codex/repository-release`，保留原分支。功能冻结，下一步见 [CURRENT](CURRENT.md)。[存储说明](../docs/development/STORAGE.md)记录原图查找与回退。旧截图已停止跟踪，本地原件保留，切回旧分支前先移开忽略目录。新测试继续写 `.tmp/visual`。原图两套均已核对 SHA-256，22 张差异未写入提交。

### 本轮验收

- 在独立浅克隆 `7168b7e` 执行 `npm ci`、`npm run release:check`。类型、内容、示例、67 项单测、构建、Windows Chrome 159 断网与视觉验证通过，104 张实拍只写临时目录，工作树干净。重新解压源码 ZIP 在 Linux 打包，附件清单逐字节一致。
- `TinyAbyss.html`、版本化 HTML 和解压后的 `index.html` 均已在 Chrome 断网进入战斗，长度与哈希同下方候选基线。ZIP 的 SHA-256 为 `87bc86c0af510ba91635eec54c5713bf6d5dd4a1a28d5d99e4a5dfc278d7c704`。复验见[发版流程](../docs/development/RELEASE.md)。
- 以模拟命令核对候选版与正式版的发布参数，拦截标签漂移与错误的候选标记。没有调用真实发布接口。33 个历史图片路径已按目标提交检查。实机短片 `.tmp/videos/TinyAbyss-demo.mp4` 用种子 32 的天罚雷暴和 14 的接首招，每两模拟步采样一帧，20 fps 慢放，仅本地保留。
- 旧平衡数据、性能和长局记录来自历史候选评审。本轮未重跑这些实验，真人与低端机放行条件仍未满足。

## 发行工具

工程版本以 package.json 为准，规则和存档字段独立。候选包在 .tmp/releases 下。标签与日志校验、缺失和损坏附件测试通过，打包复核通过，原 HTML 哈希未变。

## 自动化验证

CI 常规验证和标签发布共用只读检查。actionlint 1.7.12 和[治理分支首次远端 CI](https://github.com/LeenixP/TinyAbyss/actions/runs/50478290235)通过。Linux Chrome 159 无显卡使用 Mesa Vulkan，原 8 秒等待在无尽逐帧回放后超时。仅此环境主页面改为 60 秒，保留实时门槛，完整断网复跑通过。远端 main 的 hash-algorithm 接口和本地对象均为 sha256，已验证托管检出、依赖安装与打包。发布任务未触发。

## 主页与实拍

候选版未发布，README 的发行列表需要仓库访问权限。首个正式版发布后按发行指南更新稳定下载入口。使用本地 cmark-gfm 和 Chrome 预验深浅色 320/390/768/1280 宽度，检查图片、画廊、锚点和两处折叠；GitHub README 渲染接口保留 8 张图和 2 处折叠，线上页面未另做屏幕检查。Linux Chrome 视觉回归另通过，输出 104 图。

## 授权声明

THIRD_PARTY.md 的分隔标记前保留完整运行时声明，新增运行时许可也放在此处。后段说明工具、美术来源与授权范围，随 ZIP 提供。打包时校验上游许可与 HTML。项目自身许可未指定。

## 历史候选版复验记录

2026-12-19 · **工程候选版通过，等待真人验收。** 详见 [最终发布评审](../docs/reports/FINAL_RELEASE_REVIEW.md)、[平衡记录](../docs/reports/BALANCE.md)、[性能记录](../docs/reports/PERF.md)。E01–E19 已完成，原 [E19 评审](../docs/archive/QUALITY_REVIEW.md) 仅作历史基线。

## 本地检查点

- `ab098d4` 为 E19 对照。原实现 `2751459`，借锤实拍 `b7e2b60`。
- `338147d` 修复坏档确认、双窗冻结、预览与存档阶段校验，视觉实拍默认改写至独立目录。
- `72b8192` 引入规则 6 的留招支援冷却并校正致死步统计。新规则不改变默认接首招，旧档与重试保留规则版本。沿用规则 5 的执灯者、4 的地脉借招、3 的平衡和营地及更旧的固定路线。
- `1a5a764` 含最终源码、测试、性能工具和实拍。其后为文档和交接。未推送、未打标签。旧 22 张截图差异已单独保护。

## 复验入口

1. 从锁文件安装并执行 [测试规范](../docs/development/TESTING.md)。Chrome 单文件 `dist/index.html` 长度 744,618 字节，SHA-256 为 `5502bcb4e669f4f666a6232e43b949a44d4be64769311942f65b914090e42688`。版本 6 标准 300 种子摘要 `7575ae2ee43f9153`。
2. `node --import tsx tools/release-pairs.ts` 比较同局接招，`node --import tsx tools/endless-balance.ts 300 hard --planned --risk` 检查无店幸存组。保留困难祭司对敌攻取整敏感的记录。技能命中在 `src/game/combat.ts`，存档版本在 `run.ts` 与 `save.ts`，会话保护在 `src/session.ts`。
3. `node tools/release-probe.mjs` 验证群雷、模拟隐藏、离线合成电平。`node tools/realtime-soak.mjs` 走真实 3× 时钟。设置 `TINY_ABYSS_ENDLESS_CAPTURE=.tmp/soak` 后跑 `npm run perf`，检查第八轮六件背包和第二十轮营地。
4. 本机最小化恢复已验证，正式放行仍需五位初玩者双局、真人试听和真实低端设备长局与恢复验证。未测项目和 v1.1 待办在最终评审末尾。

## 2026-12-19 观战专项 · 仅设计探索

本次 `main` 的 `8f12a81` 与历史 `a31b7d0` 文件树相同。见[体验诊断、两项对照和待选任务](../docs/design/PLAY_EXPLORATION.md)。本机 `.tmp/experience-20261219/` 有原版实录索引 `evidence.html`、首房 `archer.html` 和灯台 `lantern.html`，均未入库。正式游戏未改。先确认方向，再按 P01–P03 做一房对照。射手会增加治疗次数，侧台追灯对祭司的死亡风险偏高，不能直接移植样片。

## v1.1 P01 · 规则 6 基线

分支从 9990710 建立，保留原 22 图。npm ci、类型检查和 P01 定向测试通过。运行 `node --import tsx tools/observe.ts` 写 .tmp/v11/r6-{1,101}.json，含动作、暴击随机流改变步、有效治疗帧、受伤、吸收、活目标切换和击杀后转向。两批各 600 普通房全部静止，同型开场 599 / 597，危险招 968 / 1006，均无落空。42、49、55、185 双职业已锁入 tests/observation.test.ts。复核旧 4 视频与两样片可在离线 Chrome 解码、打开，复算固定射手追击骑士治疗 44.03 → 66.97。恢复后 P02 只消费观战事件，P03 独立试用入口。v1.0 原包另存 .tmp/v11/v1.html。
