# 松灯谷 2.0.0 交接

## 构建与恢复

Node.js 24 下 `npm ci`、`npm run build`，用 Chrome 打开 `dist/index.html`。测试专用副本由 `npm run world` 写入 `.tmp/v2/index.html`。旧地牢用 `npm run build:legacy` 和 `npm run test:legacy`，输出隔离在 dist/legacy。

松灯谷仍用 `TinyAbyss/Living` 格式 11，读 1–10 版。不要改动地牢版存档。模型默认离线，只用本机临时模拟服务回归。未跟踪的 `tools/living-blessings.mjs` 是原有录屏草稿，保留原样。

## 核查与证据

- S08 世界扩展基线 `3307ed3`，M08 美术与体验最终修复 `290d5c2`。该提交的 tasks/HANDOFF.md 保留各阶段详细结果。当前[验收摘要](../docs/reports/RELEASE_2.md)区分本次实测与复用长测。
- 游戏入口隔离见 `a72d93a`，打包与标签工作流见 `9b72fd1`。真实发布结果以 [Release](https://github.com/LeenixP/TinyAbyss/releases) 和 [Actions](https://github.com/LeenixP/TinyAbyss/actions) 为准。复验时检查标签指向与下载哈希，避免重复发布。
- [开发测试](../docs/development/TESTING.md)和[发行流程](../docs/development/RELEASE.md)列出专项与复建步骤。常规实拍、录像和测试缓存留在忽略目录。
- 关注断粮补员的连锁反应、全图绘制成本、真实设备长测与第三方接口兼容性。历史长测的一次断粮危机曾用约 248 个模拟秒恢复。暂无大规模功能扩展任务。
