# 第十阶段交接（MAP-01 废弃庭院完成）

- 工作区 TinyAbyss。上一检查点 ae47628（MOB-01）。
- 本阶段完成 MAP-01：
  - `engine/scene/themes.ts` 新增 `garden` 主题（青苔石/黄铜/草绿，sky 0x0c1b18）；`content/landscapes.ts` 新增 `layouts.courtyard` + `layoutNames`（gate -0.32、barrels/cache/garden、intro 与 3 个试装出生点对应）。
  - `content/dungeon.ts` 新增 `trialRooms`（courtyard，thorn/veteran/gel 各一）不进默认 `rooms`；studio 场景下拉改用 Object.keys(layouts)+layoutNames，可选择「废弃庭院」验收。新截图 screenshots/15-courtyard.png。
  - tools/validate 额外检查非默认 layout 的主题/门/景物/出生点；测试断言 default rooms 仍 4 房顺序不变。
- 本轮验证：check、validate、16 项模拟测试、test:visual 全过（含 courtyard 截图）。
- 下一步：探索扩展 EVENT-01 → BOSS-01 → BOSS-02，然后长期目标 META/MODE。
