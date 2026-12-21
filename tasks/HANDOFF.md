# 松灯谷 v2.0 交接 · 2026-12-21

`feature/v2.0-living-world` 停在 W16。接手基线 `960855e`，本地修复 `65d9289`，浏览器验收脚本 `6a151fe`。文档提交号用 `git log -1 --oneline` 查看。未推送、合并或发布。此前的阶段记录见 `git show 960855e:tasks/HANDOFF.md`。

## 直接体验

Chrome 双击本机 `.tmp/v2/index.html`，跳过智慧设置即可离线游玩。在「神力 → 自然与地形」试山丘、池塘、平路与恢复。单文件 840,424 字节，SHA-256 为 `773f06a75ff77880c2afc8abc1a867b73fed65f410204adb200d79998d546cd9`。保留原路径以便续档，迁移前导出 JSON。旧录像 `.tmp/v2/videos/{house-480-1x,fair-320-4x}.webm` 拍于修复前。

## 已完成与代码入口

以下路径相对 `src/living/`。先看[世界设计](../docs/design/LIVING_WORLD.md)和[认知边界](../docs/design/LIVING_COGNITION.md)，旧文档中的存档版本以当前源码为准。

- `main.ts` 的 `advance` 每步依次调用 `cognition.boundary`、`adventure.ts` 的 `step`、`save.ts` 的 `chart`。30 Hz 本地结算，网络候选不阻塞模拟。神谕影响决定，玩家选中的神力由 `divine.ts` 的 `cast` 校验并记录，`cognition.ts` 可重演。v1 入口和存档独立。
- W14–W16 已有选址、施工、农人禾音、商人绮罗与风铃粮亭。`village-plan.ts` 按实际送粮、关系和交易决定是否建亭，`village-land.ts` 同步建筑障碍，`society.ts` 与 `farmer.ts` 处理换址、当面交粮和商路保护。
- `map.ts` 统一高度、碰撞、双桥和三处可升降浅滩。可走范围 x ±22、z ±14，半米网格 89×57，A* 寻路。`earth.ts` 的 `sculpt` 先验证候选图、连通性和在途路线，再写入 `w.divine.terrain`。现有笔刷是最多 16 处不重叠的圆，半径 1.5 或 2 米。`scenery-land.ts`、`scenery-relief.ts` 和 `view.ts` 负责显示和选点。
- `save.ts` 写版本 6，接收 1–6，键为 `tiny-abyss.living.2`。JSON 用于恢复，Markdown 仅供阅读。种子 123 在地形专项第 536 秒，林鹿走到建塔清掉的树旁，旧版读档误判阻塞。现先加载笔迹，再由 `validateVillage` 同步地块，最后检查改地连通性。回归见 `tests/living-brush.test.ts`，塔身内的非法坐标仍会拒绝。

## 未提交内容

- 接手时共 5 项。地形检查 `tools/living-relief.ts`、`tools/living-fair.mjs` 和 `package.json` 的 `world:fair` 已随上述检查点提交。原始 5 个文件备份在本机 `.tmp/v2/handoff-960855e/intake.tar`，同目录的 `index.html` 是修复前备份。
- `tests/living-frontier.test.ts` 只有 3 个预期用例。缺少 `frontier.ts`、`faults.ts`、`World.realm` 与 `undo`，放在原路径会阻断类型检查和测试。已原样移到 `.tmp/v2/handoff-960855e/living-frontier.test.ts`，哈希核对一致。下轮分拆后按功能逐条恢复，勿整份启用。保留此目录，Git 不跟踪它。
- `tools/living-blessings.mjs` 原地未跟踪，仅通过 `node --check`。它会录制视频并等待农田生长，尚未验证取景、点击和麦田生长时序。需要录制时先构建，再运行 `node --import tsx tools/living-blessings.mjs`。收尾未发现项目测试、构建或录屏任务仍在运行。

## 后续建议，均未实现或验证

1. **地图扩展**。先统一边界、网格和坐标换算，保留旧谷种子、地标与角色 ID，再沿东西两端接路。同步检查 `map.ts` 的边缘抬升、障碍索引和 A* 的 `Int16Array` 前驱容量，`main.ts`、`save.ts` 和 `view.ts` 的 24×16 探索格、镜头、拾取及场景分块。新版本先测旧档迁移、跨区寻路、门口可达和 400,000 字节存档上限。验收脚本也有固定投影和 384 格假设。
2. **连续山脉与深渊**。建议用折线和半径表示一笔，按线段距离连续抬高或下切。地表、碰撞、直线通行和寻路共用轮廓。保护桥河、建筑、活物、出生点及必要通道。整笔验证后一次扣费，失败不改变世界。先测跨区阻断、绕行、撤回、非法输入、读档与重演，再接拖绘界面。
3. **敌对部落与敌对城市**。先做单个部落的营地、巡逻、追击与回撤，再用同一套阵营和路线规则做城门、守卫换防与补给。沿用本地伤害结算，覆盖追击边界、断路和读档。现有哨营与遗庭尚无阵营模拟。
4. **中立单位**。建议从独立商队开始，保存队伍 ID、货物、目标和往返次数，遇险绕行或撤退。与绮罗的既有账目分离，验证到站交割、途中续档和重复交付。草稿只查移动距离，后续应按阵营和目标分别验证巡逻。

## 验证和复建

本轮使用 Node.js 24.15.0 和已有依赖。类型检查、下列 40 项定向测试和地形专项通过。6 个种子共 172,800 步、120 次恢复。Chrome 159 离线通过目录备份恢复、480×540 与 320×360 粮亭、神力、JSON 导入和各 3 次关页重开。报告在 `.tmp/v2/reports/` 的 `relief.json`、`vault-native.json`、`fair.json`。

干净检出先执行 `npm ci`。以下命令从仓库根目录运行，`npm run world` 生成体验文件。

```powershell
npm run check
node --import tsx --test tests/living-map.test.ts tests/living-brush.test.ts tests/living-earth.test.ts tests/living-causeways.test.ts tests/living-settlement.test.ts tests/living-bounty.test.ts tests/living-save.test.ts tests/living-vault.test.ts
node --import tsx tools/living-relief.ts
npm run world
npm run world:vault
npm run world:fair
npm run check:docs
```

本轮未做完整回归、长录屏、性能复测或真实服务调用。后续按[测试指南](../docs/development/TESTING.md)依次补 `npm run check`、`npm run validate`、`npm test`、`npm run examples`、`npm run build`、`npm run test:offline`。画面变更补 `npm run test:visual` 并看实拍。v2 补 `npm run world:check`、`npm run world:api`（本地模拟）、`npm run world:soak`。地形与神力补 `npm run world:powers`、`npm run world:fords`，聚落长测用 `npm run world:growth`。不要复用历史凭据。
