# 第一阶段交接

- 工作区 TinyAbyss。运行入口 dist/index.html 由 npm run build 生成，单文件约 604 KiB，Git 忽略。Node 24 + TypeScript + Three.js。无后端、运行时下载或音频。开发先看 AGENTS.md、任务 ID 和对应指南。
- 可玩骑士、4 技能、9 强化、4 房间、两阶段熔火锻王。装备和遗物当前为局内永久强化，金币仅结算。3 种场景配色复用同一地牢结构。素材工坊 npm run studio，内容试装 npm run examples。
- 已通过 check、validate、8 项模拟测试、examples、balance、test:offline、test:visual。Chrome 159 断网 file URL 实测，含正常时钟、存档往返和 320×360、480×540、960×1080。13 张实拍在 screenshots。自动首选种子 2 胜、6 败，1–120 共 58 胜，平均 52.7 模拟秒。详见 docs/TESTING.md。
- 已知限制包括密集战斗偶有遮挡、武器无碰撞解算、v1 存档依赖内容版本、本地路径变化可能无法读回存档、多窗口可互相覆盖。换文件前导出 JSON。未测其他 GPU、长时间运行与实际低端机帧率，未手工验证系统双击文件关联。
- 下轮从 tasks/CURRENT.md 选一项，不增加通用引擎层。先固化存档样本，再推进职业、事件、词条和长期成长。
