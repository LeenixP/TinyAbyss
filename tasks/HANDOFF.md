# 第二阶段交接（基线加固完成）

- 工作区 TinyAbyss。运行入口 dist/index.html 由 npm run build 生成（约 605 KiB），Git 忽略。Node 24 + TypeScript + Three.js。无后端、运行时下载或音频。开发先看 AGENTS.md、任务 ID 和对应指南。
- 本阶段完成 4 项：
  - SAVE-01：`tests/fixtures/v1.json` 收录前摇、三选一、胜、败四份 v1 样本；`tests/continuity.test.ts` 断言往返、恢复后下一步一致（前摇续跑 120 帧摘要）、未知版本/版本类型拒绝。
  - VIEW-01：`tests/fixtures/view-baseline.json` 固定种子 2 首房 142/204/434 帧状态与血条框；World 血条按真实宽度找最近不交槽位，飘字避开血条并降层；browser `viewAudit` 断言状态一致、血条不叠压、血条压在飘字上，`test:visual` 写 3 张局部图。
  - PERF-01：新增 `npm run perf`（tools/perf.mjs）；测量机与 CPU 8× 两档帧时分位、30 次换房几何/纹理/program 计数记于 docs/PERF.md；顺手消除 `Stage.project` 每帧 Vector3 分配、HUD 同值 CSS 变量重写。未发现换房资源持续增长。
  - BAL-01：`npm run balance` 改为三策略（首项 / 偏攻击 / 偏生存）对比；500 种子结果记于 docs/BALANCE.md，未改数值。
- 本轮验证：check、validate、9 项模拟测试、test:offline、test:visual 全过（Chrome 159 断网 file URL；雷击帧 160 次绘制 / 35837 三角面）。
- 既有功能保持不变：骑士 4 技能、9 强化、4 房间、两阶段熔火锻王；自动首选种子 2 胜、6 败。
- 下一步：按 BACKLOG 进入「构筑扩展」：CLASS-01 → SKILL-01 → CLASS-02，并行 ITEM-01、UI-01；先读对应入口再改。稳定区接口改动须兼容并附回归。
