# 分层与数据流

本文保留地牢版与共享模块的工程契约。松灯谷的默认入口是 `src/living/main.ts`，详见[世界设计](../design/LIVING_WORLD.md)与[构建测试](../development/TESTING.md)。

```text
contracts/visual ← content/dungeon + game/types
                       ↓
game/run → step → combat → Run 变更、瞬时 GameEvent[]
                       ↓
main 固定步时钟 → World / HUD → Three.js / DOM
        ↕
session → game/save → localStorage 或 JSON
```

- **内容与模拟**　数据表只依赖类型。game/index.ts 是无浏览器的入口。run.ts 按 ID 建立查询表，负责建局、切房、抽取与输入。step.ts 驱动 AI 和动作，combat.ts 只在跨过 IMPACT 时结算。数组下标即房内实体 ID，英雄恒为 0，死亡保留原位置。更换房间替换整个 actors 数组。
- **时钟**　main.ts 累积 requestAnimationFrame 的时间差，单次最多计入 0.2 秒，按倍速消费 1/60 秒的模拟帧。暂停、面板、页面隐藏时不追赶。普通和低占用模式分别以 48、24 帧为绘制目标，后者降低像素比、关闭动态阴影并减少火花。
- **视图**　World 按 actors 引用重建房间，消费每个模拟步的事件，每次绘制只采样当前姿态。Stage 管理相机与灯光。房间由 content/landscapes.ts 按房间 ID 绑定。HUD 独立更新数字与冷却，面板按状态重建。特效与伤害字各有寿命。换房释放网格、材质、背景纹理和残留特效。两张光晕与接触阴影纹理由进程共享。
- **随机性**　战斗与奖励共用 Run.rng，记录输入帧才可重放。场景用独立 randomStream，不消耗游戏序列。装饰性动画时间与瞬时特效不存入 JSON，重载时若有蓄力则重建预警。
- **离线**　tools/build.mjs 将 Three.js、TS、样式、图标和生成器封成经典脚本 IIFE，写入一个 HTML。CSP 禁止联网。没有运行时模块解析、XHR、外部模型、纹理或字体下载。若将来导入网格，应在构建期转成本地数据，保留同一路径的浏览器验证。
- **存档**　game/save.ts 校验 v1 的内容 ID、数值、阶段和行动。session.ts 在浏览器外包一层画质、倍速和 revision；每次写入递增 revision，若另一窗口先写则本窗口标记 conflict 并停止覆盖，显示存档冲突面板可导出当前副本或重新载入。JSON 导出仅含 Run。切换操作、离开页面和战斗约每 1.6 模拟秒写入。无效存档保留，明确重新开始或导入可替换。存储受限时提示手动导出。

不需要 ECS 或全局事件总线。新内容沿现有数据方向扩展，新增持久字段须同时处理版本与恢复。
