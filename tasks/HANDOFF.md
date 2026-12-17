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
