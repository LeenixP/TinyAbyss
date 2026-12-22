# 截图、归档与历史

## 日常边界

- 视觉回归读 `tests/fixtures` 的布局和存档数据。`npm run test:visual` 写 `.tmp/v2/screenshots`，地牢版 `npm run test:legacy:visual` 写 `.tmp/visual`，人工看图，不做像素比对。性能、长局、录像、实验和发行预演也各用 `.tmp/` 下的子目录。不要把个人进度、机器配置或浏览器资料放进示例。
- 主页精选图放在 `docs/images`。保留真实比例、明确区分宣传画与实拍，优先 WebP 和 SVG，目标合计不超过 2 MiB。历史证据用提交链接，阶段结果只保留能解释决策的文本和可复现数据。
- `git ls-tree -rl HEAD` 查看版本大小，`git count-objects -vH` 看本地对象占用。提交前检查 `git status --short` 和 `git diff --cached --stat`。未配置 export-ignore，`git archive` 可用于完整源码复建。

## 松灯谷主页图源

八张 WebP 取自种子 42 的真实 Chrome 游戏画面，仅做格式转换。valley 为双桥与建成的家园，city 和 blackfang 为两处聚落，meteor 为赤旗哨营受击，relief 为地形笔刷，atlas 为全图，corner 和 oracle 为 480 × 540 跟随与神谕界面。无界面镜头用 H 隐藏控件。download.svg 是下载按钮。演示录像单独作为发行附件。

## 地牢版历史图源

横幅为本项目制作的宣传插画，星门徽记和平台图标为本地 SVG。五张实拍来自整理前的截图目录，按原尺寸转为 WebP。更新实拍时先按场景核验对应的模拟状态与 HUD。

| 主页文件 | 归档内相对截图目录的来源 |
| --- | --- |
| thunderstorm.webp | final/after-arc-25.png |
| priest.webp | 13-priest.png |
| lantern.webp | e18-480-lantern-battle.png |
| forge-king.webp | evolution/e07-480-warning.png |
| frost-guardian.webp | evolution/e08-480-frost-rebound.png |

## 原图与回退

2026-12-19 整理前的 `9c8e1eb` 与 [main 的原图树](https://github.com/LeenixP/TinyAbyss/tree/9990710dfc5b4b458c41d03af822a8d617bf4f809892a1809fc11474f4bfc0be/screenshots)一致。截图根目录 65 项，evolution 43 项，final 19 项，review 131 项（含前后对比的两份 JSON，另保留在 `docs/reports/m4-*.json`）。共 256 张 PNG，10 个重复副本。未将 22 张本地修改写入提交。

在完整历史的副本上执行 `git archive --format=zip -o original-shots.zip 9990710 screenshots` 可取回已提交的原图。原工作机仓库同级的 `TinyAbyss-archive-9c8e1eb` 保存 `before.zip`、解包的 `before/screenshots`、含本地差异的 `working/screenshots`、`modified.txt` 和 `SHA256SUMS.txt`。从归档根核对清单后按需复制到独立目录。原工作区也仍有忽略的 `screenshots/`，不要用 clean 清理。切回旧提交、回退治理提交前先移走同名目录，或在新工作树中还原，防止覆盖差异。工程改动可按提交从新到旧逐个 revert。

## 何时处理历史

建议保留历史。整理前 HEAD 有 366 个文件、59,296,691 字节，截图目录占 58,098,074 字节。`git rev-list --objects --all` 配合 `git cat-file --batch-check` 去重后，本地所有分支与标签有 785 个截图目录对象，原始长度合计 178,193,239 字节。远端 main 的可达部分是 470 个、108,810,209 字节，其中 222 个已不在旧树。仅取消跟踪不回收历史。GitHub 当时报告 104,688 KiB，服务端压缩、其他引用和回收时间决定实际变化。

若完整克隆成本仍不可接受，需所有者单独批准改写范围、冻结窗口、保护规则、标签与发布迁移、强推和回退方案。可优先浅克隆。真正移除整个旧路径的理论收益约为远端主线 104 MiB、本地全部引用 170 MiB，二者不可相加。保留旧引用时仍会占用。建议流程如下。

1. 停写后分别备份远端镜像、本地完整仓库（含 .git、reflog、忽略项和未提交文件）、所有引用清单及独立的 `git bundle create backup.bundle --all`。异盘校验 SHA-256、bundle verify、fsck，并试恢复。
2. 本库为 SHA-256。仅在隔离的镜像副本中验证 Git 和过滤工具对 64 位对象、快速导入导出、标签与引用映射的支持。未实测兼容前不运行过滤。若不能保留格式则放弃。仅移除旧截图路径，并将历史图片链接改为可长期访问的归档索引。
3. 复核新旧树差异、构建哈希、回归、附件与提交映射。重写会使后代提交 ID、历史链接、签名、PR 和旧克隆失配。确认后按引用受控替换，协作者重新克隆或移植未合并修改，避免旧历史回流。
4. 若验收失败，停止写入，按旧引用清单从镜像恢复原分支与标签，核对远端 HEAD，再恢复保护规则并通知协作者。完整备份和旧引用应在外部保留至确认结束。本轮未执行上述历史操作。
