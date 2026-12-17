# 第十六阶段交接（MODE-01 单档困难规则完成）

- 工作区 TinyAbyss。上一检查点 d391dff（META-02）。
- 本阶段完成 MODE-01：
  - `game/types.ts` 新增 `RuleId = 'normal' | 'hard'`、`Rule`（enemyHp/enemyAtk/roomHeal）与 `Run.rule`；`game/run.ts` 新增 `rules`、`ruleOf(id)` 与唯一数值派生入口 `derivedStats(run, id)`（英雄叠加强化/词条；敌人按规则倍率四舍五入），`enter` 与房间恢复改用规则派生。困难档最终为敌人生命 ×1.15、攻击 ×1.1、换房恢复 20（标准 1/1/30）；初版 1.25/1.2/15 通关率过低已调优。
  - `createRun(seed, classId?, outfit?, rule?)` 校验规则存在；`save.ts` 旧档缺省 normal、拒绝非法规则，并用 `derivedStats` 校验单位属性（困难档按普通数值篡改会被拒）。`game/index.ts` 导出 rules/ruleOf/derivedStats。
  - `main.ts` 新增仅 ready 的 `rule` 切换（保留种子/职业/外观/auto/词条），职业/外观/fresh/same 均继承 rule；`ui/screens.ts` 设置面板增加规则按钮、规则说明与帮助文本；`ui/hud.ts` 同步键加入 rule/outfit。
  - `tools/balance.ts` 支持 `npm run balance -- <数量> [hard]`，并修复 EVENT-01 后未处理 event 阶段的问题；`docs/BALANCE.md` 新增标准/困难 500 种子采样表（标准 296/315/372 胜，困难 66/62/111 胜）。
  - 测试新增 MODE-01（规则表、派生入口、默认回归、困难档存取/负例、换房恢复 30 vs 20、旧档缺省）；`tools/browser.mjs` 新增 `ruleUI`（开局切换、敌人 maxHp 121/atk 13、刷新保持、战斗中不可切换），新截图 23-hard-rule。文档 API/CONTENT_GUIDE/BALANCE/TESTING/README 同步。
- 本轮验证：check、validate、22 项测试、balance 标准/困难、test:visual 全过。
- 下一步（最后一项）：MODE-02 无尽模式一个四房循环——独立记录轮次、处理强化池耗尽与数值上限、模拟 10 轮无死循环或空选项。
