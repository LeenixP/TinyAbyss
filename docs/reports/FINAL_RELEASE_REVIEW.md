# Tiny Abyss v1.0 最终发布评审

> 阶段记录。当前进度以[任务页](../../tasks/CURRENT.md)为准。 文中的 `screenshots/` 是[归档路径](../development/STORAGE.md)，原图保留在历史提交中。

2026 年 12 月 19 日 · **工程候选版通过，等待真人验收。**

新局使用规则 6。启动、存取、完整战斗、长局和离线构建均已验证。本轮发现的存档恢复问题已关闭，未发现仍会阻塞工程交付的 P0。五人双局、真人音效试听及真实低端机验收仍缺证据。没有推送、打标签或发布 Release。

## 候选产物

| 项目 | 结果 |
|---|---|
| 文件 | `dist/index.html`，Chrome 双击，单文件，默认静音，WebGL 2 |
| 长度 | 744,618 字节，727.17 KiB，较 ab098d4 增加 1,290 字节 |
| SHA-256 | `5502bcb4e669f4f666a6232e43b949a44d4be64769311942f65b914090e42688` |
| 可复建性 | 独立从 1a5a764 导出源码、锁文件与许可，在空目录执行 npm ci、类型与内容检查、63 项测试、示例和构建，哈希一致 |
| 本地记录 | ab098d4 为审查基线。338147d 恢复与预览，72b8192 战术和统计，1a5a764 表现、小窗和长局验证。本文所在提交为评审检查点 |
| 边界 | 构建文件与私人进度不入库。接手时已有 22 张截图二进制差异，已逐文件核验未变。新增 19 张证据单列在 [screenshots/final](https://github.com/LeenixP/TinyAbyss/tree/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final) |

## 对玩家影响最大的修复

**P0 · 坏档恢复。** 原先截断 JSON 和带修订号的未知版本都会令确认重开或导入再次陷入冲突。校验失败时保留原文，明确确认后逐字比对，若其他窗口已经改写则拒绝覆盖。冲突遮罩下停止推进和快捷操作，保留导出副本及重载。验证覆盖未确认不写、确认前内容改变、导入刷新、禁用存储和双窗口。并发保护仍依赖本机修订检查，不能据此主张跨窗口事务原子性。

**P1 · 战术失衡。** 在同一首领入场状态，规则 5 标准首项骑士和祭司选留招分别通关 293 和 292 局，300 局中各自没有任何仅接首招可赢的样本。新局留招成功后保留免伤和护盾，盾疗剩余冷却各补到 6 秒，以自身上限为限，不缩短原有冷却。已起手技能照常生效，未出手的盾疗排队取消。落空不收取代价。旧档 1–5 不套用该成本。选卡、营地、帮助和暂停时有说明。

**P1 · 进度和数据一致性。** 营地无尽拒绝首领后伪造的商店或选卡阶段。无尽轮换后重试回到原种子首轮。商店替换铭文会扣掉被换下的生命上限，已售物品不重复预加。失败购买不播放金币声。更新基础护盾上限、进化伤害、实际冷却、难度恢复和冰卫先锤后扇说明。此前切换同职业新旧档可能保留旧悬停文字，也已处理。

**P1 · 战斗可读性与小窗口。** 雷击保留立体折线，给敌人轮廓让出空间。附霜改用半透明蓝晶，火花、冰棱按同一动画时间轴批量绘制。保留真实命中与掉落顺序，视觉和音效不参与伤害。背包聚合基础武器与铭文，标题和关闭按钮固定，六件时滚动 209 布局像素、横向溢出 0。地脉提示不再覆盖面板。营地操作后尽量保持滚动位置。

## 实拍与观感

同一骑士、种子 32、第三房第 25 帧。伤害数字与敌人相同，优化集中在金色雷路与附霜效果。

| 基线 | 候选 |
|---|---|
| [原群雷](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/before-arc-25.png) | [候选群雷](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/after-arc-25.png) |
| [原背包](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/before-affix-320.png) | [候选背包](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/14-affix-320.png) |

- 复看[起击](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/after-arc.png)、[扩散](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/after-arc-32.png)、[320 群雷](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e09-320-thunder-merged.png)、[早接](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e07-320-parry.png)、[留招与冷却](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e07-320-reserve.png)、[冰扇预警](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e08-480-frost-warning.png)及[折返](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e08-320-frost-rebound.png)。320 下近战重叠仍会短暂遮挡手部，首领暗色肩甲与头盔在受击高亮时会损失细节。
- [骑士](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/knight-evolved.png)与[祭司](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/priest-evolved.png)靠剑、圆盾、星杖与悬环区分。暖火把与冷边光使地台和远景有层次。本轮保留角色比例、骨架和地牢构图，优先处理同帧高亮掩盖角色的问题。参照了美术指南指定的地牢、近战、工坊与历史战斗图。未找到单独的原始用户概念图，未做原图一致性验收。
- [六件顶部](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/pack-six-top.png)、[底部](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/pack-six-bottom.png)、[营地](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/e15-320-camp-bottom.png)、[第八轮高画质](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/480-round8.png)与[低占用](https://github.com/LeenixP/TinyAbyss/blob/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots/final/320-round8-low.png)已复看。第八轮样本与进化群雷分别取证，未证明同一局第八轮进化群雷的盲辨效果。

## 平衡结论

同种子 1–300，四策略各自从开局计。首项指自动技能、默认接首招、最左选卡，买得起先买强化，生命不高于 60% 时买回复，空词条再买铭文。不购物只跳过购买。留出 301–600 单列。详见[规则与配对](BALANCE.md)及[原始配对](final-pairs.txt)。

| 职业 | 标准首项 | 标准不购 | 标准偏攻 / 偏生存 | 困难首项 / 不购 | 标准首项留出 |
|---|---:|---:|---:|---:|---:|
| 骑士 | 67.7% | 28.7% | 54.7% / 79.0% | 53.7% / 11.3% | 73.7% |
| 祭司 | 70.3% | 26.0% | 66.7% / 79.3% | 51.7% / 5.7% | 74.3% |

- 默认首项胜率与基线一致，标准胜局中位 65.4 / 69.5 模拟秒，标准敌血或敌攻 ±2% 的最大变动为 10.0 个百分点，留出 9.7。困难二房死亡占开局最高 9.0%。标准不购仍可过关，困难对消费与续航依赖明显。防御和吸收反伤组合仍强，攻击构筑胜时更短。执灯者配对各 94 局，追灯与照旧都有进房血量优势场景。
- 困难祭司仅早接 / 仅留招获胜由 0 / 109 变为 37 / 42，留出 48 / 39。标准骑士仍偏留招，独胜 9 / 50。原 E07 精确剩血与胜负断言在规则 5 保留，规则 6 另测相同种子 49 与 4 的双向胜负、冷却与续档。
- **风险仍存在。** 困难祭司首项敌攻 +2% 后从 155 胜降为 111 胜，留出 175 → 118。小怪攻击未变，锻王和冰卫各跨一个整数台阶，各造成 22 个胜转败。旧冷却统计混入 77 帧死亡演出，修正后盾 / 疗剩余中位为 53 / 74 帧。额外留招策略在标准留出也有较高敏感性，不应将首项的验收线外推。没有改敌攻、样本、职业属性或价格来平滑曲线。
- 困难无店定向祭司的 14 局均是每轮借招、首轮幸存后仍可在营地消费的样本。第 5–7 轮无淘汰，最低血量 26 → 15 → 2，第 8 轮淘汰 4 局，留出第 6 轮也有淘汰。未发现无限循环证据，保留曲线。

## 实际验证

[完整测试日志](final-regression.txt) · [性能及声音记录](final-perf.txt) · [测量方法](PERF.md)

| 检查 | 实际结果 |
|---|---|
| npm run check、validate、test、examples、build | 通过。单测 63/63。11 房、8 技能、11 强化、4 余烬、5 词条、4 模型、12 动作、16 特效声明 |
| npm run test:offline、test:visual | Chrome 159.0.8154.108 断网 file 运行通过。两职业、难度、手动与自动、1×/3×、商店与事件、图鉴、存档、前摇续战、双窗及两种首领。320×360 与 480×540 验证，近战 142/204/434 帧基准未修改 |
| npm run balance -- 300 | 两次标准日志一致，摘要 7575ae2ee43f9153。标准留出 36f05d3cc71bf16e，困难 7cd9942ab6a5f3c1。无尽标准、困难、定向组与执灯者报告复核一致，新增 risk 行单独比较 |
| npm run perf、同机配对 | i7-11700、UHD 750、32 GiB。CPU 8× 节流 p95 三次中位高画质 50.1 → 39.4 ms，低占用 30.5 → 29.6 ms。低占用 p99 58.2 → 65.6 ms，尾部波动待观察 |
| 峰值与长局 | 进化群雷第 18 帧 715 → 184 次绘制，55,108 → 43,548 三角面。种子 185 逐帧推进到第 20 轮营地，79 次房变，几何 63–67、纹理 4、程序 13。第 10 / 20 轮 GC 后 JS 堆 12.70 / 12.88 MiB |
| 真实时钟专项 | 320 低占用 3× 连打三轮，176.2 模拟秒、62.8 真实秒、自动点击 16 次、9 次停顿，重载一致。模拟 hidden 事件期间存档时间不变。无头环境最小化未触发真实可见性事件，需实机验证 |
| 声音 | 默认静音、开关持久化、战斗事件和同音色去重通过。48 kHz 单声道离线合成，受击、重锤、叠加群雷峰值分别为 0.0747、0.1863、0.1443。只说明抽样电平有余量，不代表真人听感 |

## 放行前与后续

1. 五位初玩者静音各玩两局，逐人记录选择、停顿、实际耗时、点击、无提示复述与是否主动原种重试。目标至少四人能说清一次应对及下一局调整，三人主动重试。特别检查留招后的双冷却是否被误读。
2. 耳机与办公音箱试听凝胶、重锤、反击、群雷和环境音，检查 3× 重复感、层次和疲劳。用真实低端办公机验证两档画质、最小化、恢复、连续战斗、驱动显存和卡顿。
3. v1.1 优先研究分首领伤害离散阈值与冷却交互，回放低占用慢帧，观察满配后营地选择重复度与骑士留招偏好。保留兼容回放样本，之后再决定是否需要新规则。
