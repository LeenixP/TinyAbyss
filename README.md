# Tiny Abyss · 微型深渊

一款桌面角落里的单机 3D Roguelike。带领余烬骑士穿过四座微缩地牢，在三次强化中决定流派，挑战熔火锻王。

![幽烬地牢](screenshots/01-crypt.png)

## 开始游戏

用 Google Chrome 打开 `dist/index.html`。分发时只需复制这个文件。游戏使用 WebGL 2，完全静音，无运行时网络请求。推荐内容区 480 × 540，窗口缩放时保持比例。

- 点「开始冒险」。骑士自动追敌和普攻。默认自动施放技能，关闭「自动」后用 1–4 或点击图标预定下一招。
- 空格或暂停键冻结战斗。右下角在 1×、2×、3× 间切换。头像或背包可看属性和本局强化，齿轮中有操作指南与低占用模式。
- 切后台会冻结时间。自动存档保留本局，重开文件时战斗先暂停。切换 Chrome 用户、移动文件、更换电脑或清除浏览数据前，用齿轮菜单导出 JSON。导入会先检查再要求确认。
- 「重试本局」复用种子，「新的冒险」换种子。选择和施法时机都可能改变结果。

## 从源码运行

Git 忽略构建目录。源码环境使用 Node.js 24、npm、Google Chrome。首次安装依赖需要 npm 缓存或网络。

```sh
npm ci
npm run build
npm run test:offline
```

开发时用 `npm run dev` 监听构建，再刷新本地 HTML。素材工坊入口为 `npm run studio`。验证、复现和截图见 [测试说明](docs/TESTING.md)。

## 开发入口

先读 [AGENTS.md](AGENTS.md) 与 [最新交接](tasks/HANDOFF.md)。另有 [实战扩展示例](examples/recipes.ts)、[美术规范](docs/ART_GUIDE.md) 和 [计划任务](tasks/BACKLOG.md)。

当前交付包含一名可玩职业、四技能、九项强化、三种环境配色、四房间与一名两阶段首领。金币用于结算。独立商店、事件路线、长期解锁与音频尚未实现。模型、场景和图标由项目代码生成，用户提供的图像仅用于方向参考。发布文件包含 [Three.js 许可](THIRD_PARTY.md)。
