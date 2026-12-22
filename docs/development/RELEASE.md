# 松灯谷发行流程

## 从干净提交预演

使用 Git 的 SHA-256 工作树、Node.js 24 和支持 WebGL 2 的桌面 Chrome。确认 `git status -sb`、`git rev-parse --show-object-format` 与目标提交。版本来自 package.json，与锁文件根节点、唯一的[更新日志](../../CHANGELOG.md)条目和标签一致。产品版本不参与读档。正式版标签形如 `v2.0.0`，候选版后缀为 `-rc.N`。

```sh
npm ci
npm run release:check
```

- `npm run verify` 做类型、文档、内容、单测、示例及普通入口离线检查。完整预演增加四尺寸检查、打包与读回校验。按改动范围再执行[专项验证](TESTING.md)。
- `npm run package` 构建松灯谷并读取 Git HEAD 的跟踪文件打包，拒绝已跟踪改动。`npm run package:verify` 独立复核。使用无 Git 元数据的源码 ZIP 可直接 `npm ci`、`npm run build` 重建游戏。发布源码包需要在 Git 工作树操作。
- 产物位于 `.tmp/releases/v版本/`。核对 notes.md、assets 内的 TinyAbyss.html、TinyAbyss.zip、TinyAbyss-版本-source.zip、SHA256SUMS.txt。便携包仅含 index.html、简明中文游玩说明.txt 与 THIRD_PARTY.md。两份游戏与 dist/index.html 应逐字节相同。源码包按 HEAD 生成，排除所有未跟踪文件。
- 解压源码并重新安装、构建，对比游戏 SHA-256。用 Chrome 在断网环境分别打开单文件和解压版。确认[第三方声明](../../THIRD_PARTY.md)已嵌入，项目自身许可保持原状。

## 从标签到公开下载

1. 获授权后获取远端状态，按保护规则集成到 main，检查未发布同名标签、Release 或草稿。核对提交、身份和附件，不移动已有发布标签。
2. [CI](../../.github/workflows/ci.yml) 响应分支、PR 和手动检查，只读检出 SHA-256 提交，使用锁文件、Chrome 与 Mesa。手动勾选 full 可完整预演，不发布。
3. 从最终 main 创建版本标签，只推送指定引用。[Release](../../.github/workflows/release.yml) 仅响应版本标签，复用完整 CI。发布任务核对标签、摘要、解压结果和 HTML，创建带三份构建附件的草稿。只有这个任务有内容写权限。
4. 核对草稿的三个附件与本地构建。可另附经过审查的短演示，保持视频在 Git 外。把最终 SHA256SUMS.txt 与演示一起上传到同一草稿，清单包含除自身以外的全部手动附件。无演示时直接上传预演清单。核对说明、下载链接、截图和版本号。正式版公开设为 Latest，候选版保留 Pre-release。
5. 匿名检查项目主页与发行页，分别验证 latest 和标签下载。下载全部附件并核对 SHA-256，解压 ZIP，对比 index.html 和源码树。执行 `node tools/living-offline.mjs <下载到本地的HTML路径>`。复查 Actions 及 Latest 指向。

工作流失败先查日志、远程标签与草稿。确认没有并发发布后，才可用 GitHub CLI 在同一标签与干净构建上补齐缺失步骤。避免重复创建、覆盖或删除任何已发布文件。若已发布版本有误，修复后使用新版本号。
