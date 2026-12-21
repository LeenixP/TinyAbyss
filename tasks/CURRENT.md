# 当前任务

## 松灯谷 v2.0 · S03 区域活动与跨区踏勘完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S02 基线 `2e62e85`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`，跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成：W17 地图底层（88×56 米 = 旧谷 4 倍，22 地标、10 区域）；S02 连续地形神力（折线高度场、山脉/裂谷/抚平/局部复原、坡度阻挡、深谷积水、拖动预览、半径/强度、连施、32 步撤销、创造模式免消耗）；S03 区域活动（外层 15 名生灵追加至共 28 名并持续固定步活动、取得星枝弓后解锁 9 个外层踏勘点、外层地标按区域给采集溢价、世界面板按区域跟拍远方生灵、存档版本 9）。
- 验证：`npm run check`、`npm test`（232 项）、`npm run world:regions`（Chrome 480×540/320×360 长时推进与跟拍）、`npm run world:regions:soak`（3 种子 × 30 分钟）、`npm run world:soak`（20 种子 × 30 分钟）、`npm run world:terrain`、`npm run world:sculpt`、`npm run world:check`、`npm run world:powers`、`npm run world:fords`、`npx tsx tools/living-relief.ts` 通过；报告与实拍在 `.tmp/v2/`。
- **尚未实现**：S04 敌对部落真实生活/生产/增援/兴衰，S05 设防城市与中立自主单位及关系，S06 多角色长期自主与聚落多样化发展，S07 神力认知联动，S08 完整回归与最终交付。
- 下一步：先做 S04 敌对部落（当前黑牙营地/荒野只有按区域分布的基础守卫与野兽，还没有营地储备、职业分工、巡逻/警戒/采集/增援、受创后的兴衰闭环），再做 S05。详见 HANDOFF「下一步」。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。