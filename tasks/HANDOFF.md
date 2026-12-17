# 第三阶段交接（职业技能与祭司完成）

- 工作区 TinyAbyss。运行入口 dist/index.html 由 npm run build 生成（约 608 KiB），Git 忽略。Node 24 + TypeScript + Three.js。无后端、运行时下载或音频。开发先看 AGENTS.md、任务 ID 和对应指南。
- 本阶段完成 3 项：
  - CLASS-01：`Unit.skills` 声明职业四槽技能 ID，`skillsFor(classId)` 按职业取栏；run/step/combat/save 的冷却、技能查询与存档校验都走职业栏。knight 50 种子指纹与基线一致，v1 旧档照常恢复。负例拒绝未知职业、缺少/重复/未知技能 ID、非四槽冷却。
  - SKILL-01：`content/dungeon.ts` 新增 `frostburst` 霜爆（复用 cleave 范围伤害与 frost 特效，150% 攻击，3.8 秒冷却），不加入默认四槽。`examples/recipes.ts` 以 knight 0 号槽替换验证范围内外伤害、冷却与四槽 HUD 不变。
  - CLASS-02：新增 `priest` 星辉祭司（125/14/3/10%，四槽 霜爆 / 星辉迸射 / 星幕 / 祈愿），`landscapes.costumes.priest` 复用「星辉祭司」装束，ready 阶段 `class-*` 按钮可同种子切换职业；seed 2 自动与手动均可通关。新截图 screenshots/13-priest.png。
- 本轮验证：check、validate（8 技能）、11 项模拟测试、examples、test:offline、test:visual 全过（Chrome 159 file:// 断网）；雷击帧 160 绘制 / 35837 三角面。`npm run balance` 尚未重跑（职业加入后留待平衡阶段）。
- 既有功能保持不变：骑士 4 技能、9 强化、4 房间、两阶段熔火锻王；默认种子 2 胜、6 败。
- 下一步：按 BACKLOG 继续「构筑扩展」ITEM-01、AFFIX-01、GROW-01、UI-01、BUG-01 等，再进探索扩展。
