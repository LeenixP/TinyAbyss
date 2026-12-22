# 松灯谷 2.0.0 验收记录

本轮从 `290d5c2` 接手，改变默认构建、界面版本、打包和文档。固定步模拟、存档格式与角色决策规则保持不变。最终提交与远程结果可查[版本标签](https://github.com/LeenixP/TinyAbyss/releases/tag/v2.0.0)及 [Actions](https://github.com/LeenixP/TinyAbyss/actions)。

## 发行入口

- 在 Windows、Node.js 24、Chrome 159 上用无查询参数的本地 HTML 打开。320 × 360、480 × 540、1280 × 720、1920 × 1080 四档均可直接开始观察，断网时无外部请求或页面异常。核对自动保存、暂停、全图、设置及重开恢复。
- 另跑 `world:check`、`world:vault`、`world:api`、`world:powers`、`world:terrain`、`world:city`、`world:tribe`。覆盖神谕、跟拍、归家建设、商路、城卫、部落、双尺寸施法、实拖绘制、撤销、JSON 往返、损坏导入拒绝、多窗口冲突和目录恢复。重复导入后的末两次渲染资源计数相同。
- 模型仅连回环模拟服务，十组流程共 29 次本机请求。验证跨域预检、预算、清除、超时、失败回退与断线后半小时模拟。没有接入真实外部服务。
- `npm run test:legacy` 在独立目录通过。新旧入口分开，旧版构建前后松灯谷 HTML 哈希一致。

## 复用的长测证据

核对上一阶段修复后的测试日志与种子记录。旧检查点的 253 项单测通过。20 个种子各模拟 1,800 秒，无异常停滞记录。另 30 个种子各模拟 3,600 秒，均建成烽灯，每个种子执行 12 次存档恢复。两组均为模拟时间。部落与社区长测的初次失败记录对应断粮危机，调整恢复断言后的两份重跑日志均通过。可用 `npm run world:soak`、`npm run world:growth`、`npm run world:tribe:soak` 和 `npm run world:community:soak` 复验。

不据此推断无限时运行、真实低端机表现、手机兼容性或真人长期体验。尚未全面试听。两段发布演示来自该检查点的实际场景，按模拟帧采集，时长约 109 秒和 65 秒。

[发行检查方法](../development/RELEASE.md) · [已知限制与后续方向](../ROADMAP.md)
