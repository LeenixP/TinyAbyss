# 松灯谷 v2.0 交接 · 2026-12-21（S02）

`feature/v2.0-living-world` 在 W17 完成地图底层扩展（基线 `d3fe7bb`），本轮完成 S02 连续地形与深渊神力。本轮检查点看 `git log -1 --oneline`。未推送、合并或发布。此前阶段见 `git show d3fe7bb:tasks/HANDOFF.md`。

## 直接体验

Chrome 双击本机 `.tmp/v2/index.html`，点「暂时跳过」即可离线玩。M 或「世界」看全图。打开「神力 → 自然与地形」选择连绵山脉或深渊裂谷，移动鼠标可见笔刷范围；**按住左键拖动**画出路径预览，松开整笔生效。瞄准栏可切换半径（1.5/2.5/4/6 米）、强度（轻/中/强）、连施、撤销；右键或 Esc 取消进行中的笔迹；神力面板的「撤销地形」和 `Ctrl+Z` 也能撤回最近改地。普通模式一笔山脉/裂谷消耗 2 点星辉，创造模式免费且可连施。旧圆形山丘/池塘/土路/恢复原貌仍在同一菜单，点选施放。

## 本轮完成（S02 连续地形与深渊）

- `map.ts`：新增 `StrokeKind`（ridge/canyon/smooth/erase）、`TerrainStroke`、`TerrainUndo`、`Land.strokes`；连续笔迹以折线最近点 + 平滑钟形衰减叠加到独立高度层，保留旧 `earth` 圆笔刷公式与旧档行为。`ground`、`walkable`、`clearLine`、`route`、`isWater`、`editedNear` 共用同一轮廓；净高差 >+0.62/<-0.55 或坡度 >0.72 阻挡通行，深处低于水位 -0.28 形成积水。`refreshArea` 只重建笔迹包围盒与邻接边，和全量 `refreshLand` 结果一致；`refreshLand` 仍保留旧调用。
- `earth.ts`：`aimStroke` 吸附半米格、合并重复点并 RDP 简化到每笔 ≤48 点；`strokeError` 整笔校验边界、点数、半径、强度、河道/湖面/地标/聚落/地块/药圃/重生点/活人/目的地；`sculptStroke` 先在候选图上重算局部路网，确认全部路线连通后一次交付并记录撤销；`undoTerrain` 回退笔迹或旧圆笔刷（含复原时移除的旧圆笔刷）；`erase` 会清除范围内旧圆形笔刷。上限：96 道笔迹、2048 节点、32 步撤销；`syncEarth` 增加空地形快速路径；`loadTerrain` 同时校验旧圆笔刷、笔迹、撤销快照与静态保护。
- `divine.ts`：新增神力 `ridge`（2 星辉）、`canyon`（2）、`smooth`（1）、`erase`（1）、`undo`（0）；`Miracle` 支持连续笔迹与撤销；`aimAt` 兼容新神力；`cast` 整笔一次扣费/冷却，记录神迹与记忆；`miracleInput` 支持笔迹数组与撤销重放；`validDivine` 校验 `strokes`/`undo` 数组；`migrateTerrain` 为旧档补空并重置新神力冷却。
- `save.ts`：版本 8（读取 1–7）。版本 7 读档补 `strokes=[]`、`undo=[]` 和新神力 `used=-1`，保留旧地形；版本 1–6 迁移路径不变。神谕输入记录允许 guardian miracle 计划最长 `MAX_STROKE_POINTS+3` 项；有笔迹时也执行 `terrainConnected`。
- 界面/渲染：`view.ts` 增加地面拾取、屏幕投影、笔迹草稿与路径/笔刷预览；`main.ts` 增加拖动绘制、松开提交、右键/Esc 取消、连施保持瞄准、半径/强度循环、`Ctrl+Z` 与瞄准栏撤销；`hud.ts`/`valley.css` 添加 `strength`、`target-undo` 与窄屏换行；`powers-ui.ts` 新增图标、配色、卡片、提示与反馈。`scenery.ts` 的原始地形副本排除笔迹；`scenery-relief.ts` 按 `ground` 更新草地/草叶顶点、法线与色带，并为深谷生成水面池；`scenery-land.ts` 在笔迹变化时同步树石高度。
- 测试/工具：新增 `tests/living-terrain.test.ts` 6 项；新增 `tools/living-terrain-check.mjs`（`npm run world:terrain`，Chrome 480×540 与 320×360 真实拖动、预览、半径/强度、撤销、连施、读档后 Ctrl+Z、保护区拒绝）；新增 `tools/living-terrain-stress.ts`（`npm run world:sculpt`，3 种子大量笔迹/叠加/撤销/全量与局部重建/存档往返）。`tools/living-check.mjs`、`tests/living-save.test.ts`、`tests/living-expansion.test.ts` 更新存档版本 8。

## 验证（本轮）

- `npm run check` 通过；`npm test` **228 项全过**（含新增 6 项，旧版 222 项全部通过）。
- `npm run world:terrain` 通过：Chrome 159，480×540/320×360 各完成 13 点拖动山脊（普通星辉 8→6）、面板撤销、创造模式连施两条裂谷、导出后新页恢复再 Ctrl+Z、保护区拒绝；报告 `.tmp/v2/reports/terrain-browser.json`，实拍 `.tmp/v2/screenshots/terrain-*.png`。
- `npm run world:sculpt` 通过：种子 42/987/123 各接受 98 次笔迹、12 次撤销、同时最多 86 道笔迹/233–266 节点，存档 42–43 KiB，10 层叠加后完整撤回，局部/全量重建一致、读档重演与活物可达性全部通过；报告 `.tmp/v2/reports/terrain-stress.json`（每种子约 13 秒）。
- `npm run world:powers` 通过（480/320 旧神力流程 9 次施放）；`npm run world:check` 通过（Chrome 159，离线双尺寸、神谕、商路、建设、JSON 往返、关闭恢复、双窗口与重建）；`npm run world:fords` 通过（40 种子 264000 步）；`npx tsx tools/living-relief.ts` 通过（6 种子旧圆笔刷压力，含 28800 步/种子）。
- 未跑完整发布回归链（validate/examples/test:offline/test:visual/world:api/world:vault/world:economy/world:soak/world:growth）；这些留到 S08 收口，S02 相关验证已完成。

## 已知限制与风险

- 深谷水面用重叠圆池近似，峡谷侧壁只叠加岩石色带，尚无独立岩层网格/瀑布；放入下一阶段美术优化清单，不虚构为已完成美术。
- 笔迹上限为 96 道/2048 节点/每笔 48 点，超出会拒绝并提示；撤销栈最多 32 步，超出会丢弃最旧记录。
- 坡度阻挡使用笔迹高度层的解析梯度与净高差阈值，不是三角形级坡度；基地原始地形仍由原规则约束。平滑只作用于新笔迹层，旧圆笔刷仍由「恢复原貌」/「局部复原」处理。
- 极端压力测试报告 3 种子约 13 秒/次（含大量路径连通验证）；浏览器极端笔迹下的逐帧耗时尚未做仪表化基准，S03 扩区活动前需要关注。
- 所有截图/录像/报告只在 `.tmp/` 下，不入 Git；未推送、合并、打标签或发布。

## 下一步

1. **S03 区域活动与镜头外模拟**：当前 `regions` 只有地形、地标、危险提示和探索文字；`makeLand` 的植被密度按 kind 有差异，但还没有区域专属资源、危险遭遇、角色活动与探索价值。先补各区域真实活动（密林采集/草药、山脉矿点/险路、湖岸渔业或药岸、草原远行、荒野巡逻/遭遇、营地、城市、遗庭），并用固定步 `step(w,land)` 保持镜头离开时仍推进（不要依赖渲染帧）。
2. **S04 敌对部落**：黑牙营地/荒野的成员职业、采集/巡逻/哨戒/戒备/首领/增援与资源枯竭机制，受击后人口、资源、生产与战斗变化，可衰落/恢复/被消灭，禁止无成本刷新。
3. **S05 设防城市与中立单位**：望河城/栖木集的小规模城市原型与商人、冒险者、猎人、农人、矿工、流浪者、工匠等中立自主单位及基础关系事件。
4. **S06 多角色自治**：在长期运行下修正重复采集、无意义往返、目标抖动、同质化；让扩建、生产、探索、贸易、防御、迁居与互助由世界状态驱动，并保持存档多样。
5. **S07 神力认知联动**：山脉/深渊改道后的商路变化、神迹见证、畏惧/质疑、长期保护后的神龛等必须由真实观察和交流触发，保持本地模拟与模型解耦。
6. **S08 完整回归与交付**：完整验证链、多种子长测、性能/内存对照、离线 HTML、源码 ZIP、最终实拍与报告。

## 未提交/注意

- `tools/living-blessings.mjs` 仍是接手时未跟踪的录屏草稿，不属于本轮，勿提交。
- 本轮改动需以本地检查点提交，提交信息遵循 Conventional Commits；提交身份 `LiPeng <lipeng.dev@163.com>`。未推送、未合并 main、未打标签。