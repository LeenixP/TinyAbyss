# 可独立领取的任务

> 阶段记录。当前进度以[任务页](../../tasks/CURRENT.md)为准。

依赖栏的「基线」指当前交付。入口栏同时限定读取与改动范围，测试与相关文档可同步更新。每项执行 check、validate、test。界面变更加 test:visual，行为和存档变更加 test:offline。涉及稳定区的新接口先确定兼容方案。

| ID · 优先级 | 目标与依赖 | 入口和复用 | 验收与专项测试 |
|---|---|---|---|
| SAVE-01 · P0 | 固化 v1 兼容样本。基线 | game/save.ts、tests/continuity.test.ts，复用 restore | 收录前摇、三选一、胜败样本。旧档恢复后的下一步结果一致，未知版本明确拒绝。 |
| VIEW-01 · P0 | 记录并改善密集近战遮挡。基线 | engine/world.ts 的 project 与血条，tools/browser.mjs | 种子 2 首房 142、204、434 帧保存局部基准，血条互不叠压，模拟结果不变。 |
| PERF-01 · P0 | 低配办公机长跑。基线 | tools/browser.mjs、engine/stage.ts、main.ts | 记录真实硬件、两档帧时分位和 30 次换房的几何与纹理数，识别持续增长。先出测量再修具体缺陷。 |
| SKILL-01 · P1 | 一种近身冰爆替换模板。基线 | content/dungeon.ts、examples/recipes.ts，复用 cleave 和 frost | 在样例中替换单槽，验证范围内外伤害与冷却，不在四槽 HUD 追加第五项。 |
| ITEM-01 · P1 | 增加一件吸血武器和一枚冷却遗物。基线 | content/dungeon.ts 的 rewards，复用 leech、haste | 无重复领取，极限冷却合法，治疗不溢出。跑 balance。 |
| MOB-01 · P1 | 棘刺凝胶变种。基线 | content/dungeon.ts、content/landscapes.ts，复用 gel、spikes | 单独试装房间中生成变种，验证配色、掉落、死亡和普通凝胶不变。 |
| MAP-01 · P1 | 组合一座废弃庭院。基线 | content/landscapes.ts、engine/scene/themes.ts，复用 RuinKit | 仅加一种主题和房间布局，在工坊验收门、矮墙和出生点，不改默认进度表。 |
| UI-01 · P1 | 键盘选卡与焦点回退。基线 | ui/hud.ts、screens.ts、main.ts | 方向键移动，回车只领取一次，关闭面板焦点回到触发按钮。加浏览器测试。 |
| BAL-01 · P1 | 采集三种选卡策略的收益。基线 | tools/balance.ts，复用 choose | 相同 500 种子比较首项、偏攻击、偏生存的用时和分房失败率，输出摘要，先不改数值。 |
| BUG-01 · P1 | 防多窗口覆盖同一存档。SAVE-01 | session.ts、ui/screens.ts | 两个同路径页面先后保存，旧窗口收到冲突提示且能导出副本。测试浏览器存储被禁。 |
| CLASS-01 · P1 | 增加职业技能 ID 列表。SAVE-01 | game/types.ts、run.ts、step.ts、combat.ts、save.ts，新增按职业取栏接口 | 默认骑士结果不变，第二套四槽模拟可切换，旧档恢复正确。配套负例。 |
| CLASS-02 · P1 | 接入祭司和开局职业选择。CLASS-01、SKILL-01 | content/、ui/hud.ts、screens.ts、main.ts，复用工坊星辉祭司 | 两职业栏位、装束和读档一致，自动与手动均跑完一轮。 |
| AFFIX-01 · P2 | 单一武器槽的词条与替换。SAVE-01 | game/types.ts、run.ts、save.ts、ui/screens.ts | 新增槽位和可逆数值计算接口。替换不重复叠加，预览差值与实战一致。 |
| EVENT-01 · P2 | 单个随机泉水事件消耗金币回血。SAVE-01 | game/run.ts、types.ts、save.ts、content/ 与 ui/screens.ts | 新增持久事件阶段和有种子抽取。金币不足时不可购买，跳过有效，读档不重抽。 |
| GROW-01 · P2 | 两次指定强化进化雷击。CLASS-01 | game/combat.ts、content/dungeon.ts、ui/screens.ts | 复用 chain 与 bolt，取得顺序不影响结果，升级条件与最终效果在属性页可查。 |
| BOSS-01 · P2 | 数据化锻王蓄力节奏。SAVE-01 | game/combat.ts、step.ts、types.ts，复用 warning 和 IMPACT | 将半径、周期和转阶段阈值移入首领配置，现有种子与前摇存档结果相同。 |
| BOSS-02 · P2 | 一名冰晶守卫首领。BOSS-01 | content/、actors/style.ts，复用锻王关节和 frost | 只新增一招锥形预警与结算判定，边界内外各一例，工坊和战斗都可辨识。 |
| META-01 · P2 | 独立图鉴档案。SAVE-01 | session.ts、ui/screens.ts，复用击杀信息 | 新建独立版本键，记录首次击杀，导入本局不覆盖档案。 |
| META-02 · P2 | 首胜成就与一种外观解锁。META-01 | 独立档案、content/landscapes.ts、ui/screens.ts | 重复读取胜利结算不重复发奖，开局能装备新配色。 |
| MODE-01 · P2 | 单档困难规则。SAVE-01、BAL-01 | game/run.ts、types.ts、save.ts、tools/balance.ts | 新增规则 ID 与数值派生入口，默认档回归不变，困难档存取一致。 |
| MODE-02 · P3 | 无尽模式一个四房循环。MODE-01 | game/run.ts、step.ts、save.ts、ui/screens.ts | 独立记录轮次，处理强化池耗尽与数值上限，模拟 10 轮无死循环或空选项。 |
