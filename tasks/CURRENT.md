# 当前任务

## 松灯谷 v2.0 · S05 设防城市与中立势力完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S04 基线 `e859f51`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`，跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成：W17 地图底层；S02 连续地形神力；S03 区域活动与跨区踏勘；S04 黑牙敌对部落；S05 望河城（9 类设施、城墙碰撞与城门、3 名守卫、7 类中立单位、城市口粮/生产/交易/修复/迁居、关系事件与好感、营地互助/护送/避险/遭遇战、城景与职业外观、存档版本 11、44 名角色）。
- 验证：`npm run check`、`npm test`（241 项）、`npm run world:city`（Chrome 480×540/320×360 城市实拍与面板）、`npm run world:city:soak`（3 种子 × 30 分钟）、`npm run world:soak`（20 种子 × 30 分钟）、`npm run world:regions`、`npm run world:regions:soak`、`npm run world:check` 通过；报告与实拍在 `.tmp/v2/`。
- **尚未实现**：S06 多角色长期自主与聚落多样化发展，S07 神力/神谕与世界认知联动，S08 完整回归与最终交付。
- 下一步：先做 S06（审计并改进长期重复采集、重复搬运、空站/抖动、施工卡住、资源积压、同质化与单一路线；让扩建、生产、探索、贸易、防御、迁居、互助由世界状态驱动并保持不同角色倾向与存档差异，并让望河城/黑牙/中立单位与聚落经济进一步联动），再做 S07/S08。详见 HANDOFF。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。