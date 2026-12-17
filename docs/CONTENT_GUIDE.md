# 内容扩展

先读 [类型与字段](../src/game/types.ts) 和 [当前注册表](../src/content/dungeon.ts)。素材 ID 见 [视觉契约](../src/contracts/visual.ts)。运行 `npm run check` 与 `npm run test`。配置草稿可以用 `validate({ monsters: [...monsters, draft] })` 试验。每个传入的数组替换对应分类，省略的分类沿用正式数据。

## 只改数据时

|目标|入口与样本|约束|
|---|---|---|
|同技能组职业|在 `classes` 添加 `{ ...knight, id: 'guard', name: '守卫', def: 5 }`|职业的 `skills` 必须是四个存在的技能 ID（按 1–4 栏位）。用 `createRun(42, 'guard')` 启动；ready 阶段的职业按钮来自 `classes`。|
|技能|从 `skills` 的 cleave、arc、bastion、mend 选模板|按数组下标绑定栏位。前四个位置用于当前界面。扩栏前先更新 UI、快捷键和存档迁移。|
|装备、遗物、技艺|在 `rewards` 追加带 `mods` 的记录，参照 blade、amber、ice|均为本局永久强化，每项最多一次。类型用于展示，当前没有换装槽位互斥。关间从未获得项抽三选一。|
|怪物|在 `monsters` 复用 bones 派生变种，参照 veteran；首领参照 `forgeBoss`|ID 在怪物和职业之间唯一。模型决定挂接的表现，boss 模型必须带 `boss: BossConfig`：`phaseAt` 为转阶段生命比例，`slam.every/duration/radius/power` 按阶段 I/II 给周期、时长、半径与倍率，`slam.recovery` 为阶段 II 后摇倍率，`enrage` 为转阶段文字与特效；非 boss 模型不得携带。|
|房间|在 `rooms` 增加 `{ id, name, tier, spawns }`，用 `at(怪物ID, x, z)` 排布|横向 X、纵深 Z，各在 ±3.8 内。`tier` 为房位（1–3 普通房，4 首领房），`plans` 中的计划按房位引用模板下标，前三房主题互不重复。末房清场后通关。在 [landscapes.ts](../src/content/landscapes.ts) 的 layouts 添加同 ID 的主题、门位和道具配置。首房 intro 按英雄、敌人索引排列。|

时间单位为模拟秒，`crit`、`haste` 和 `leech` 使用比例值，伤害倍率 `power` 取 1 表示 100% 攻击。治疗和护盾的 `range` 为 0。伤害类技能不带 `jumps` 时伤害覆盖身边敌人，正整数跳数开启逐次衰减的最近目标连锁。AI 优先足额治疗，之后按技能表顺序找可用技能。关闭自动技能仍会走位与普攻。

## 需要新机制时

- 查 [命中结算](../src/game/combat.ts) 的 `hit` 与 `impact`。寒霜刻印使用 `freeze` 保存持续秒数，雷击时设置目标的 `chill`，剑击时读取状态，[固定步进](../src/game/step.ts) 维护减速。类似机制先扩展 `Upgrade.mods` 或 `Effect`，同步 [配置校验](../src/content/validate.ts)。伤害与特效事件都在模拟层产生，禁止从动画回调反写血量。
- 关间随机事件见 `events` 表与 [run.ts](../src/game/run.ts) 的 `eventRoll` / `eventBuy` / `eventSkip`。清场后按种子与房间哈希判定是否触发（不消耗 `run.rng`），进入持久 `event` 阶段并保存事件 ID；购买扣金币回血（封顶生命上限），金币不足不能购买，跳过不扣费，两者随后进入三选一。读档不会重抽，非事件阶段残留事件 ID 会被存档校验拒绝。当前事件为「幽泉」（15 金币回复 40 生命，概率 30%）。
- 关间商店在 `run.ts` 的 `SHOP`、`shopBuy`、`shopLeave`：选完强化后买得起任何一件就进入 `shop` 阶段；货架由种子、房号与轮次确定并存入 `Run.shop`，存档校验要求每类至多一件、售出状态与已拥有的强化/词条一致。改价格或回复量只动 `SHOP`；改货架种类需要同步界面与校验。
- 修改 ID、静态数值、关卡顺序、技能数组或持久字段前，检查 [存档校验](../src/game/save.ts)。版本 1 按当前内容核对状态，跨版本兼容需要显式迁移。不能静默加载为新局。

职业用 `Unit.skills` 声明四槽技能 ID（`skillsFor(classId)` 取栏）；新增技能可先用 `frostburst` 的近身范围伤害模板替换一个槽位试装。

新增行为在 [模拟测试](../tests/simulation.test.ts) 补固定种子正反例。用 `npm run validate` 检查外观引用、几何和动作，用 `npm run examples` 运行 [试装样例](../examples/recipes.ts)。调平衡时复核通关与战败样本，避免靠删断言解决变化。最后在浏览器检查图标、提示文字、动作命中点和遮挡。

## 武器词条

`affixes` 定义单一武器槽的可选词条（icon、description、mods）。`setAffix(run, id)` 一次只装一条，再装会替换旧词条；`previewAffix(run, id).delta` 与 `statsOf(run)` 给出预览与实战一致的差值；`affix` 字段在旧 v1 存档缺省为 null。词条通过 `screens.ts` 的 pack 面板按钮（data-action `affix-<id>`）切换。

技能进化在 `evolutions` 表声明：`skill` 指定技能，`requires` 必须恰好两个已存在强化，`power`、`decay` 覆盖连锁的初始倍率与每跳衰减。当前「天罚雷暴」= 雷鸣回响 + 寒霜刻印 → 连环雷伤害 170%、弹射不衰减。属性页 pack 面板会显示条件与激活状态。

怪物变种示例：`content/dungeon.ts` 的 `thorn` 棘刺凝胶复用 `gel` 数值并加上 `content/landscapes.ts` 的 `costumes.thorn.spikes` 与紫粉配色；它已编入各房位的变体模板。`frostguard` 冰晶守卫是 `frost` 房间的首领，与熔火锻王按种子轮流出现。

首领蓄力节奏全部来自 `content/dungeon.ts` 的 `forgeBoss`：阶段 I 每 3 次出手蓄力（2.32 秒、半径 1.65、倍率 1.65），生命降至 50% 进入阶段 II，改为每 2 次出手（1.82 秒、半径 2.18、倍率 1.95、后摇 ×0.62）。`combat.blastRadius(run, actor)`、`impact`、`enrage` 与 `step` 均读取该配置；校验拒绝缺失、阶段阈值越界、周期小于 2、元组长度错误或未知演出特效。

锥形招式（可选 `BossConfig.cone`）：冰晶守卫 `frostguard` 复用锻王关节、`crystal` 冰晶王冠装束与 `frost` 特效，在蓄力之外新增扇形吐息。`cone.every` 为触发周期（出手次数被其整除时释放），`duration`、`range`、`arc`（总张角弧度，< 2π）、`power` 均按阶段 I/II 配置。校验要求各阶段 `gcd(slam.every, cone.every) > 1` 以避免与蓄力同回合冲突。结算用 `combat.inCone(origin, aim, target, range, arc)` 判定距离与半角，边界含端点。预警事件复用 `fx: 'warning'`，附带 `arc`（扇形总张角，缺省为圆形）与 `tint: 'frost'`；锥形前摇与蓄力一样不受减速影响并锁定朝向。

`?capture&seed=2&trial=frostguard` 为隔离试装战斗入口（仅 capture 模式，将首房替换为指定怪物，不写存档），用于实拍验证非默认首领。

## 规则与难度

`game/run.ts` 的 `rules` 声明规则 ID（`normal`、`hard`）与派生倍率（`enemyHp`、`enemyAtk`、`roomHeal`），`ruleOf(id)` 取配置，`derivedStats(run, id)` 是唯一数值派生入口：英雄叠加强化与词条，敌人按倍率缩放后取整；`enter` 生成单位与 `save.ts` 校验共用该入口。`Run.rule` 随 v1 存档保存，旧档缺省 `normal`，非法规则或按普通数值伪造的困难档敌人会被拒绝。开局在设置面板点击「冒险规则」可在标准/困难间切换（仅 ready 阶段），新局与重试继承当前规则。`tools/balance.ts` 支持 `npm run balance -- <数量> [hard]`。

## 无尽模式

`Run.endless` 与 `Run.cycle`（独立轮次，从 0 开始）随 v1 存档保存，旧档缺省 `false` / `0`；可在开局设置中切换，新局/重试继承。清完第 4 房后标准模式进入 `won`，无尽模式改为走关间事件或 `reward(run)`，在 `choose` 时房号回到 0 且 `cycle++`。

奖励池处理：`rewards` 11 项常规强化各限一次；无尽模式下未获得常规强化不足三张时，从 `boons`（余烬锋芒/壁垒/心火/汲能，`boonCaps` 为 4/4/4/3 层）补足候选，同一张选卡内不重复；当常规强化拿完且余烬增益封顶后，`reward` 直接推进下一房/下一轮（phase 保持 `battle`、不会进入空的 `choice`）。`upgrades` 映射合并 `rewards` 与 `boons` 供界面与 `mod` 求和，标准模式的奖励池与随机序列保持不变。

数值上限：`ENDLESS_LIMITS` 规定前 10 轮每轮敌人生命 +10%、攻击 +8%（第 10 轮为 2.0×/1.8×），之后每轮 +25%/+12%，第 40 轮封顶于 9.5×/5.4×；与规则倍率相乘后在 `derivedStats` 中取整。存档校验在无尽模式下允许 1–3 张选卡、余烬增益重复至上限、`upgrades.length <= 4*cycle+room`，`kills` 按 `cycle * 每轮怪物总数` 累计；标准模式保持原唯一性与三张选卡约束。

## 外观与首胜成就

`content/landscapes.ts` 的 `outfits` 定义开局可选外观：`default` 始终可用，`frostblue`（霜蓝誓约）由首次通关解锁，`embergold`（熔金誓约）由困难通关解锁，`voidviolet`（虚空回响）与 `verdant`（翠焰誓约）分别由无尽第 5、10 轮解锁；都只覆盖英雄配色（cloth/armor/hair/trim/glow），不改变任何数值。`engine/world.ts` 在重建单位时把所选外观配色叠加到职业装束之上；存档字段 `Run.outfit` 校验外观 ID，`Run.rewarded` 防止同一局重复结算。`session.settleRun` 在胜利时一次性累加 `wins`、写入成就 `first-win` 与外观解锁；`ui/hud.ts` 在 ready 阶段且解锁了额外外观时显示 `.outfit-row` 选择条，`ui/screens.ts` 的冒险档案与胜利结算展示成就和解锁状态。

主题/布局样例：`engine/scene/themes.ts` 的 `garden` 废弃庭院配色，`content/landscapes.ts` 的 `layouts.courtyard`（gate -0.32 与 intro 出生点）及 `dungeon.trialRooms` 的 courtyard 试装房间。它不在默认 4 房进度表，工坊场景下拉可选「废弃庭院」。
