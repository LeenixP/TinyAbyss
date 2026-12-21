# 松灯谷 v2.0 交接 · 2026-12-21（W17）

`feature/v2.0-living-world` 在 W17 完成世界地图底层扩展。上一交接 `cfeaf20`，本轮检查点看 `git log -1 --oneline`。未推送、合并或发布。此前阶段见 `git show cfeaf20:tasks/HANDOFF.md`。

## 直接体验

Chrome 双击本机 `.tmp/v2/index.html`，跳过智慧设置即可离线玩。M 或「世界」看全图：地图从旧谷扩到 88×56 米（面积 4 倍），旧谷周围有翠冠密林、霜脊山脉、月镜湖、风语草原、栖木集、黑牙荒野、黑牙营地、望河城、古王遗庭。

## 本轮完成（W17 地图底层）

- `map.ts`：`WORLD` 为 x ±44、z ±28（88×56，4 倍），`LEGACY_BOUNDS` 仍是旧谷 ±22/±14；`GRID_W/H/N`=177×113×20001（半米网格），`KNOWN_W/H/CELLS`=44×28×1232，`LEGACY_SITE_COUNT`=13。旧谷 13 地标的坐标、名称、种子序列和原公式保持；新增 9 地标（id 13–21）、2 座外围桥 `farBridges`、17 条路和 10 个 `regions`（valley/forest/mountain/lake/grass/village/wild/camp/city/ruin，各有 danger 与 note）。
- 区域地形只在旧谷外混入：`outerGround` 给山脊抬高、湖下挖、城/村平台，`regionAt/inLake/isWater` 共用。`walkable`/`clearLine`/寻路都认湖、远桥与所有新地标。`route` 改为可指定 `Bounds` 的 A*（`routeCost`/`routePrev`/`routeSeen` 复用缓冲），旧区寻路结果与旧版一致。
- `save.ts` 写版本 7（读 1–6）：`known` 384→1232 居中映射（j+6,i+10），`w.sites` 13→22 补 `{seen:false,readyAt:0}`；其余旧校验改新边界。`view.ts` 镜头缩放上限、拖动界、地图全图与未探明格用新尺寸；`hud.ts` 探索百分比和区域列表（未见地区显示未探明）；`main.ts` 的 `region-` 选择；`scenery-land.ts` 改为按 `VIEW` 动态分块、按区域着色、5.6k 地被与 235 芦苇、湖面；`scenery.ts` 画外桥。`adventure.ts`/`mind.ts`/`farmer.ts`/`divine.ts`/`earth.ts` 里的旧边界、旧地标假设按 `LEGACY_BOUNDS`/`LEGACY_SITE_COUNT` 收口。
- 新测试 `tests/living-expansion.test.ts`（3 项）：面积 4 倍与 10 类区域/22 地标、6→7 版迁移（探索格居中、新地标归零、新区域可达）、新坐标探索记账/湖不可走/山体抬高/望河城与黑牙营地区域及跨区路线。其余 living 测试只改 `KNOWN_CELLS` 等常量与个别旧 API 断言。
- `tools/living-check.mjs`：版本 7；点地面后若意外弹出只读家园面板先 `close` 再继续（新镜头下该点落在地标上，读档状态未变）。`living-fords/growth/relief/soak/vault-check` 同步 `KNOWN_CELLS`。

## 验证（本轮）

`npm run check` 通过；`npm test` 222 项全过（含新 3 项）；`npm run world:check` 通过（Chrome 159、480×540/320×360、神谕、商路、建设、JSON 往返、双窗口）；`npm run world:powers`、`npm run world:fords`、`npm run world:soak`（20 种子 × 30 分钟）、`npm run world:growth`（30 种子 × 1 小时）通过；报告在 `.tmp/v2/reports/` 的 `browser.json`、`soak-node.json`、`growth.json`、`ford-stress.json`、`powers-browser.json`、`map-expansion.json`。`makeLand` 24→127 ms、9000 步 297→477 ms 的粗测只供参考（数值见 map-expansion.json）。未跑完整回归。

## 下一步

1. **连续山脉与深渊（S02）**。当前只有 16 个不重叠圆笔刷（`earth.ts` 的 hill/pond/path，半径 1.5/2）。按折线+半径一笔的连续笔迹做成立：按线段距离连续抬高/下切、强度、平滑、局部恢复、撤销；先验证地表、碰撞、直线通行、寻路共用轮廓；保护桥、河、建筑、活物、出生点与必要通道，整笔验证后一次扣费。还要笔刷预览、大小/强度调整、连续施放/取消。旧谷 13 地标与新 9 地标边界都要保护。
2. **区域活动（S03 余下）**。现在只有 `regions` 元数据与危险/文字提示，还没有按区域分布的生物、资源和势力活动；`makeLand` 的树木/岩石密度按 kind 有差异，但无新 NPC。需补不同区域的资源、危险、角色活动与探索价值，且镜头离开不能停该区模拟。
3. 之后：敌对部落（S04）、设防城市与中立单位（S05）、多角色自主生活（S06）、神力认知联动（S07）、完整回归与交付（S08）。详见 goal-objective 与 docs/design。

## 未提交/注意

- `tools/living-blessings.mjs` 仍是接手时未跟踪的录屏草稿，不属于本轮，勿提交。
- 所有截图/录像/报告只在 `.tmp/`，不入 Git。未推送、合并或发布。
