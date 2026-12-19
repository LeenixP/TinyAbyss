# 内容扩展

先读 [类型与字段](../../src/game/types.ts) 和 [当前注册表](../../src/content/dungeon.ts)。素材 ID 见 [视觉契约](../../src/contracts/visual.ts)。运行 `npm run check` 与 `npm run test`。配置草稿可以用 `validate({ monsters: [...monsters, draft] })` 试验。每个传入的数组替换对应分类，省略的分类沿用正式数据。

## 只改数据时

|目标|入口与样本|约束|
|---|---|---|
|同技能组职业|在 `classes` 添加 `{ ...knight, id: 'guard', name: '守卫', def: 5 }`|职业的 `skills` 必须是四个存在的技能 ID（按 1–4 栏位）。用 `createRun(42, 'guard')` 启动；ready 阶段的职业按钮来自 `classes`。|
|技能|从 `skills` 的 cleave、arc、bastion、mend 选模板|按数组下标绑定栏位。前四个位置用于当前界面。扩栏前先更新 UI、快捷键和存档迁移。|
|装备、遗物、技艺|在 `rewards` 追加带 `mods` 的记录，参照 blade、amber、ice|均为本局永久强化，每项最多一次。类型用于展示，当前没有换装槽位互斥。关间从未获得项抽三选一。|
|怪物|在 `monsters` 复用 bones 派生变种，参照 veteran；首领参照 `forgeBoss`|ID 在怪物和职业之间唯一。模型决定挂接的表现，boss 模型必须带 `boss: BossConfig`：`phaseAt` 为转阶段生命比例，`slam.every/duration/radius/power` 按阶段 I/II 给周期、时长、半径与倍率，`slam.recovery` 为阶段 II 后摇倍率，`enrage` 为转阶段文字与特效；非 boss 模型不得携带。|
|房间|在 `rooms` 增加 `{ id, name, tier, spawns }`，用 `at(怪物ID, x, z)` 排布|横向 X、纵深 Z，各在 ±3.8 内。`tier` 为房位（1–3 普通房，4 首领房），`plans` 中的计划按房位引用模板下标，前三房主题互不重复。末房清场后通关。在 [landscapes.ts](../../src/content/landscapes.ts) 的 layouts 添加同 ID 的主题、门位和道具配置。首房 intro 按英雄、敌人索引排列。|

时间单位为模拟秒，`crit`、`haste` 和 `leech` 使用比例值，伤害倍率 `power` 取 1 表示 100% 攻击。治疗和护盾的 `range` 为 0。伤害类技能不带 `jumps` 时伤害覆盖身边敌人，正整数跳数开启逐次衰减的最近目标连锁。AI 优先足额治疗，之后按技能表顺序找可用技能。关闭自动技能仍会走位与普攻。

## 需要新机制时

- 查 [命中结算](../../src/game/combat.ts) 的 `hit` 与 `impact`。寒霜刻印使用 `freeze` 保存持续秒数，雷击时设置目标的 `chill`，剑击时读取状态，[固定步进](../../src/game/step.ts) 维护减速。类似机制先扩展 `Upgrade.mods` 或 `Effect`，同步 [配置校验](../../src/content/validate.ts)。伤害与特效事件都在模拟层产生，禁止从动画回调反写血量。
- 命中结算会额外产生只读 `hit-result` 事件（source/target/move/outcome/damage/absorbed/hpLoss/crit，可选 tactic）；反伤单列为 `move:'retaliate'`。表现层与音效只读该结果（`engine/feedback.ts`），不得根据 shock 特效、飘字文本或伤害阈值判断重击。新增招式/反馈请扩展结果分类并补分流测试。
- 被接招锁定的危险招命中时，模拟派发 `fx:'ward'`（盾面弧光，`tint` 为 `ward` 接首招 / `guard` 留给狂暴）替代砸地与吐息特效；接首招成功再派发 `fx:'rebound'`（从英雄到首领；冰卫冰扇带 `tint:'frost'` 为折返冰扇）。未锁定与落空照常结算；冰卫砸地落点为 `frost` 冰裂加寒霜 `shock`，不冒火。冰卫与锻王都配置 `boss.parry`：二阶段首招分别固定开扇/重锤，开扇开场后 `GuardState.phase2Repeat` 保证下一招不会立刻再接开扇；每招起手写入 `Actor.phase`，跨半血仍按锁定阶段结算，读档恢复预警沿用同一组阶段参数。表现层据此区分「被化解」与「吃到重击」，不要在渲染层猜测。
- 关间随机事件见 `events` 表与 [run.ts](../../src/game/run.ts) 的 `eventRoll` / `eventBuy` / `eventSkip`。清场后按种子与房间哈希判定是否触发（不消耗 `run.rng`，概率 30%，当前为「幽泉」15 金币回复 40 生命）。旧规则进入独立持久 `event` 阶段并保存事件 ID；新规则清场直接选卡，命中幽泉记 `Run.spring=true` 并在同次商店把药剂替换为幽泉（跳过商店或换房后清空），净回血为 0 时禁购。选卡页可按 `Run.visitShop` 切换「选后直接走 / 进店」；首店只卖恢复与词条，第 1 房最左未选卡存入 `Run.reserve` 到第二店按首店价 30 出售（已取得则普通货架补位，到店/第二房结束到期）。
- 关间商店在 `run.ts` 的 `SHOP`、`shopBuy`、`shopLeave`：新规则按选卡页安排进店或直接走（进店即使买不起也会打开货架，按钮标「金币不足 · 差 N」）；首店只卖恢复与词条，第二店出预留卡（首店价 30）或普通补位，之后按房位价；货架与预览由 `previewOffer` 同源生成并存入 `Run.shop`。存档校验要求每类至多一件、严格验价（含幽泉与预留价）、售出状态与已拥有强化/词条一致。改价格或回复量只动 `SHOP`/`events`；改货架种类需要同步界面与校验。
- 修改 ID、静态数值、关卡顺序、技能数组或持久字段前，检查 [存档校验](../../src/game/save.ts)。版本 1 按当前内容核对状态，跨版本兼容需要显式迁移。不能静默加载为新局。

职业用 `Unit.skills` 声明四槽技能 ID（`skillsFor(classId)` 取栏）；新增技能可先用 `frostburst` 的近身范围伤害模板替换一个槽位试装。

新增行为在 [模拟测试](../../tests/simulation.test.ts) 补固定种子正反例。用 `npm run validate` 检查外观引用、几何和动作，用 `npm run examples` 运行 [试装样例](../../examples/recipes.ts)。调平衡时复核通关与战败样本，避免靠删断言解决变化。最后在浏览器检查图标、提示文字、动作命中点和遮挡。

## 武器词条

`affixes` 定义单一武器槽的可选词条（icon、description、mods）。正式背包（pack 面板）只展示当前词条与替换差值（显式正负号、允许换行），不提供免费切换按钮；词条必须在行脚商处以新规则 36 金币（旧规则 24 金币）购买替换（`shopBuy` 原子扣款）。`setAffix(run, id)` 保留为底层试装与旧档恢复接口：按已损失生命同步生命上限（可逆、反复切换不回血），并夹紧冷却上限；`affix` 字段在旧 v1 存档缺省为 null。新规则开局预装词条会被存档校验拒绝，旧规则旧档已有词条保留。

技能进化在 `evolutions` 表声明：`skill` 指定技能，`requires` 必须恰好两个已存在强化，`power`、`decay` 覆盖连锁的初始倍率与每跳衰减，可选 `targets: 'chilled'` 让进化招式改选带霜敌人（与近身范围取并集去重，每敌只结算一次）。同一对材料（雷鸣回响 + 寒霜刻印）按职业技能栏给出两套打法：骑士「天罚雷暴」→ 连环雷伤害 170%、弹射不衰减；祭司「霜华新星」→ 霜爆伤害 170%、目标改为近身范围与带霜敌人并集，普通霜爆保持近身。`combat.frostburstTargets` 同时驱动自动施放条件与实际结算。统一用纯查询 `evolutionFor(classId, owned, skillId)` / `evolutionsFor` / `evolutionFromPick` 判定：必须同时匹配职业技能栏、材料与技能，同材料不会跨职业假激活。模拟、属性页、脚下法阵与选卡/商店预览共用该查询，预览用临时集合显示「选后进化」与实际招式名，不消耗随机数。模型外观也按 `evolutionsFor` 的差异挂到英雄 `sockets.mainHand`（`judgment` 分叉剑脊、`frostnova` 悬浮冰环）；新增进化需要在 `engine/actors/index.ts` 的 `buildAttachment` 注册对应几何，否则仅有效果与法阵变化、没有可见挂件。

冷缩分工（新规则 ruleset 2）：`刹那沙漏`（hourglass）只缩短 `damage` 类攻击技能 20%，`回流晶石`（prism）只缩短 `guard` / `heal` 类防护与治疗技能 28%，`疾驰` 词条仍缩短全部技能 10%；由 `run.cooldown` 按技能 `effect.type` 统一派生，旧规则保持全技能共享冷却。商店/背包说明与真实适用技能一致。

怪物变种示例：`content/dungeon.ts` 的 `thorn` 棘刺凝胶复用 `gel` 数值并加上 `content/landscapes.ts` 的 `costumes.thorn.spikes` 与紫粉配色；它已编入各房位的变体模板。`frostguard` 冰晶守卫是 `frost` 房间的首领，与熔火锻王按种子轮流出现。

首领蓄力节奏全部来自 `content/dungeon.ts` 的 `forgeBoss`：阶段 I 每 3 次出手蓄力（2.32 秒、半径 1.65、倍率 1.65），生命降至 50% 进入阶段 II，改为每 2 次出手（1.82 秒、半径 2.18、倍率 1.95、后摇 ×0.62）。`combat.blastRadius(run, actor)`、`impact`、`enrage` 与 `step` 均读取该配置；校验拒绝缺失、阶段阈值越界、周期小于 2、元组长度错误或未知演出特效。
- `BossConfig.parry?: { opening: 'slam' | 'cone' }` 标记可接招首领与二阶段固定开场招式（当前仅熔火锻王 `opening:'slam'`，仅新规则生效）。新局默认 `Run.guard={plan:'first',used:false,lock:null,phase2Start:false}`：进入预警时按预设锁定 parry/reserve；接首招在扣防后伤害减半向上取整再过盾，英雄存活且首领仍活时反击一次非暴击普攻；留给狂暴只截断二阶段第一记有效重击（免伤、保盾、无还击）；落空清空锁定并保留机会。二阶段首招等当前动作结束后固定开场，预警形状不中途改变。校验要求 opening 为 slam/cone，cone 开场需存在锥形配置。

锥形招式（可选 `BossConfig.cone`）：冰晶守卫 `frostguard` 复用锻王关节、`crystal` 冰晶王冠装束与 `frost` 特效，在蓄力之外新增扇形吐息。`cone.every` 为触发周期（出手次数被其整除时释放），`duration`、`range`、`arc`（总张角弧度，< 2π）、`power` 均按阶段 I/II 配置。校验要求各阶段 `gcd(slam.every, cone.every) > 1` 以避免与蓄力同回合冲突。结算用 `combat.inCone(origin, aim, target, range, arc)` 判定距离与半角，边界含端点。预警事件复用 `fx: 'warning'`，附带 `arc`（扇形总张角，缺省为圆形）与 `tint: 'frost'`；锥形前摇与蓄力一样不受减速影响并锁定朝向。

`?capture&seed=2&trial=frostguard` 为隔离试装战斗入口（仅 capture 模式，将首房替换为指定怪物，不写存档），用于实拍验证非默认首领。

## 规则与难度

`game/run.ts` 的 `rules` 声明规则 ID（`normal`、`hard`）与派生倍率（`enemyHp`、`enemyAtk`、`roomHeal`），`ruleOf(id)` 取配置，`derivedStats(run, id)` 是唯一数值派生入口：英雄叠加强化与词条，敌人按倍率缩放后取整；`enter` 生成单位与 `save.ts` 校验共用该入口。`Run.rule` 随 v1 存档保存，旧档缺省 `normal`，非法规则或按普通数值伪造的困难档敌人会被拒绝。开局在设置面板点击「冒险规则」可在标准/困难间切换（仅 ready 阶段），新局与重试继承当前规则。
- `Run.ruleset` 区分旧局（1，缺省）、E10–E13 规则（2）与当前规则（3，新冒险默认）；旧局保持旧数值、抽取、首领与无尽规则到结束，重试沿用原版本，新冒险用最新版本；未知版本拒绝且不覆盖本机存档。新字段随任务加入并随 v1 存档校验。`tools/balance.ts` 现支持 `npm run balance -- <数量> [normal|hard]`，按职业/策略分层并输出分支比较与单轴扰动（见 [BALANCE](../reports/BALANCE.md)）。

## 无尽模式

`Run.endless`、`Run.cycle`（独立轮次，从 0 开始）、`Run.endlessCamp` 与 `Run.camp` 随 v1 存档保存，旧档缺省 `false` / `0` / `false` / `null`；可在开局设置中切换，新局/重试继承。`endlessCamp` 仅在 ruleset≥3 新开无尽时为 true，旧无尽（含旧档）继续 false 并保留原余烬规则。

- **新无尽（E15，`endlessCamp=true`）**：首轮前三房沿用标准清场选卡（以及进店选卡），首领房清场后进入轮末休整 `camp`，不再直接进入下一轮。营地可恢复一次（24 金 / 35 血，净回血为 0 拒绝）、换词条一次（36 金）、花 30 金换一次候选；未满六件直接收下一件，满六件必须点名替换一件，预览显示属性差值、失效/新增进化与实际生命且不写 Run；收下后重算属性、截顶生命并清冷却。营地结束只在确认离营时一次性提交 `nextPlanOf(seed, cycle+1, plan)` 的下一轮计划（从现有计划中排除上一轮，预告共用）并进入 `cycle+1` 的第 0 房；之后本轮普通房清场经 `step` 直进（沿用换房恢复、不选卡、不进店），首领后再入营地。奖励池只有 `rewards` 常规强化，不出现 `boons`，每项唯一且最多 `CAMP.upgradeLimit=6`；`advanceDirect` 只用于 `cycle>0` 的普通房。开局/读档/导入不补发任何旧进度的余烬。
- **旧无尽**：保持原逐房奖励与余烬补位，`boons`（余烬锋芒/壁垒/心火/汲能，`boonCaps` 4/4/4/3 层）、无六件上限、无休整；全部封顶后 `reward` 直接推进。旧档读取不丢物品。新规则（ruleset 2+）抽卡、商店与营地候选用独立 `STREAM` 排稳定顺序后过滤；旧规则保留原随机序列。
- **存档与数值**：新无尽只允许 `cycle===0` 的选卡/商店，`upgrades` 为唯一常规强化且 ≤6；`camp` 仅可在新无尽首领房且四项售出标志自洽，并清空选择/商店/事件/关键结果、重置接招为未用未锁定。旧无尽继续校验 1–3 张选卡、余烬层数上限与 `upgrades.length <= 4*cycle+room`。`ENDLESS_LIMITS` 成长不变：前 10 轮每轮敌人生命 +10%、攻击 +8%（第 10 轮 2.0×/1.8×），之后每轮 +25%/+12%，第 40 轮封顶 9.5×/5.4×；与规则倍率相乘后在 `derivedStats` 取整；`kills` 按 `cycle * 每轮怪物总数`（每轮 14 只）累计。

## 外观与首胜成就

`content/landscapes.ts` 的 `outfits` 定义开局可选外观：`default` 始终可用，`frostblue`（霜蓝誓约）由首次通关解锁，`embergold`（熔金誓约）由困难通关解锁，`voidviolet`（虚空回响）与 `verdant`（翠焰誓约）分别由无尽第 5、10 轮解锁；都只覆盖英雄配色（cloth/armor/hair/trim/glow），不改变任何数值。`engine/world.ts` 在重建单位时把所选外观配色叠加到职业装束之上；存档字段 `Run.outfit` 校验外观 ID，`Run.rewarded` 防止同一局重复结算。`session.settleRun` 在胜利时一次性累加 `wins`、写入成就 `first-win` 与外观解锁；`ui/hud.ts` 在 ready 阶段且解锁了额外外观时显示 `.outfit-row` 选择条，`ui/screens.ts` 的冒险档案与胜利结算展示成就和解锁状态。

主题/布局样例：`engine/scene/themes.ts` 的 `garden` 废弃庭院配色，`content/landscapes.ts` 的 `layouts.courtyard`（gate -0.32 与 intro 出生点）及 `dungeon.trialRooms` 的 courtyard 试装房间。它不在默认 4 房进度表，工坊场景下拉可选「废弃庭院」。
