# 松灯谷 v2.0 交接 · 2026-12-21（S07）

`feature/v2.0-living-world` 在 S06 完成多角色自主生活与聚落发展（基线 `d5baa22`），本轮完成 S07 神力、神谕与世界认知联动。本轮检查点看 `git log -1 --oneline`。未推送、合并或发布。此前阶段见 `git show d5baa22:tasks/HANDOFF.md`。

## 直接体验

Chrome 双击本机 `.tmp/v2/index.html`（约 919 KB），跳过模型设置即可离线玩。用「神力」在洛安和禾音身边施放甘霖/圣光/星灯/灵药草地/新林/矿脉：禾音会按真实目击记下具体见闻、增长信仰（面板「禾音」显示「对守护神 信仰/畏惧」与见闻），洛安不在场时不会全知，事后靠近禾音才会听到“听禾音说起…”。多次帮助并建成星愿龛、洛安祈愿后，禾音会主动到龛前献麦祭祀。在丘陵/山地用连绵山脉或深渊裂谷改动商路，绕远时绮罗会记下改道并按真实脚程重估下一处货站；药泉或深谷积水会改变新麦田选址。在洛安身边落雷/流星雨，他会紧张并保留记忆，随后神谕中的冒进建议可能被“刚才的天火还在眼前，我得先缓一缓”拒绝；远处施法不会泄露。流星雨/落雷摧毁黑牙粮仓或棚屋会记录资源危机，面板摘要标出「资源危机」，采集者与首领优先采料修粮仓。完全离线可用。

## 本轮完成（S07 神力、神谕与世界认知）

- 商路改道（`society.ts`、`divine.ts`）：新增 `pathLength`、`merchantTravelDistance`、`cargoScore`、`merchantDetour`；`divine.cast` 在改地前后比对绮罗在途路线长度，绕远 >0.4 米时记下“山脊/裂谷/地形变化挡在前面，去货站只能绕远路”并写世界日志。`depart` 在有地形改动时按真实寻路脚程与更高绕路权重（谨慎 .22 / 果敢 .10）评价货站，原定路线不可达会改选，全部阻断则清空计划、暂留谷中 15 秒；无改地时保持原直线估价与旧谷随机流。
- 水域选址（`village-land.ts`）：新增 `waterDistance` 采样河道、药泉（`earth kind=pond`）、深谷积水（`isWater`）与湖面，有地形改动时麦田选址向新水源靠近；无改地时保持原公式。
- 部落资源危机（`tribe.ts`、`adventure.ts`、`hud.ts`）：新增 `tribeCrisis`（断粮/粮仓或棚屋 ≤20 且未溃散）；`damageTribe` 造成危机时记录“黑牙部落的设施被毁，陷入资源危机”，断粮首次归零同样记录；HUD 摘要显示并展开「资源危机」；危机中采集者提高食物/修料权重，首领优先修粮仓/棚屋，恢复后自动解除，粮仓被毁仍按既有规则压缩储量上限并继续补员循环。
- 居民新认识与交流（`village-effects.ts`、`farmer.ts`、`divine.ts`）：`villageMiracle` 对 5/7 米内实际目击的禾音按神迹种类写入具体见闻（甘霖、圣光、星灯、药圃、新林、矿脉等）并写入“亲眼看见守护神的神迹”聚落历史；只有禾音目击、洛安不在场时独立加信仰（+7，圣光 +10）与畏惧；洛安靠近 2.1 米内通过 `shareObservation` 听到“听禾音说起：…”并写入记忆（同一见闻不重复）。望河城守卫/中立旅人 7 米内目击温和神迹会经 `bumpFavor` 加好感并写日志，远处无效。
- 危险神迹疑惧（`divine.ts`、`oracle.ts`）：洛安 7 米内目睹流星雨/落雷进入紧张 20 秒（近身 28 秒），保留记忆并记录身边禾音受惊；`oracle.answer` 对 50 秒内亲历的暴力神迹给冒进建议增加 38 疑虑值，胆识/信任不足时以“刚才的天火还在眼前，我得先缓一缓”拒绝；远处施法不写记忆、不触发疑虑。
- 长期神龛祭祀（`farmer.ts`、`hud.ts`）：星愿龛建成、被使用过、信仰 ≥18 且高于畏惧 +4、稳定 60 秒后，禾音到龛前献麦（4 秒，余粮 >3 消耗 1，信仰 +2、畏惧 −4、交情 +1），写入记忆与聚落历史；禾音面板显示信仰/畏惧。
- 存档保持版本 11（无新增字段）；全部新状态复用既有事件/储备/信仰/记忆/关系，读档重演一致。
- 测试/工具：新增 `tests/living-cognition.test.ts` 6 项；新增 `npm run world:cognition`（`tools/living-cognition-check.mjs`，Chrome 双尺寸真实点击神力）与 `npm run world:cognition:soak`（`tools/living-cognition-soak.ts`，三种子 900 秒剧本 + 改道/水域/质疑校验）；文档更新 `docs/design/LIVING_WORLD.md` 与 `LIVING_COGNITION.md`。

## 验证（本轮）

- `npm run check` 通过；`npm test` **253 项全过**（新增认知 6 项，原 247 项全部通过）。
- `npm run world:cognition` 通过：Chrome 离线、480×540 与 320×360 推进 1 秒后用真实按钮施放甘霖与落雷：禾音信仰 11、记下“雨来得正好，省得我去挑水了，守护神听见了我们的难处。”、聚落历史记录亲眼看见守护神、世界面板神迹记录显示“甘霖 · 洛安 目睹”；落雷后洛安 `mood=紧张`、保留目睹记忆、禾音受惊；双尺寸均无溢出、无控制台错误与外部请求；实拍 `.tmp/v2/screenshots/cognition-{farmer,wonders,shock}-{480,320}.png`，报告 `.tmp/v2/reports/cognition-browser.json`。
- `npm run world:cognition:soak` 通过（`.tmp/v2/reports/cognition-soak.json`）：42/7/123 三种子各 900 秒：甘霖 27 次、信仰 100、星愿龛使用 8–9 次且禾音献麦 1 次、望河城好感 +1、三记落雷把粮仓从满耐久打到 0 触发资源危机并在 90 秒内优先修回 22（修复 3 次，存活 7–8 人）；山脊改道 24.3→25.1 米并记忆、药泉把麦田移到更近处、英雄质疑回应；存档往返一致约 52 KiB。
- `npm run world:community` 与 `npm run world:city` 在 S07 后复跑通过（面板新增信仰/畏惧行无溢出/无错误）。
- 旧谷 `npm run world:soak` 20 种子 × 30 分钟在 S07 后复跑通过（全部 `beacon=true、bad=0`，trips 45–64、完成目标 16–45，与 S06 最终结果一致）；`npm run check:docs` 通过（文档 33 份、本地链接 214 项）。
- 尚未跑完整发布回归链（validate/examples/build/test:offline/test:visual/world:api/world:vault/world:economy/world:powers/world:fords/world:growth/balance/perf 及最终 ZIP）；留到 S08 收口。

## 已知限制与风险

- 无新增持久字段；商路改道记忆、禾音见闻、转述去重、神龛祭祀冷却、英雄疑虑均由既有状态/事件/记忆/时间推导；若未来要记录更细的信念数值或长期教义，需要升存档版本并补迁移校验。
- 禾音祭祀 `recordDay` 对相同文本去重，历史只保留首次“献上新麦”；实际会按神龛使用冷却重复进行并增加 `shrine.uses` 与信仰。
- 望河城好感见证仅由 7 米内守卫/中立旅人触发；旧谷无神迹/无改地的长测流程没有新增随机消耗，20 种子旧谷回归待最终确认。
- 水神迹与深渊会改变道路；商路改道依赖真实 `route` 重算，极端完全封锁会暂时让绮罗留谷等待，不影响旧档与存档校验。
- 美术仍复用既有模型与配色；S08 将列美术体验优化清单。
- 所有截图/录像/报告只在 `.tmp/` 下，不入 Git；未推送、合并、打标签或发布。

## 下一步

1. **S08 完整回归与交付**：跑完整验证链（`check`/`check:docs`/`validate`/`examples`/`test`/`build`/`test:offline`/`test:visual`/`world:api`/`world:vault`/`world:economy`/`world:powers`/`world:fords`/`world:soak`/`world:growth`/`world:community`/`world:cognition`/`balance`/`perf` 等）；多种子长测汇总；性能/内存对照；离线 HTML 与源码 ZIP；全部实拍与代表性事件；美术体验优化清单；已知问题与最终报告；更新 CURRENT/HANDOFF 并建立最终本地检查点。

## 未提交/注意

- `tools/living-blessings.mjs` 仍是接手时未跟踪的录屏草稿，不属于本轮，勿提交。
- 本轮改动需以本地检查点提交，提交信息遵循 Conventional Commits；提交身份 `LiPeng <lipeng.dev@163.com>`。未推送、未合并 main、未打标签。
