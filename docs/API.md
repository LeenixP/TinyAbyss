# 公共接口速查

以 [game/index.ts](../src/game/index.ts)、[game/types.ts](../src/game/types.ts) 和 [visual.ts](../src/contracts/visual.ts) 为准。所有动作时间以秒计。调用者持有可变 Run，渲染只读。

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
| createRun(seed, classId?, outfit?, rule?, endless?, plan?) / start(run) | 种子转为 uint32，默认 knight（可选 priest）、default 外观、normal 规则、标准模式（endless=false）、按种子选房间计划。未知职业/外观/规则或非法计划抛错。ready 进入 battle。 |
| SLOTS / plans / planOf(seed) / CLASSIC_PLAN / validPlan(plan) / roomOf(run) | `SLOTS` 是一局的房位数（4）；`rooms` 是模板目录（11 个，每个带 `tier` 1–4）。`plans` 为 12 种合法计划（前三房主题互不重复，首领二选一），`planOf` 按种子确定性地选择，`CLASSIC_PLAN` 是旧存档的 `[0,1,2,3]`，`roomOf(run)` 取当前房间模板。`Run.plan` 随 v1 存档保存，旧档缺省为经典顺序。 |
| ENDLESS_LIMITS / boons / boonCaps | 无尽轮次成长（softCap 10：前 10 轮每轮敌人生命 +10%/攻击 +8%；之后每轮 +25%/+12%，cycleCap 40 封顶于 9.5×/5.4×）与余烬增益表（每项层数上限 4/4/4/3）。 |
| rules / ruleOf(id) / derivedStats(run, id) | 规则表与数值派生入口。`normal`：敌人 1×/1×、换房恢复 30；`hard`：敌人生命 ×1.04（四舍五入）、攻击 ×1.04（四舍五入）、换房恢复 25。`derivedStats` 按 `Run.rule` 给出英雄（叠加强化/词条）或敌人的最终生命/攻击/防御/暴击，开局与存档校验共用。 |
| skillsFor(classId) | 返回职业四槽技能数组，顺序同 HUD 的 1–4 与自动施放顺序。未知职业抛错。 |
| evolutions | 技能进化表：`skill` + 两个 `requires` 强化 + `power`/`decay`。`combat.impact` 按集合判定，与取得顺序无关。 |
| step(run) | 前进 DT，返回有顺序的 GameEvent[]，非战斗阶段返回空数组。先处理本帧事件再绘制。 |
| canUse / useSkill(run, index) | 检测或预定，返回布尔值。索引从 0 开始，可先移动到作用距离。cooldown(run, index) 返回总冷却。 |
| choose(run, index) | 只在 choice 有效。读 choices 中的 ID，叠加一次；买得起任何一件商品时进入 `shop` 阶段，否则直接换房；无尽模式清完第 4 房后房号回到 0 且 `cycle++`。标准模式 won / lost 需建立新局；无尽模式不会进入 won。 |
| reward(run) | 标准模式从 `rewards` 抽三张未获得强化；无尽模式不足三张时以未达层上限的余烬增益补足（choices 1–3），若强化池耗尽且增益全封顶则直接进入下一房/下一轮（phase=battle、choices 为空，不产生空选项）。 |
| eventRoll(run) / eventBuy(run) / eventSkip(run) | 关间事件：`eventRoll` 按种子与房间返回是否触发（纯函数）；`event` 阶段中 `eventBuy` 扣金币回血、金币不足返回 false，`eventSkip` 直接离开，两者成功后都进入 choice。 |
| SHOP / shopBuy(run, index) / shopLeave(run) | 关间商店：`SHOP` 是药剂回复量与价格（药剂 18、词条 24、强化按房位 30/40/50）。进入 `shop` 阶段时 `Run.shop` 固定为药剂、一件未拥有的强化、一条未装备的词条（由种子、房号与轮次确定，不消耗随机序列），每件限购一次；`shopBuy` 在金币不足、已售出或当前无用时返回 false，`shopLeave` 进入下一房。买不起任何一件时不进入商店。 |
| events | 事件定义表（`EventDef`：id、name、description、cost、heal）。 |
| Unit.boss / BossConfig | `model: 'boss'` 的怪物必填：`phaseAt` 转阶段阈值、`slam.every/duration/radius/power`（阶段 I/II 元组）、`slam.recovery`、`enrage` 文字与特效；可选 `cone`（`every/duration/range/arc/power` 阶段元组）为锥形预警招式。战斗、预警与存档校验统一读取，不在逻辑中硬编码。 |
| inCone(origin, aim, target, range, arc) | 锥形范围纯函数：目标距顶点 ≤ `range` 且与锁定方向夹角 ≤ `arc/2`（含边界）。 |
| fx 事件扩展 | `fx` 载荷可选 `arc`（扇形总张角，缺省画圆形预警）与 `tint`（复用另一特效的配色，如 `'frost'`）。 |
| save(run) / restore(json) | JSON 字符串和 Run 互转。恢复失败抛异常。导入上限 256 KiB。 |
| validate(custom?) | 覆盖单类表试验配置，非法时抛异常。不会在运行中动态注册。 |
| statsOf(run, affixId?) / previewAffix(run, id) | 纯计算派生数值与词条替换前后差值，不改 run。`setAffix(run, id\|null)` 换单槽词条并同步英雄数值，返回是否变化。 |

## 表现与工具

- `createActor(model, options)` 返回 root、height、pose、sockets 和 dispose。[部件协议](ACTORS.md) 含装配示例。
- `World.update(run, dt, events)` 推进效果，`World.draw(run)` 同步角色、相机、血条和渲染。`GameEvent` 的 fx 载荷为 fx、from、to、radius、duration，点仅含 x 和 z。text 载荷包含 actor、at、text 和 kind。
- `Effects.emit(cue, low)` 创建一次性表现，`advance(dt)` 到期释放。切房调用 clear。新特效依照 [美术规范](ART_GUIDE.md) 添加。
- `makeRoom(layout, seed)` 生成 root、sky、animate、dispose。布局坐标和主题表位于 [landscapes.ts](../src/content/landscapes.ts) 与 [themes.ts](../src/engine/scene/themes.ts)。
- `button(action, content, title?, cls?)` 绑定 data-action，hud.ts 委派给 main 的 action。动态结构只接收项目内可信文本，外部文本使用 textContent。图标用 `icon(id)`。

可执行的独立内容试装见 [recipes.ts](../examples/recipes.ts)。

## 独立档案（会话层）

- 键 `tiny-abyss.archive.v1`，结构 `{ version: 1, kills: string[], wins: number, outfits: string[], achievements: string[], best: number }`，与本局存档键 `tiny-abyss.v1` 分离。`best` 为无尽模式到达过的最高轮次（从 1 起），旧档案缺省 0。
- `loadArchive(store?)` / `saveArchive(archive, store?)`：读写前与已存档案按并集合并击杀/外观/成就，`wins` 与 `best` 取较大值；未知版本或损坏数据拒绝读取且不覆盖原存储。`store` 可注入用于测试。
- `defeatedMonsters(run)` 复用本局击杀状态（已清房间 + 当前房间倒下的怪物）得到怪物 ID；`recordKills(archive, ids)` 仅追加首次击杀并保留顺序。
- `persist(session)` 在非隔离、非冲突且非导入会话中同步档案；`session.imported` 标记来自导入存档的当前局，不写入档案。
- `settleRun(archive, run)`：仅当 `run.phase === 'won'` 且 `run.rewarded === false` 时结算一次——置 `rewarded = true`、`wins += 1`，并确保成就 `first-win` 与外观 `frostblue` 各入档一次；困难规则通关另发成就 `hard-win` 与外观 `embergold`；重复读取胜利界面/读档不会重复发奖。
- `ACHIEVEMENTS` 成就表（id、name、description、outfit）与 `settleEndless(archive, run)`：无尽模式随时记录到达过的最高轮次 `best`，进入第 5 / 10 / 20 轮分别发放 `endless-5`（外观 `voidviolet`）、`endless-10`（外观 `verdant`）、`endless-20`；幂等，标准模式不记录。
- `Run.outfit`（默认 `default`，对应 `content/landscapes.ts` 的 `outfits`）与 `Run.rewarded` 随 v1 存档保存；旧档缺省为 `default` / `false`，未知外观与非法标记会被存档校验拒绝。

## 会话设置与音效

- 会话设置 `sound`（默认 `false`）与 `low`、`speed` 一起保存在 `tiny-abyss.v1` 外层；旧存档缺省为静音。
- 音效由 `engine/sound.ts` 的 `Sound` 本地合成：只在用户点击开启后创建 `AudioContext`，按模拟事件播放，不参与结算；页面隐藏时挂起。

## 无尽模式字段

- `Run.endless: boolean` 与 `Run.cycle: number` 随 v1 存档保存，旧档缺省 `false` / `0`；标准模式要求 `cycle === 0`，无尽模式不会出现 `won`。
- 无尽模式的 `choices` 允许 1–3 张（choice 阶段不得为空）；`upgrades` 中常规强化每项至多 1 次、余烬增益不超过 `boonCaps`，且已领取总数不超过 `4 * cycle + room`。
- 敌人 `maxHp/atk` 由 `derivedStats` 按 `rule` 倍率 × 轮次成长（`ENDLESS_LIMITS` 封顶）后取整；击杀校验按 `cycle * 每轮怪物总数` 累计。
