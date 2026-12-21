# 当前任务

## 松灯谷 v2.0 · S04 黑牙敌对部落完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S03 基线 `6d3c3d3`，本轮检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- Chrome 双击 `.tmp/v2/index.html`，跳过模型设置即可离线玩。Node.js 24 下用 `npm run world` 重建。若要移动文件，先导出 JSON。
- 已完成：W17 地图底层（88×56 米 = 旧谷 4 倍，22 地标、10 区域）；S02 连续地形神力；S03 区域活动与跨区踏勘（28 名外层/旧谷之外角色、21 测绘点、区域产出溢价）；S04 黑牙敌对部落（34 名角色中 8 名固定职业成员、营地设施/储备/警戒/支援/采集/进食/撤退疗伤/修复/补员/永久溃散、落雷与流星雨破坏设施、营地实景与面板/跟拍、存档版本 10）。
- 验证：`npm run check`、`npm test`（236 项）、`npm run world:tribe`（Chrome 480×540/320×360 面板与营地跟拍）、`npm run world:tribe:soak`（3 种子 × 30 分钟部落长测）、`npm run world:soak`（20 种子 × 30 分钟）、`npm run world:regions`、`npm run world:regions:soak`、`npm run world:check`、`npm run world:powers`、`npm run world:terrain` 通过；报告和实拍在 `.tmp/v2/`。
- **尚未实现**：S05 设防城市（望河城）与中立自主单位/阵营关系，S06 多角色长期自主与聚落多样化，S07 神力认知联动，S08 完整回归与最终交付。
- 下一步：先做 S05（望河城小规模城市原型：城墙/城门/瞭望塔/民居/仓库/农田/工坊/市场/守卫/核心建筑与人员流动；中立商人、冒险者、猎人、农人、矿工、流浪者、工匠及交易/互助/避险/遭遇/护送/迁居/资源竞争与友好/中立/敌对事件），再做 S06。详见 HANDOFF「下一步」。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，勿提交。