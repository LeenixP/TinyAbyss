# 第十一阶段交接（EVENT-01 随机泉水完成）

- 工作区 TinyAbyss。上一检查点 b9cf643（MAP-01）。
- 本阶段完成 EVENT-01：
  - `content/dungeon.ts` 新增 `events`（幽泉：15 金币回 40 生命）；`content/validate.ts` 校验事件表；`game/types.ts` 新增 `EventDef` 与 `Run.event`，`phase` 增加 `event`。
  - `game/run.ts` 新增 `eventRoll`（种子×房间哈希，30% 触发，不消耗 `run.rng`）、`eventBuy`、`eventSkip`；`step.ts` 非末房清场后按抽签进入持久 `event` 阶段。`save.ts` 接受 event 阶段并拒绝非法或非事件阶段残留的事件 ID，旧档缺省 `event: null`。
  - `main.ts`、`ui/screens.ts` 新增幽泉面板、购买回血与跳过；购买后金币不足不可购买，治疗封顶生命上限，读档不重抽。`game/index.ts`、`docs/API.md`、`docs/CONTENT_GUIDE.md`、README 同步。
  - 新截图 `screenshots/16-event.png`；`tools/browser.mjs` 新增 `eventUI` 验收并让既有流程在事件阶段点击跳过。
- 本轮验证：check、validate、17 项模拟测试、test:visual（含 eventUI 与 16-event 截图）全过。
- 下一步：BOSS-01 首领数据化 → BOSS-02 冰晶守卫 → META-01/META-02 → MODE-01/MODE-02。
