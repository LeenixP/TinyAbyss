# 当前任务

## 松灯谷 v2.0 · S07 神力、神谕与世界认知完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S06 基线 `d5baa22`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`（约 919 KB，919478 字节），跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成：W17 地图底层；S02 连续地形神力；S03 区域活动与跨区踏勘；S04 黑牙敌对部落；S05 望河城与中立势力；S06 多角色自主生活与聚落发展；S07 神力/神谕与世界认知联动（山脉与深渊改道后的商路绕远与重估、药泉/深谷积水影响麦田选址、部落粮仓被毁后的资源危机与优先修复、禾音真实目击后的信仰/见闻与转述交流、望河城守卫/旅人目击温和神迹的好感、英雄目睹危险神迹后的紧张与神谕质疑、长期守护后的星愿龛献麦祭祀；存档保持版本 11）。
- 验证：`npm run check`、`npm test`（253 项）、`npm run world:cognition`（Chrome 480×540/320×360 真实按钮施法实拍）、`npm run world:cognition:soak`（42/7/123 三种子 × 900 秒剧本 + 改道/水域/质疑校验）、`npm run world:community`、`npm run world:city` 通过；旧谷 `world:soak` 20 种子 × 30 分钟在 S07 后复跑（见 HANDOFF）。报告与实拍在 `.tmp/v2/`（`cognition-browser.json`、`cognition-soak.json`、`screenshots/cognition-*.png` 等）。
- **尚未实现**：S08 完整回归链与最终交付（离线 HTML、源码 ZIP、完整回归报告、美术体验优化清单、已知问题与最终交接）。
- 下一步：S08 完整回归与交付：依次跑 `check`/`check:docs`/`validate`/`examples`/`test`/`build`/`test:offline`/`test:visual`/`world:api`/`world:vault`/`world:economy`/`world:powers`/`world:fords`/`world:soak`/`world:growth`/`world:community`/`world:cognition`/`balance`/`perf` 等，整理多种子报告、性能/内存对照、代表性事件、实拍汇总、美术优化清单、已知问题、离线 HTML 与源码 ZIP，更新交接并建立最终本地检查点。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。
