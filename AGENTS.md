# Tiny Abyss 开发入口

全程中文对话。每次在 Codex 中接手时先读 [当前任务](tasks/CURRENT.md) 与 [交接](tasks/HANDOFF.md)，核对分支、HEAD 和工作区，按任务 ID 定向读取。模型切换沿用同一队列。不要扫描依赖、构建目录或二进制素材。

- 松灯谷为默认发行游戏，构建器是 `tools/living-build.mjs`。旧版用 `npm run build:legacy` 与 `npm run test:legacy`，输出到 `dist/legacy/`。连续世界按[独立设计与队列](docs/design/LIVING_WORLD.md)接手。第二阶段见[认知边界](docs/design/LIVING_COGNITION.md)与[模型接入](docs/development/LIVING_API.md)。角色只接受本地仲裁的合法计划，网络候选必须在固定步边界复查，不在模拟中等响应。新增模拟、场景与会话放在 `src/living/`，不得把实验写入旧入口或读取、覆盖旧档。
- [架构](docs/architecture/ARCHITECTURE.md)和[接口](docs/architecture/API.md)约束 `src/contracts/`、`src/engine/` 与 `tools/build.mjs`。未经授权禁止破坏性重构。兼容修复需附复现和回归。新模型优先组合已有部件。
- `src/game/`、`src/ui/`、主入口、会话和工具遵守固定步进、存档校验、HUD 组件与命名契约。核心变动先写测试。模拟不读 DOM、系统时间或 Math.random，独占伤害结算。渲染只消费事件。
- 扩展按[内容](docs/development/CONTENT_GUIDE.md)和[美术](docs/development/ART_GUIDE.md)指南小批实施。保留 ID、规则分派与旧档。基准在 `tests/fixtures/`，确认变化后才更新。[普通截图和实验](docs/development/STORAGE.md)写入 `.tmp/`。
- 必须保留 Chrome 双击单文件运行。默认完全断网。仅 v2 玩家主动测试连接或明确启用智慧增强后，允许协议适配层向玩家选定的兼容接口发请求，禁止重定向或从模型执行代码。配置与进度隔离，测试用本地模拟服务，不读取私人凭据。其余路径禁止运行时 fetch、外部字体、CDN、外置模块、服务器依赖及安全开关。第三方素材记录来源与许可。
- Node.js 24 下从干净源码 `npm ci`。依次执行 `npm run check`、`npm run check:docs`、`npm run validate`、`npm test`、`npm run examples`、`npm run build`、`npm run test:offline`。画面变动另跑 `npm run test:visual` 并看实拍。v2 另跑 `npm run world:check`、`npm run world:api`、`npm run world:soak`，截图和实录放在 `.tmp/v2/`。工坊用 `npm run studio`。详见[测试指南](docs/development/TESTING.md)和[发版流程](docs/development/RELEASE.md)。
- 记忆和存档改动还需验证 `npm run world:vault`。JSON 是恢复依据，Markdown 是阅读副本，切换模型和目录不得清空角色经历。节费对照用 `npm run world:economy`。仅在玩家明确为当次测试提供凭据和授权时才调用真实服务，测试报告不收集原始答复或凭据。
- 神谕只影响主观决定，神力由玩家显式选中后在本地模拟结算。改动神力或地形另跑 `npm run world:powers`、`npm run world:fords`。新增消息沿用五种署名和字体规范，见[守护神力](docs/design/LIVING_WORLD.md#神谕和神力)。
- 每阶段更新 CURRENT 与 HANDOFF，记录真实结果、风险和下一步。检查暂存差异与 `git diff --cached --check`，用简洁英文 `type(scope): verb …` 建立单一职责本地检查点并复核身份。不得混入私人存档、临时产物或他人改动。推送、打发布标签和发布需另行授权。
