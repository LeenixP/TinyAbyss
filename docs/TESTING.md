# 运行、测试与交付

本机验证环境为 Windows、Node.js 24.15.0、npm 11.13.0、Google Chrome 159.0.8154.59。Playwright Core 使用本机 Chrome，不下载 Chromium。工程命令在仓库根目录执行。

| 命令 | 工作 |
|---|---|
| npm ci | 按锁文件准备本地开发依赖 |
| npm run dev | 监听源码并重建 HTML。用 Chrome 刷新文件，无开发服务器 |
| npm run check | TypeScript 严格检查 |
| npm run validate | 内容、主题、图标、装束、几何和动作矩阵采样 |
| npm test | 纯模拟回归，包括存档、连锁、命中、抽取、胜败与无效内容 |
| npm run examples | 在单独进程注册试验内容并跑战斗 |
| npm run balance | 种子 1–120 三种选卡策略（首项、偏攻击、偏生存），输出通关、平均用时与分房失败率。可追加 `-- 500` 扩样；见 [BALANCE](BALANCE.md) |
| npm run perf | 构建后用 Chrome 测 CPU 8× 下的两档帧时分位与 30 次换房的几何/纹理计数；见 [PERF](PERF.md) |
| npm run studio | 重建并在 Windows 常见 Chrome 安装路径启动素材工坊，同时打印本地 URL |
| npm run build | 写出可单独分发的 dist/index.html |
| npm run test:offline | 重建，真实 Chrome 离线核对普通入口、存档与完整固定路线 |
| npm run test:visual | 重建，在隔离模式核对布局与路线，覆盖 screenshots 下的同名基准图 |

## 复现

- 在 Chrome 地址栏给本地 HTML 加 `?seed=2`，默认自动技能，每次选最左，预期通关。用 `?seed=6` 同样操作预期在首领战失败。种子模式不覆盖常规存档。只有同种子、同模拟帧输入才保证相同结果。
- `?seed=2&capture` 关闭实时时钟。点开始后，在开发者工具执行 `preview.advance(24)` 查看雷击，再推进 50 帧可见斩击。用 `preview.read()` 读取状态副本，`preview.info()` 看上一帧绘制量。推进到三选一会停住，需点选后再继续。锻王房第 86 帧为预警，第 124 帧为冲击。仅 capture 模式提供此接口。
- `?capture&seed=2&trial=frostguard` 隔离试装战斗：首房替换为指定怪物（如冰晶守卫），不读写正式存档；用于验收非默认首领与锥形预警。工坊切到 boss + 冰晶守卫 + warning 可预览锥形预警。
- 图形基准在 [screenshots](../screenshots/)。脚本检查浏览器异常、网络请求、WebGL2、绘制量、视口越界和文档滚动，截图由人复看，未做逐像素断言。雷击帧的 300 次绘制与 10 万三角面是回归报警线，不代表实测帧率。
- 常规测试在隔离浏览器上下文打开无查询参数的 file URL，断网，未关闭 Web 安全限制。走手动施法、暂停、倍速、低占用、导出、刷新、拒绝错误文件、导入和恢复。然后跑固定种子完整路线、职业选择（星辉祭司栏位/装束与自动通关）、武器词条（预览与实战一致、单槽替换不叠加）、键盘选卡（方向键移动、回车只领取一次、关闭面板焦点回到触发按钮）、多窗口存档冲突（旧窗口不覆盖并可导出副本）、存储被禁、独立图鉴档案（首次击杀写入 `tiny-abyss.archive.v1`、图鉴面板、导入本局不覆盖档案）、单档困难规则（开局切换、敌人派生数值与存档恢复）、首胜成就与外观（解锁后开局装备霜蓝誓约、实战与存档持久化）、随机泉水事件、冰晶守卫工坊装束与试装战斗和工坊各特效。
- 发布前人工检查一次双击入口、暂停后关闭再开、英雄和首领攻击是否穿插、浏览器缩放和较慢电脑表现。工作区里的 HTML 被 Git 忽略，交付源码时须重新构建。

## 近战遮挡基准（VIEW-01）

`tests/fixtures/view-baseline.json` 固定种子 2 首房第 142、204、434 帧的模拟状态摘要与血条外接框（480×540）。`tools/browser.mjs` 在 capture 模式逐帧对照状态，并断言血条互不相交、血条层在飘字之上。`npm run test:visual` 另写 `screenshots/view-01-142.png`、`view-01-204.png`、`view-01-434.png` 三张局部实拍。世界血条改用真实宽度找最近不交槽位，飘字在血条上方选空位并降低层级。
