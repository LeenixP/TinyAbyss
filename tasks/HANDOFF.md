# 第十五阶段交接（META-02 首胜成就与外观解锁完成）

- 工作区 TinyAbyss。上一检查点 a676d34（META-01）。
- 本阶段完成 META-02：
  - `content/landscapes.ts` 新增 `outfits`（`default` 余烬红、`frostblue` 霜蓝誓约；仅覆盖英雄配色）；`tools/validate.ts` 校验外观 ID、名称/说明与调色板键值。
  - `game/types.ts` 的 `Run` 新增 `outfit: string` 与 `rewarded: boolean`；`run.ts` 的 `createRun(seed, classId, outfit)` 校验外观存在；`save.ts` 旧档缺省 `default`/`false` 并拒绝非法外观与非法结算标记，ready 恢复保留外观。
  - `session.ts` 新增 `FIRST_WIN='first-win'`、`FIRST_WIN_OUTFIT='frostblue'` 与 `settleRun(archive, run)`（同一局仅结算一次：wins+1、成就与外观唯一写入）；`persist` 在非隔离/非冲突/非导入会话同步击杀与胜利结算；档案校验限定已知外观/成就。
  - `engine/world.ts` 为英雄叠加外观配色并在外观变化时重建单位；`ui/hud.ts` 在 ready 且解锁额外外观时显示外观选择条（data-action `outfit-<id>`，aria-pressed 同步）；`main.ts` 处理装备外观（保留 auto/affix）、职业切换与新局继承外观；`ui/screens.ts` 胜利结算与冒险档案展示首胜成就与外观解锁状态；`ui/theme.css` 增加外观选择条样式。
  - 测试：`tests/archive.test.ts` 新增 META-02（旧胜档首胜只发一次、重复读取/存档不重复发奖、二次通关只加次数、存取一致、非法外观/标记拒绝、档案往返）；`tools/browser.mjs` 新增 `outfitUI`（未解锁隐藏、解锁后开局装备霜蓝誓约、进战斗保持、档案面板展示成就）。新截图 21-outfit / 22-outfit-battle，20-codex 更新。文档 API/CONTENT_GUIDE/TESTING/README 同步。
- 本轮验证：check、validate、21 项测试、test:visual（含 outfitUI）全过。
- 下一步：MODE-01 单档困难规则（新增规则 ID 与数值派生入口、默认档回归不变、困难档存取一致、balance 支持）→ MODE-02 无尽模式（四房循环、独立轮次、强化池耗尽与数值上限）。
