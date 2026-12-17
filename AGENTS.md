# Tiny Abyss 开发入口

全程中文对话。维护离线桌面微缩 3D Roguelike。先看 [当前任务](tasks/CURRENT.md) 和 [交接](tasks/HANDOFF.md)，按任务 ID 只读相关入口。不要扫描 node_modules、dist 或二进制素材。

| 范围 | 文件 | 规则 |
|---|---|---|
| 稳定架构区 | src/contracts/、src/engine/、tools/build.mjs | 未经授权禁止破坏性重构。允许兼容修复，附复现与回归。新模型优先组合既有部件。 |
| 受控开发区 | src/game/、src/ui/、src/main.ts、src/session.ts、tools/ 其余文件 | 遵守固定步进、存档校验、HUD 组件与命名契约。核心改动先写测试。 |
| 自由扩展区 | src/content/、tests/、examples/、docs/、tasks/ | 按模板提交小批内容，保留 ID 和存档兼容性。基准图随已核验的视觉变化更新。 |

- TypeScript、Three.js、esbuild。发布仍须 Chrome 双击单文件。禁止运行时 fetch、外部字体、CDN、外置模块、服务端和安全开关。第三方资源记录来源及许可。
- 逻辑不读 DOM、系统时间或 Math.random。伤害只在模拟结算。渲染消费事件，不能反写数值。配置见 [内容指南](docs/CONTENT_GUIDE.md)，画面见 [美术指南](docs/ART_GUIDE.md)，接口见 [API](docs/API.md)。
- 从干净源码先 `npm ci`。通常运行 `npm run check`、`npm run validate`、`npm test`、`npm run build`、`npm run test:offline`。涉及画面再跑 `npm run test:visual` 并看实拍。工坊用 `npm run studio`。详见 [TESTING](docs/TESTING.md)。
- 每完成一个可验收阶段，更新 CURRENT 与 HANDOFF，检查差异后建立本地 Git 检查点。勿提交构建目录、私人存档或其他人的改动。只报告实际跑过的结果。
