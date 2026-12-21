# 当前任务

## 松灯谷 v2.0 · S02 连续山脉与深渊完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。W17 基线 `d3fe7bb`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`，跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成 W17 地图底层（88×56 米 = 旧谷 4 倍，22 地标、10 区域）与 S02 连续地形神力：折线笔迹高度场（连绵山脉/深渊裂谷/抚平坡面/局部复原）、坡度与高差阻挡、局部路网重建、深谷积水与三维渲染、路径预览与连续拖动、半径 1.5/2.5/4/6 米、强度 1–3 级、撤销（最多 32 步）、整笔保护与一次扣费、创造模式免消耗、存档版本 8 与 1–7 版迁移/重放。
- 验证：`npm run check`、`npm test`（228 项）、`npm run world:terrain`（Chrome 480×540/320×360 拖绘）、`npm run world:sculpt`（3 种子压力）、`npm run world:powers`、`npm run world:check`、`npm run world:fords`、`npx tsx tools/living-relief.ts` 通过；报告与实拍在 `.tmp/v2/`。
- **尚未实现**：S03 区域专属活动、资源、危险与镜头外持续模拟，S04 敌对部落，S05 设防城市与中立单位，S06 多角色自主生活与聚落发展，S07 神力认知联动，S08 完整回归与交付。
- 下一步：先做 S03 区域活动（当前区域只有地形、地标、危险提示和探索文字，不能当作区域活动），再做敌对部落。详见 HANDOFF「下一步」。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。