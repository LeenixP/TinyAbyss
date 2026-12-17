# 第二十五阶段交接（深度审查与演进设计）

- 2026-12-17，`main` 游戏基线 `86986ff`。[演进方案](../EVOLUTION_PLAN.md)记录试玩、判断和取舍，[任务单](../EVOLUTION_BACKLOG.md)列出 E01–E19。本检查点只含文档，不代表机制或数值已经实现、授权或验收。
- 断网 Chrome 159 打开已有单文件。普通入口实时走首房和关间流程。隔离逐帧走标准种子 2 骑士胜冰卫、3 祭司二房败、4 骑士胜锻王，另走种子 3 骑士无尽 8 轮。路径与采样限制见方案。未重建、跑常规套件、做调参实验或试听。
- 本机实拍暂存于忽略目录 `.tmp/evolution-86986ff/`。复核小窗口背包看 `k4equipped.png`，第三房看 `k2melee.png`，冰扇看 `k2warn4.png` 和 `k2hit4.png`，无尽看 `e20choice.png` 和 `e28shop.png`。不替换仓库视觉基准，换机可按方案复拍。
- 下一次获准开发时，先核对旧局兼容和采样口径。免费换装的回血、冷却读档及导入后重启的档案风险为静态推演，先补复现。先验收一场低频操作的锻王决斗，再决定扩展范围。

# 第二十四阶段交接（S6 收口）

- 工作区 TinyAbyss。上一检查点 23b427c（S4）。
- 本阶段完成 S6：
  - 复测性能（高画质 p50 36.7 ms、p95 69.4 ms；低占用 29.4 / 54.8），修正 `tools/perf.mjs` 的商店、事件、战败处理与泄漏判定（改为后段最大值不超过前段）。
  - 重跑浸泡测试：无尽 150 间房零报错，堆内存约 12 MB 持平；实时 90 秒零停滞。
  - 复核无尽自然推进：100 种子全部在第 27 轮内结束，约四成打到第 20 轮以上。
  - 归档最终截图（`screenshots/review/14-shop.png`、`15-start-final.png`），定稿 `QUALITY_REVIEW.md`。
- 终检后补的修复（7ac7327 之后）：战斗音效拿不到事件（渲染先清空了数组）、商店阶段买冷却遗物后读档会被拒（进商店时清空冷却）、困难档中间版本（+5%/+5%、+4%/+4%）的旧档未覆盖；性能脚本改为按实际换房计数并在第二房采样。
- 验证：check、validate、28 项测试、examples、test:offline、test:visual（17 组）、perf 全部通过。
- 本地共 14 个检查点，未推送远程；远程 main 仍为 5585673。

# 第二十三阶段交接（S4 合成音效，默认静音）

- 工作区 TinyAbyss。上一检查点 1e7ed80（S2）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 本阶段完成 S4：
  - `engine/sound.ts`：只用 WebAudio 振荡器与噪声合成的 17 种音效与地牢环境音；默认静音，启用后才创建 `AudioContext`，出错时静默降级。
  - `session.ts`：会话新增 `sound` 设置（默认 false），随本机保存；`main.ts` 把模拟事件翻译成音效，页面隐藏时挂起。
  - `ui/hud.ts`、`ui/screens.ts`、`ui/components.ts`、`ui/theme.css`：顶栏喇叭按钮与设置里的开关；顶栏间距收紧，避免第三个工具按钮把内容挤出 480 像素。
  - 测试：新增声音开关的浏览器测试（默认静音、持久化、设置开关）；单元测试的会话对象补 `sound` 字段。
- 验证：check、28 项测试、test:offline、test:visual（17 组）全过；实拍确认顶栏与开局界面。
- 下一步：S6 收口——复测性能与浸泡、复核无尽推进、重拍留档截图、定稿 `QUALITY_REVIEW.md`。

# 第二十二阶段交接（S2 关间商店）

- 工作区 TinyAbyss。上一检查点 b454c92（S3）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 本阶段完成 S2：
  - `game/types.ts`、`game/run.ts`：新增 `shop` 阶段、`Run.shop` 固定货架、`SHOP` 定价、`shopBuy` / `shopLeave`；选完强化（或无尽池耗尽）后买得起任何一件就进商店，否则直接换房。货架由种子、房号与轮次确定，不消耗随机序列，每件限购一次。
  - `game/save.ts`：校验商店阶段、货架合法性与售出状态；标准模式强化数量上限改为每清一间房至多两件；新增旧版怪物基础数值表，用于迁移旧档里的敌人属性。
  - `ui/screens.ts`、`ui/theme.css`、`ui/hud.ts`、`main.ts`：行脚商面板（药剂、强化、词条各一张卡）、方向键与回车购买、Esc 离开。
  - 数值：强化 30/40/50、词条 24、药剂 18（回复 35）；怪物基础生命 ×1.25、攻击 ×1.12、首领 ×1.25；困难档 +4%/+4%。
  - 测试：新增 `SHOP-01` 与商店界面浏览器测试；自动游玩统一按商店策略购物；近战遮挡基准与 v1 样本摘要按新数值重算。
- 结果：标准模式首项 195/300、偏攻击 149/300、偏生存 197/300；困难模式 43/300、20/300、41/300。不购物时前 40 个种子全部失败。
- 验证：check、validate、28 项测试、test:offline、test:visual（16 组）全过；实拍确认商店面板。
- 下一步：S4 合成音效（默认静音、顶栏开关），随后 S6 定稿交接。

# 第二十一阶段交接（S3 房间与首领按局变化）

- 工作区 TinyAbyss。上一检查点 f96f28a（旧档迁移）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 本阶段完成 S3：
  - `content/dungeon.ts`：`Room` 新增 `tier`；`rooms` 由 4 个模板扩为 11 个（前 4 个保持经典顺序），新增 `SLOTS` 与 12 种 `plans`；棘刺凝胶、冰晶守卫进入正常流程。
  - `game/types.ts`、`game/run.ts`：新增 `Run.plan`、`planOf`、`validPlan`、`roomOf`、`CLASSIC_PLAN`；`createRun` 可选传入计划；模拟、存档校验、会话、渲染、界面全部按计划取房间。
  - `content/landscapes.ts`、`engine/scene/themes.ts`：新增七个变体布局与冰晶王座主题；`engine/stage.ts` 为冰晶王座换冷色轮廓光。
  - 冰晶守卫数值上调到与锻王相近；`main.ts` 的首领试装入口给英雄生命 ×4、攻击 ×2。
  - 测试：`PLAN-01` 覆盖计划选择、12 种组合、旧档缺省与非法计划；近战遮挡基准按种子 2 的新首房重算；失败示例种子改为 3，祭司自动通关改为种子 2，无尽界面测试改为种子 5。
- 结果：标准模式首项 217/300、偏攻击 179/300、偏生存 247/300；困难模式 30/300、10/300、17/300。
- 验证：check、validate、27 项测试、test:offline、test:visual 全过；实拍确认紫晶前厅、荆棘庭院、誓约回廊与冰晶王座。
- 下一步：S2 关间商店（固定货架、存档校验、敌人重调），随后 S4 音效（默认静音）。

# 第二十阶段交接（S2a 强化再平衡、职业平衡与困难档重调）

- 工作区 TinyAbyss。上一检查点 1a53a39（无尽存档迁移与浸泡复测）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 背景：300 种子「优先拿某强化」的通关率从 41% 到 75%，吸血类与寒霜刻印最优，雷鸣回响与琥珀吊坠是陷阱；首领战是生存检查，缺续航的构筑差一口气。
- 本阶段调整（数值明细与采样见 [BALANCE](../docs/BALANCE.md)）：
  - `content/dungeon.ts`：啜血长刃吸血 10%→4%，汲血石 14%→7%，余烬汲能 5%→3%，汲能铭文 5%→4%；寒霜刻印减速 35%→25%、剑伤 +60%→+30%；雷鸣回响改为无新目标时追加两次等伤雷击；焚心戒改为生命低于一半时伤害翻倍；琥珀吊坠新增护盾获取 +50% 并反弹 1.5 倍；刹那沙漏 / 回流晶石冷却 -20% / -28%；星辉祭司生命 128、星辉 130%。
  - `game/combat.ts`、`game/step.ts`、`game/run.ts`：新增 `ward` 词条（护盾获取比例），处决阈值 40%→50%，寒霜倍率与减速倍率按上表调整。
  - `game/run.ts`：困难规则由敌人 +15%/+10%、换房恢复 20 改为 +5%/+5%、恢复 25。原倍率在再平衡后 0–1/300 通关。
  - 写入存档的攻击、防御、生命上限、暴击率没有改动，旧存档恢复不受影响；`tests/fixtures/v1.json` 只更新了「前摇」样本的预期摘要，样本内容未动。
  - 失败示例种子由 6 改为 1（种子 6 在新数值下已能通关），同步 `tests/simulation.test.ts`、`tools/browser.mjs` 与 `docs/TESTING.md`。
- 结果：标准模式首项 219/300、偏攻击 215/300、偏生存 259/300；困难模式 50/300、25/300、36/300。极差由约 34 降到骑士约 14、祭司约 21 个百分点。
- 验证：check、validate、25 项测试、test:offline、test:visual 全过。
- 待确认：声音默认状态、局内结构（商店与随机房间/首领）。

# 第十九阶段交接（S5 无尽挑战曲线、成就与外观解锁）

- 工作区 TinyAbyss。上一检查点 564ed48（S1）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 本阶段完成 S5：
  - `game/run.ts` 的 `ENDLESS_LIMITS` 改为两段成长：前 10 轮不变（2.0×/1.8×），之后每轮 +25%/+12%，第 40 轮封顶 9.5×/5.4×。依据：满配英雄在敌人 5× 生命、3.6× 攻击下四房存活率仍为 100%，约 6×/4.2× 才开始被击败，原封顶值（2.0×/1.8×）远低于此。改后 100 种子自然推进全部在第 33 轮内结束。旧版第 10 轮之后的存档在 `game/save.ts` 中按比例迁移（ENDLESS-03）。
  - `session.ts`：档案新增 `best`（无尽最远轮次，旧档缺省 0）与 `ACHIEVEMENTS` 成就表；`settleRun` 增加困难通关成就，`settleEndless` 按轮次发放成就与外观；`persist` 一并结算。
  - `content/landscapes.ts` 新增外观 `embergold`、`voidviolet`、`verdant`；`ui/screens.ts` 档案页列出成就、外观解锁状态与最远轮次，样式压缩到 480×540 内完整显示；提示条下移，避免压住外观选择条。
  - 测试：`tests/archive.test.ts` 新增 META-03 与 `best` 正反例（共 24 项）；`tools/browser.mjs` 档案页断言更新。
- 验证：check、validate、25 项测试、test:offline 全过；实拍确认五款外观选择条无越界、新配色在战斗中正确。
- 待确认：声音默认状态、局内结构（商店与随机房间/首领）。确认后进入 S2–S4。

# 第十八阶段交接（S1 界面与战斗反馈打磨）

- 工作区 TinyAbyss。上一检查点 5585673（MODE-02）。独立审查见 [QUALITY_AUDIT](QUALITY_AUDIT.md)。
- 本阶段完成 S1（不改动模拟结果）：
  - `ui/hud.ts`、`ui/theme.css`、`ui/screens.ts`：职业选择改为分段开关加一行说明，外观选择移到左上；技能栏冷却数字与键位角标缩小；背包词条区单行紧凑。
  - `engine/world.ts`：满血单位隐藏漂浮血条；英雄被遮挡时透出剪影（模板缓冲）；首领重击击退英雄并震动场景，暴击推开小怪，受击闪白；进入下一层播放 `grow` 成长演出；脚下法阵随强化变色变大，进化后加内环。血条锚定模拟坐标，震动施加在场景根节点，因此近战遮挡基准保持一致。
  - `engine/stage.ts` 开启模板缓冲；`contracts/visual.ts` 与 `engine/effects.ts` 新增 `grow` 特效（14 项），雷击加粗并带落点电环。
  - `docs/API.md` 修正无尽 `won` 笔误；`docs/ART_GUIDE.md` 补充表现层击退、成长与血条规则。
- 验证：check、validate、23 项测试、test:offline、test:visual 全过；种子 2 仍 58.4 秒通关、46 生命。基准图已随核验过的视觉变化更新。
- 待确认：声音默认状态、局内结构（商店与随机房间/首领）。确认后进入 S2–S5。

# 第十七阶段交接（MODE-02 无尽模式完成，BACKLOG 全部收口）

- 工作区 TinyAbyss。上一检查点 0e60825（MODE-01）。
- 本阶段完成 MODE-02：
  - `content/dungeon.ts` 新增 `boons`（余烬锋芒/壁垒/心火/汲能）与 `boonCaps`（4/4/4/3 层）；`game/types.ts` 的 `Run` 新增 `endless: boolean` 与 `cycle: number`（旧档缺省 false/0）。
  - `game/run.ts`：`createRun(..., endless=false)`；`upgrades` 合并 rewards+boons 供展示与 mod 求和；`reward` 标准分支保持原随机序列与三选一，无尽分支以未达上限的余烬增益补足 1–3 张候选，池耗尽且增益封顶时直接进入下一房/下一轮（不产生空 choice）；`choose` 无尽第 4 房后房号回 0 且 `cycle++`；`eventRoll` 在 cycle>0 时混入轮次哈希；`derivedStats` 敌人按 `ENDLESS_LIMITS` 逐轮成长并在第 10 轮封顶（生命最高 2.0×、攻击最高 1.8×），与规则倍率相乘取整。
  - `game/step.ts` 无尽模式不进入 won；`game/save.ts` 校验 endless/cycle、无尽奖励（1–3 张选卡、标准唯一、余烬上限、领取数 ≤ 4*cycle+room、choice 不得为空）、击杀按轮次累计、无尽不可 won、允许无尽末房事件/选卡。
  - `main.ts` 新增仅 ready 的 `endless` 切换（保留种子/职业/外观/规则/auto/词条），职业/外观/规则/fresh/same 均继承 endless；`ui/hud.ts` 顶栏无尽显示紧凑「轮N x/4」并禁止折行；`ui/screens.ts` 设置面板增加冒险模式切换、帮助/页脚/背包/失败文案与选卡下一层（末房显示下一轮）适配，恢复 30 生命文本按规则显示；`ui/theme.css` 顶栏不折行。
  - 测试新增 MODE-02（种子 3 连续 10 轮、26 次选卡=11 标准+15 余烬、出现补位选卡与池耗尽自动续战、轮次成长封顶、存档往返与空选项/超上限/标准混入负例、旧档缺省）；`tools/browser.mjs` 新增 `endlessUI`（种子 3：设置切换、清四房→第 2 轮、HUD 文本与 3 张新截图），文档 API/CONTENT_GUIDE/TESTING/README 同步。
- 本轮验证：check、validate、23 项测试、examples、balance 120、test:offline、test:visual 全过。
- 当前状态：BACKLOG 全部任务完成，游戏具备标准 4 房通关、困难规则、无尽四房循环、两名职业、词条/进化/泉水事件、图鉴档案、首胜成就与外观解锁、双首领（熔火锻王 + 冰晶守卫试装）、素材工坊与完整离线/视觉验收。
