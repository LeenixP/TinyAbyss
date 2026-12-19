# 从候选包到发行版

## 本地预演

在仓库根目录使用 Node.js 24、npm 和桌面 Chrome（WebGL 2）。所有本地命令只写构建目录或临时目录。预演不会创建 Git 标签、Release 或上传附件。

| 命令 | 用途 |
| --- | --- |
| `npm ci` | 用锁文件重新安装依赖 |
| `npm run verify` | 类型、文档、内容、单测、示例、构建和 Chrome 断网测试 |
| `npm run package` | 正式构建、打包并读回校验 |
| `npm run package:verify` | 只校验已有文件，拒绝缺件、额外附件、内容或说明漂移 |
| `npm run release:check` | 完整运行 verify、视觉回归、打包与独立复核 |
| `node --import tsx tools/release.ts metadata v1.0.0-rc.1` | 示例，检查待推标签和版本、锁文件、更新日志的一致性 |

`.tmp/releases/v版本/notes.md` 是从[更新日志](../../CHANGELOG.md)提取的说明。`assets/` 内仅含四个附件。

- `TinyAbyss.html` 与 `TinyAbyss-v版本.html` 逐字节等于 `dist/index.html`。前者供固定下载链接使用。
- `TinyAbyss-v版本.zip` 固定归档时间。解压后有 `TinyAbyss/index.html`、`README.txt` 和 `THIRD_PARTY.md`。玩家无需开发环境。GitHub 自动提供的 Source code ZIP 仍需构建。
- `SHA256SUMS.txt` 包含其余三件的 SHA-256。在附件目录运行 `sha256sum -c SHA256SUMS.txt`，Windows 可用 `Get-FileHash -Algorithm SHA256 .\TinyAbyss.html` 对照。

先复看 `.tmp/visual`，解压并用 Chrome 断网打开 HTML。发布前按[测试指南](TESTING.md)与[候选评审](../reports/FINAL_RELEASE_REVIEW.md)补齐适用的性能、平衡、长局、五人双局、真人试听与低端机验证。相同源码的发行文件应可重复构建；若哈希变化，找出原因再决定放行。

## 版本与授权

`package.json` 是软件版本来源。只接受 `主.次.修` 或带正整数 `-rc.N` 的候选版，不加前导零。修复递增修订号，向后兼容的功能递增次版本，不兼容变更递增主版本。用 `npm version 1.0.0 --no-git-tag-version` 这样的命令同步锁文件，不会提交或打标签。新局规则由 `src/game/run.ts` 分派，`Run.version` 和档案封装有独立校验。发行版本不参与读档和模拟。

HTML 内嵌[第三方声明](../../THIRD_PARTY.md)中的运行时许可原文，ZIP 同时提供完整文件。Three.js r180 为运行时依赖。模型、图标、场景和声音由项目代码构造。TypeScript、esbuild、tsx、Playwright Core、类型包和压缩用的 fflate 仅参与开发、测试或打包，具体版本和许可见[锁文件](../../package-lock.json)。宣传插画及实拍不进游戏。新增运行时依赖或外部资源要核实许可并补全声明。项目自身尚未指定许可，不能从第三方许可推导项目授权。

## 发布步骤

1. 整理 Unreleased，写入唯一的 `## [版本]` 条目。发布前可加真实日期。提交版本、锁文件、更新日志和必要的主页状态更新。通过本地预演，复核[工作流](../../.github/workflows/ci.yml)和附件。确认目标提交是已审核、获准发行的内容。
2. 常规分支 push、PR 及 CI 手动检查只有读取权限。勾选 `full` 可在 Actions 预演视觉与打包，不发布。按完整 SHA 固定的 checkout 支持 SHA-256 仓库。升级后先核验 64 位提交、锁文件缓存与 Chrome。Linux 托管机用 Mesa Vulkan 软件渲染，不开放文件跨域或弱化 Web 安全。首轮需在真实 Actions 检查驱动、字体、执行时长和仓库策略。
3. **只有在获得推送和发布授权后**，从干净的已核验提交创建标签。例如正式版为 `git tag -a v1.0.0 -m "Release v1.0.0"`，核对 `git rev-parse v1.0.0^{commit}` 后执行 `git push origin refs/tags/v1.0.0`。先确保该提交及两个工作流已进入预期远端分支。候选版改用精确匹配包版本的 `v1.0.0-rc.1` 等标签。
4. [Release](../../.github/workflows/release.yml) 仅响应版本标签推送。只读任务复用 CI 做完整检查，通过后短期传递附件与说明。仅发布任务有 contents 写权限，不检出或运行仓库代码。它再核对标签指向、校验和与压缩包，用内置令牌发布。候选版标记 Pre-release，排除 Latest。正式版设为 Latest，发布旧维护线前先确认是否应更新该指针。
5. 从发行页重新下载并核对三个文件，检查说明和标记。首个正式版成功后才将 README 主入口更新到 `https://github.com/LeenixP/TinyAbyss/releases/latest/download/TinyAbyss.html`。私有仓库始终需要访问权。候选版从 Releases 列表选择。

若失败，先看 Actions 日志并检查同名标签、草稿、已发布附件。不要移动既有标签或覆盖已发布文件。纯网络错误可在确认没有残留发行记录后重跑完整工作流。已发布内容有误时修复后递增版本，按相同步骤发布，必要时由维护者将 Latest 恢复到之前验证过的正式版。
