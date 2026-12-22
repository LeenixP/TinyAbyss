# 公共接口速查

本文保留地牢版与共享模块的工程契约。松灯谷的默认入口是 `src/living/main.ts`，详见[世界设计](../design/LIVING_WORLD.md)与[构建测试](../development/TESTING.md)。

以 [game/index.ts](../../src/game/index.ts)、[game/types.ts](../../src/game/types.ts) 和 [visual.ts](../../src/contracts/visual.ts) 为准。所有动作时间以秒计。调用者持有可变 Run，渲染只读。

```ts
import { createRun, start, step, useSkill, choose, save, restore } from './src/game'
const run = createRun(2)
run.auto = false
start(run)
useSkill(run, 1)
for (let i = 0; i < 24; i++) step(run)
const resumed = restore(save(run))
if (resumed.phase === 'choice') choose(resumed, 0)
```

| 调用 | 约定 |
|---|---|
| createRun(seed, classId?, outfit?, rule?, endless?, plan?, ruleset?) / start(run) | 种子转为 uint32，默认 knight（可选 priest）、default 外观、normal 规则、标准模式（endless=false）、按种子选房间计划、默认最新规则版本 6（规则版本 1–2 仅用于旧局重建；旧规则保留事件页、旧货架与旧无尽）。未知职业/外观/规则、非法计划或未知规则版本抛错。ready 进入 battle。新规则 Run 额外字段：`visitShop`（默认 true=进店，false=选后直接走）、`spring`（本次清场触发幽泉，替换商店药剂）、`reserve`（首店最左未选卡预留，到第二店或第二房结束到期）、`endlessCamp` 与 `camp`（见“无尽模式字段”）；旧档缺省 true/false/null/false/null 并随存档校验。 |
| SLOTS / plans / planOf(seed) / nextPlanOf(seed, nextCycle, previousPlan) / CLASSIC_PLAN / validPlan(plan) / roomOf(run) | `SLOTS` 是一局的房位数（4）；`rooms` 是模板目录（11 个，每个带 `tier` 1–4）。`plans` 为 12 种合法计划（前三房主题互不重复，首领二选一），`planOf` 按种子确定性地选择，`nextPlanOf` 按种子与下一轮号确定性地从现有计划中排除上一轮，`CLASSIC_PLAN` 是旧存档的 `[0,1,2,3]`，`roomOf(run)` 取当前房间模板。`Run.plan` 随 v1 存档保存，旧档缺省为经典顺序。 |
| ENDLESS_LIMITS / CAMP / boons / boonCaps | 无尽轮次成长（softCap 10：前 10 轮每轮敌人生命 +10%/攻击 +8%；之后每轮 +25%/+12%，cycleCap 40 封顶于 9.5×/5.4×）。`CAMP={upgradeLimit:6,rerollCost:30}`：新无尽常规强化上限六件，休整期一次付费换候选 30 金。`boons` / `boonCaps` 是旧无尽（ruleset 1–2 或 `endlessCamp=false`）的余烬增益表（每项层数上限 4/4/4/3），新无尽不再抽取。 |
| rules / ruleOf(id, ruleset?) / derivedStats(run, id) | 规则表与数值派生入口。ruleset 3 起：`normal` 敌人生命 ×1.01、攻击 ×1.07、换房恢复 30；`hard` ×1.10 / ×1.07、恢复 25（按 `enemyHp/enemyAtk` 缩放后取整）。ruleset 1–2 继续用当时规则（含旧 1×/1× 与 1.04/1.04 档）。`derivedStats` 按 `Run.rule` 给出英雄（叠加强化/词条）或敌人的最终生命/攻击/防御/暴击，开局与存档校验共用。 |
| skillsFor(classId, ruleset?) | 返回职业四槽技能数组，顺序同 HUD 的 1–4 与自动施放顺序；ruleset 3 起用上调后的盾疗，ruleset 1–2 用 `legacySkills`。未知职业抛错。 |
| evolutions | 技能进化表：`skill` + 两个 `requires` 强化 + `power`/`decay`；可选 `targets:'chilled'` 表示非连锁范围伤害取近身范围与带霜敌人并集。当前骑士 `judgment`（连环雷→天罚雷暴，decay 1）与祭司 `frostnova`（霜爆→霜华新星，170%，targets chilled）。`combat.impact` 与卡片/面板按集合判定，与取得顺序无关。 |
| step(run) | 前进 DT，返回有顺序的 GameEvent[]，非战斗阶段返回空数组。先处理本帧事件再绘制。命中结算额外返回只读 hit-result 事件（source、target、move、outcome、damage、absorbed、hpLoss、crit，可带 tactic）；反伤单列 move='retaliate'。被接招锁定的危险招命中时 fx 为 `ward`（盾面弧光）而非 fire/shock，接首招成功追加 `rebound`（反向落锤/折返冰扇）。自动施放与实际命中目标共用 `frostburstTargets`（见 combat）。 |
| canUse / useSkill(run, index) / cooldown(run, index) | 检测或预定，返回布尔值。索引从 0 开始，可先移动到作用距离。`cooldown` 返回总冷却：旧规则全技能共享加速；新规则按技能效果类型分流（攻击技能吃刹那沙漏 20%，防护/治疗技能吃回流晶石 28%，疾驰铭文仍对全部技能 10%）。 |
| choose(run, index) | 只在 choice 有效。读 choices 中的 ID，叠加一次；买得起任何一件商品时进入 `shop` 阶段，否则直接换房。新无尽首轮前三房走原选卡/商店，首领后由 `step` 转入 `camp`，其后普通房清场直进；旧无尽在清完第 4 房后经选择/奖励回 0 且 `cycle++`。标准模式 won / lost 需建立新局；无尽模式不会进入 won。 |
| reward(run) / goldOf(run, actorId) / stableOrder(run, salt, ids) | 新规则（ruleset≥2）：`reward` 把候选强化按种子、轮、房与 `STREAM.choice` 标识排稳定顺序，再过滤已持有/封顶项（新无尽只从常规 `rewards` 取，旧无尽才含余烬增益）；若可用池中有重盾/琥珀/续航（plate/amber/bloodedge/blood）则保留最左位置，其余取稳定顺序，不消耗 `run.rng`；`goldOf` 按种子、轮、房、敌人 ID 与 `STREAM.gold` 返回该敌人掉金（首领固定 35），与击杀顺序和暴击流无关。旧规则（ruleset=1）保留逐张消耗 `run.rng` 的旧序列。已展示的 `choices`/`shop` 随存档原样保存，读档、暂停、倍速不重抽；渲染帧数不参与抽取。 |
| eventRoll(run) / eventBuy(run) / eventSkip(run) | 关间事件：`eventRoll` 按种子与房间返回是否触发（纯函数）；`event` 阶段中 `eventBuy` 扣金币回血、金币不足返回 false，`eventSkip` 直接离开，两者成功后都进入 choice。 |
| SHOP / shopBuy(run, index) / shopLeave(run) / setVisitShop(run, visit) | 关间商店：`SHOP` 是新规则药剂回复量与价格（药剂 35 回复/24 金、词条 36、强化按房位 90/110/130）；旧规则保留 18 / 24 / 30/40/50。新规则清场直接选卡；`visitShop=false` 选后直接走，true 进入商店；首店（room 0/cycle 0）只卖恢复与词条；幽泉触发时 heal 商品为 `spring:true`（15 金回复 40）替换药剂；第二店若 `reserve` 未取得则按首店价 90 出 `reserved:true` 强化，已取得则普通货架按当前房位价补位；强化/词条用独立 `STREAM` 排稳定顺序后过滤，与 `run.rng` 无关。每件限购一次，买不起/已售出/无净回血/已拥有返回 false；旧规则保留原货架与仅买得起才进店的流程。 |
| events | 事件定义表（`EventDef`：id、name、description、cost、heal）。 |
| Unit.boss / BossConfig | `model: 'boss'` 的怪物必填：`phaseAt` 转阶段阈值、`slam.every/duration/radius/power`（阶段 I/II 元组）、`slam.recovery`、`enrage` 文字与特效；可选 `cone`（`every/duration/range/arc/power` 阶段元组）为锥形预警招式；可选 `parry:{opening:'slam'|'cone'}` 开启新规则接招决斗与二阶段固定首招（锻王 `slam`、冰卫 `cone`）。战斗、预警与存档校验统一读取，不在逻辑中硬编码。 |
| inCone(origin, aim, target, range, arc) / frostburstTargets(run, caster, skill, evolved) | `inCone`：锥形范围纯函数，目标距顶点 ≤ `range` 且与锁定方向夹角 ≤ `arc/2`（含边界）。`frostburstTargets`：霜爆类范围伤害目标，近身范围（`reach(skill.range, enemy)+0.18`）与（进化后）`chill>0` 的敌人取并集去重，自动施放与结算共用。 |
| fx 事件扩展 | `fx` 载荷可选 `arc`（扇形总张角，缺省画圆形预警）与 `tint`（复用另一特效的配色，如 `'frost'`）。 |
| save(run) / restore(json) | JSON 字符串和 Run 互转。恢复失败抛异常。导入上限 256 KiB。 |
| validate(custom?) | 覆盖单类表试验配置，非法时抛异常。不会在运行中动态注册。 |
| statsOf(run, affixId?) / previewAffix(run, id) | 纯计算派生数值与词条替换前后差值，不改 run。正式背包只展示当前项与差值；替换必须经 `shopBuy` 原子扣款。`setAffix(run, id\|null)` 保留为底层试装与旧档恢复接口：按已损失生命同步上限、可逆且反复切换不回血，并夹紧剩余冷却，返回是否变化。 |
| ruleset / latestRules(run) / isCampEndless(run) / LATEST_RULESET | 1 为旧局，2 为接招与随机流升级，3 为 E14 数值与 E15 营地，4 为 E16 地脉、借招及六件曲线，5 增加标准模式执灯者，6 为留招增加支援冷却。`retryRun(run)` 按原种子重建首轮，轮换后的营地无尽使用 `planOf(seed)`。重试、读档沿用原版。 |
| 接招字段 Run.guard / Run.keyResult / setGuardPlan(run, plan) / guardedBoss(run, actor) | 新规则首领房的状态：`guard={plan:'first'\|'second', used, lock:'parry'\|'reserve'\|null, phase2Start, phase2Repeat:'slam'\|'cone'\|null}`；旧规则为 null。`phase2Repeat` 在开扇开场后记录一次待检查招式，若节奏会立刻再接开扇则改为普攻（旧规则 2 存档缺省 null）。`Actor.phase`（1/2）锁定当前首领动作阶段，`attackSlot` 让预警与命中共用锁定参数；旧档缺省按当前 `bossPhase`。`setGuardPlan` 仅在未使用且未锁定时切换预设，新无尽 `camp` 阶段可重选。`keyResult` 存一条结构化关键结果或致死来源（parry/reserve/fatal），`keyResultSentence(run)` 生成结算事实句。熔火锻王与冰晶守卫均配置 `boss.parry` 且新规则启用。 |
| evolutionFor(classId, owned, skillId) / evolutionsFor(classId, owned) / evolutionFromPick(classId, owned, pick) | 纯进化查询：同时要求技能在该职业技能栏、材料齐全；`evolutionFromPick` 用临时集合返回选卡后新激活的进化，不消耗随机数。模拟、背包、法阵与卡牌预览共用。 |
| shopPrice(run, kind) / ownedUpgradeCount(run, id) / upgradeAvailable(run, id) / upgradeOfferable(run, id) | 商店当前房位应有价格、已拥有次数与候选可用性。新规则按商品类型严格验价（幽泉 15、药剂 18、词条 24、强化房位价或第二店预留价 30）并拒绝满层余烬再入候选；旧规则保留宽松价格校验。 |
| entryHp / entryPreview(run, hp?, maxHp?) / previewOffer(run, index) / healAmountOf(offer) / offerPriceValid(run, offer) | 关间预览同源函数：`entryHp` 被 `enter()` 与预览共用（换房恢复后按生命上限截顶）；`previewOffer` 返回商品净回血、购后生命/上限、下房实际入场血与差额、购后金币及不可购原因（sold/gold/full/owned/current）；`healAmountOf` 区分幽泉 40 与药剂 35；`offerPriceValid` 校验新规则商品价格。 |
| 轮末休整：beginCamp(run) / campReroll(run) / campHeal(run) / campAffix(run, id) / campSwapPreview(run, index) / campTake(run, replaceIndex?) / campLeave(run) / advanceDirect(run) | 仅 `isCampEndless(run)` 可用。首领房清场后 `step` 调 `beginCamp`：清空选择/商店/事件/预留与关键结果，重置接招 `used/lock/phase2Start/phase2Repeat` 但保留预设，冷却清零，给出未持有常规强化候选。`campReroll` 一次 30 金（换后不可再换）；`campHeal` 一次 24 金 / 35 血（不净回血或金币不足拒绝）；`campAffix` 一次 36 金换词条；`campTake` 未满六件直接加入并清冷却，满六必须传入被替换下标，替换后 `syncHero` 截顶生命、清冷却；`campSwapPreview` 纯函数预览属性差值、失去/获得进化与实际生命，不写 Run；`campLeave` 只提交一次 `nextPlanOf` 的下一轮计划并回房 0 battle，`advanceDirect` 用于其后清场直进（沿用换房恢复）。 |

## 表现与工具

- `createActor(model, options)` 返回 root、height、pose、sockets、syncEvolution(ids)、parts() 和 dispose。[部件协议](../development/ACTORS.md) 含装配示例。`syncEvolution` 按激活的进化 ID 差异增删主手挂件（`judgment` 分叉剑脊、`frostnova` 悬浮冰环，组名 `evolution-*`），返回 `{added, removed, active}`；重复同步不叠加，失去配方释放旧几何与材质，未知 ID 忽略；挂件姿态随 `pose` 时钟旋转悬浮但不改模拟。
- `World.update(run, dt, events)` 推进效果，`World.draw(run)` 同步角色、相机、血条和渲染。`World.sync` 比较同一局的强化与进化差异：只在真的新增强化/进化后进入战斗房时播放一次成长演出，新局/读档/导入只重建外观；施法/攻击起手优先于成长姿态。capture 模式下 `preview.layout()` 返回本帧 480×540 坐标系的血条/保护框/危险边/飘字快照，`preview.look()` 返回英雄当前挂件 `{parts, attachments, pose, grow}` 供自动核对。`GameEvent` 的 fx 载荷为 fx、from、to、radius、duration，点仅含 x 和 z。text 载荷包含 actor、at、text 和 kind。震屏、击退、受击闪白（含色调 `glow`）与受击音统一由 `engine/feedback.ts` 的 `hitFeedback(hitResult, sourceIsBoss)` 从 hit-result 派生，不再按 shock、飘字文本或伤害阈值推测；举盾待命、接招格挡姿态、盾面弧光与反向落锤只改表现。
- `Effects.emit(cue, low)` 创建一次性表现，`advance(dt)` 到期释放。切房调用 clear。新特效依照 [美术规范](../development/ART_GUIDE.md) 添加。
- `makeRoom(layout, seed)` 生成 root、sky、animate、dispose。布局坐标和主题表位于 [landscapes.ts](../../src/content/landscapes.ts) 与 [themes.ts](../../src/engine/scene/themes.ts)。
- `button(action, content, title?, cls?)` 绑定 data-action，hud.ts 委派给 main 的 action。动态结构只接收项目内可信文本，外部文本使用 textContent。图标用 `icon(id)`。

可执行的独立内容试装见 [recipes.ts](../../examples/recipes.ts)。

## 独立档案（会话层）

- 键 `tiny-abyss.archive.v1`，结构 `{ version: 1, kills: string[], wins: number, outfits: string[], achievements: string[], best: number }`，与本局存档键 `tiny-abyss.v1` 分离。`best` 为无尽模式到达过的最高轮次（从 1 起），旧档案缺省 0。
- `loadArchive(store?)` / `saveArchive(archive, store?)`：读写前与已存档案按并集合并击杀/外观/成就，`wins` 与 `best` 取较大值；未知版本或损坏数据拒绝读取且不覆盖原存储。`store` 可注入用于测试。
- `defeatedMonsters(run)` 复用本局击杀状态（已清房间 + 当前房间倒下的怪物）得到怪物 ID；`recordKills(archive, ids)` 仅追加首次击杀并保留顺序。
- `persist(session)` 在非隔离、非冲突且非导入会话中同步档案；`session.imported` 标记来自导入存档的当前局，不写入档案。
- `settleRun(archive, run)`：仅当 `run.phase === 'won'` 且 `run.rewarded === false` 时结算一次——置 `rewarded = true`、`wins += 1`，并确保成就 `first-win` 与外观 `frostblue` 各入档一次；困难规则通关另发成就 `hard-win` 与外观 `embergold`；重复读取胜利界面/读档不会重复发奖。
- `ACHIEVEMENTS` 成就表（id、name、description、outfit）与 `settleEndless(archive, run)`：无尽模式随时记录到达过的最高轮次 `best`，进入第 5 / 10 / 20 轮分别发放 `endless-5`（外观 `voidviolet`）、`endless-10`（外观 `verdant`）、`endless-20`；幂等，标准模式不记录。
- `Run.outfit`（默认 `default`，对应 `content/landscapes.ts` 的 `outfits`）与 `Run.rewarded` 随 v1 存档保存；旧档缺省为 `default` / `false`，未知外观与非法标记会被存档校验拒绝。

## 规则版本与接招存档

- `Run.ruleset`（1/2/3/4/5/6）与 `Run.guard`、`Run.keyResult` 随 v1 存档保存；旧档缺省 ruleset=1、guard=null、keyResult=null。新规则校验接招状态：已用不可再锁定，锁定只能在首领预警且 progress < IMPACT 时；非首领房不得残留 used/lock/phase2Start/keyResult；旧规则携带接招字段或开局免费词条被拒绝。
- 随机流隔离（E10）：新规则下暴击仍沿用 `Run.rng`；掉金由 `goldOf` 按种子/轮/房/敌人 ID 独立取值；抽卡与商店按不同用途标识排稳定顺序再过滤，不消耗 `run.rng`。旧规则保持旧随机序列与未决动作。
- 接首招锁定 parry：扣防后伤害减半向上取整再过盾；英雄存活且首领仍活才反击一次非暴击普攻（不吸血、不连锁、不反伤、不消耗随机数）。留招锁定 reserve：二阶段首记有效危险招免伤并保留护盾。落空释放锁定并保留未用机会；命中后原后摇与技能队列不变。
- 结算句仅由结构化关键结果生成：例如「接首招挡下锻王重锤 · 减伤 25，反击 15」「留招挡下锻王重锤 · 保住 24 盾」「倒在第一锤 · 留招未用」。不保存文本日志。

## 会话设置与音效

- 会话设置 `sound`（默认 `false`）与 `low`、`speed` 一起保存在 `tiny-abyss.v1` 外层；旧存档缺省为静音。
- 音效由 `engine/sound.ts` 的 `Sound` 本地合成：只在用户点击开启后创建 `AudioContext`，按模拟事件播放，不参与结算；页面隐藏时挂起。

## 无尽模式字段

- `Run.endless: boolean`、`Run.cycle: number`、`Run.endlessCamp: boolean` 与 `Run.camp: CampState \| null` 随 v1 存档保存；旧档缺省 `false` / `0` / `false` / `null`。`endlessCamp` 仅 ruleset≥3 新开无尽为 true，旧无尽（或 ruleset 1–2 旧档）继续 false；标准模式要求 `cycle === 0`，无尽模式不会出现 `won`。
- 新无尽（E15）：`cycle=0` 的前三房清场走选卡（以及进店时），首领倒下后 `step` 进入 `camp`；其后普通房清场直进，首领后再进 `camp`。奖励与商店仅在 `cycle===0` 可用；`upgrades` 只能是 `rewards` 常规强化、每项唯一且最多 `CAMP.upgradeLimit=6`。`camp` 阶段必须 `endlessCamp && room===3`、候选合法、`taken===upgrades.includes(candidate)`、未售词条要求 `affix===null`，并清空 choices/shop/event/keyResult，接招必须回到未用未锁定；其他阶段 `camp` 必须为 null。`camp` 四项售出标志与候选保存于存档。旧无尽仍用余烬增长且校验不变。
- 敌人 `maxHp/atk` 由 `derivedStats` 按 `rule` 倍率 × 轮次成长（`ENDLESS_LIMITS` 封顶）后取整；击杀校验按 `cycle * 每轮怪物总数` 累计（现有计划每轮 14 只）。
