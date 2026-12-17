# 第十二阶段交接（BOSS-01 首领数据化完成）

- 工作区 TinyAbyss。上一检查点 21d88c5（EVENT-01）。
- 本阶段完成 BOSS-01：
  - `game/types.ts` 新增 `BossConfig` 与 `Unit.boss?`（phaseAt、slam.every/duration/radius/power、slam.recovery、enrage 文字/特效/半径/时长）；`content/dungeon.ts` 新增 `forgeBoss` 并挂到熔火锻王，数值与旧硬编码完全一致。
  - `game/combat.ts` 新增 `bossOf` / `phaseSlot`，`blastRadius(run, actor)`、砸地伤害倍率、`enrage` 全部读取配置；`game/step.ts` 的蓄力周期、前摇时长、阶段 II 后摇与新阶段阈值取自配置；`engine/world.ts` 读档重建预警改用配置半径。
  - `content/validate.ts` 要求 boss 模型必带合法配置、非首领不得携带，并校验阈值 (0,1)、周期整数 ≥2、元组长度、正数时长/半径/倍率、演出文字与特效。
  - 测试新增 BOSS-01；v1 前摇样本 digest、种子 2 通关与浏览器基线（142/204/434 帧、2 通关/6 战败）保持不变。文档 API/CONTENT_GUIDE 同步。
- 本轮验证：check、validate、18 项模拟测试、test:offline 全过。
- 下一步：BOSS-02 冰晶守卫（复用 boss 关节与 frost，新增锥形预警与结算）→ META-01/META-02 → MODE-01/MODE-02。
