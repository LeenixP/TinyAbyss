# 当前任务

## 松灯谷 v2.0 · S08 完整回归与交付完成 · 2026-12-21

- 本地分支 `feature/v2.0-living-world`。S07 基线 `5822283`，本轮最终检查点看 `git log -1 --oneline`。先读[交接](HANDOFF.md)。
- **直接游玩**：Chrome 双击 `.tmp/v2/deliverables/TinyAbyss-Living-v2.0.html`（并由 `.tmp/v2/index.html` 提供同内容，919478 字节，SHA-256 `7F697517D13F7FE4DCBB06F144E6DFD60339A99E9AA92A5EC88DEFFD6D3E3952`），跳过模型设置即可完全离线玩。Node.js 24 下用 `npm run world` 重建。
- **交付物**：`.tmp/v2/deliverables/TinyAbyss-Living-v2.0.html`（离线 HTML）、`.tmp/v2/deliverables/TinyAbyss-v2.0-source.zip`（最终 Git 跟踪源码/文档/测试/工具的完整源码 ZIP）、`.tmp/v2/deliverables/FINAL_REPORT.md`（完整回归与性能/内存报告、代表性事件、美术优化清单、已知问题）、`.tmp/v2/deliverables/GALLERY.html`（302 张实拍、10 组汇总）；报告数据在 `.tmp/v2/reports/`。
- 已完成全部阶段：W17 地图底层；S02 连续地形神力；S03 区域活动与跨区踏勘；S04 黑牙部落；S05 望河城与中立势力；S06 多角色自主生活与聚落发展；S07 神力、神谕与世界认知联动；S08 完整回归与最终交付。
- 最终验证（全部通过）：`check`、`check:docs`、`validate`、`examples`、`test`（253 项）、`build`、`test:offline`、`test:visual`、`balance`（摘要 `7575ae2ee43f9153`）、`perf`（p95 64.5/57.6 ms）；v2 `world:check`、`world:api`、`world:vault`、`world:economy`、`world:powers`、`world:fords`、`world:terrain`、`world:sculpt`、`world:regions`、`world:regions:soak`、`world:tribe`、`world:tribe:soak`、`world:city`、`world:city:soak`、`world:community`、`world:community:soak`、`world:cognition`、`world:cognition:soak`、`world:soak`（20 种子）、`world:growth`（30 种子 × 60 分钟等价并行）、`living-perf`。详细数据与已知限制见 HANDOFF 与 FINAL_REPORT。
- 未推送、合并或发布。`tools/living-blessings.mjs` 仍是未跟踪草稿，未提交。
