# 第十三阶段交接（BOSS-02 冰晶守卫完成）

- 工作区 TinyAbyss。上一检查点 88801bf（BOSS-01）。
- 本阶段完成 BOSS-02：
  - `game/types.ts`：`BossConfig` 新增可选 `cone`（every/duration/range/arc/power 阶段元组）；fx 事件可选 `arc`（扇形总张角，缺省圆形）与 `tint`（配色复用）。
  - `content/dungeon.ts` 新增 `frostguardBoss` 与怪物 `frostguard`（冰晶守卫，model boss，fx frost，470 HP，阶段 I 每 6 次、阶段 II 每 4 次出手释放锥形吐息）；`content/landscapes.ts` 新增 `frostguard` 装束（法杖、冰蓝配色、`crystal` 结晶）；`engine/actors/style.ts` 新增 `crystal` 选项，`engine/actors/index.ts` 在锻王头骨挂点叠加冰晶王冠。
  - `game/combat.ts` 新增 `inCone` 锥形边界判定（距离与半角，含端点），`impact` 处理 `cone`（frost 命中特效 + 倍率伤害）；`step.ts` 按配置触发锥形（预警事件带 arc/tint，施法动作 cast，前摇不受减速、锁定朝向、后摇正常结算）。
  - `save.ts` 校验支持 `cone` 动作/施法动作/仅首领配置拥有；`world.ts` 前摇读档重建锥形预警；`engine/effects.ts` warning 支持扇形预警（顶点施法者、朝向、扩张填充、边线）。`validate.ts` 校验锥形配置与「gcd(slam.every, cone.every) > 1」周期不冲突，保留动作新增 cone。
  - 工坊新增「冰晶守卫」预设，选中 boss + 冰晶守卫 + warning 播放可预览锥形；`main.ts` 支持仅 capture 的 `?capture&seed=2&trial=frostguard` 隔离试装战斗（首房替换，不写存档）。`tools/browser.mjs` 新增 frostguardUI，新截图 17-frostguard-studio / 18-cone-warning / 19-cone-impact。
- 本轮验证：check、validate、19 项模拟测试、test:visual（含冰晶守卫工坊/战斗验收）全过。默认四房、锻王前摇样本与基线不变。
- 下一步：META-01 图鉴档案 → META-02 首胜成就与外观解锁 → MODE-01 困难规则 → MODE-02 无尽模式。
