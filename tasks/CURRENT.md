# 当前任务

## 松灯谷 v2.0 · S06 多角色自主生活与聚落发展完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S05 基线 `49aea94`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`（约 914.9 KiB），跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成：W17 地图底层；S02 连续地形神力；S03 区域活动与跨区踏勘；S04 黑牙敌对部落；S05 望河城（9 类设施、城墙城门、3 名守卫、7 类中立单位、关系/好感/互助/护送/迁居、存档版本 11、44 名角色）；S06 多角色长期自主与聚落发展（望河城风雨损耗/工匠维护/人口增至 8/市场商税与栖木集货物金币循环/行商按需运输/满仓不计无效入库/流浪者滞回迁居；禾音避险与意图稳定、收割不卡麦、烤饼至 2 份、木料归库；洛安家园目标收尾；黑牙种子初始差异、按缺口采集、满仓停采、持续修缮；无新增存档字段，版本保持 11）。
- 验证：`npm run check`、`npm test`（247 项）、`npm run check:docs`、`npm run world:community`（Chrome 480×540/320×360 推进 1150 秒实拍）、`npm run world:community:soak`（42/7/123 三种子 × 30 分钟）、`npm run world:city:soak`、`npm run world:tribe:soak`、`npm run world:soak`（20 种子 × 30 分钟）通过；报告与实拍在 `.tmp/v2/`（`community-browser.json`、`community-soak.json`、`screenshots/community-*.png` 等）。
- **尚未实现**：S07 神力、神谕与世界认知联动；S08 完整回归链与最终交付（离线 HTML、源码 ZIP、完整回归报告、美术优化清单、最终交接）。
- 下一步：先做 S07（山脉/深渊改道商路、地形/水域影响选址、流星雨毁设施后的资源危机、帮助后居民新认识、英雄对危险神迹的畏惧/质疑、长期保护后的神龛祭祀；必须基于真实观察/交流/经历，保持本地模拟与模型解耦），再做 S08。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。
