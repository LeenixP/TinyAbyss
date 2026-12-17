# 性能观察（PERF-01）

测量命令：`npm run perf`（先 `npm run build`，再用本机 Chrome 159 无头模式打开 `file://dist/index.html` 的 `?capture&seed=2`）。

测量机：11th Gen Intel Core i7-11700（16 线程）· 32 GiB · ANGLE Intel UHD Graphics 750 · Chrome 159.0.8154.59。不是低配办公机；用 Chrome DevTools Protocol 的 CPU 8× 节流近似低配机，只用于同机相对比较。每次取 180 个 `preview.advance(1)` 的同步处理时长（不含显示器垂直同步，单次噪声较大）。

| 时机 | 画质 | p50 | p95 | p99 |
|---|---|---:|---:|---:|
| 初测 | 高画质 · CPU 8× | 40.8 ms | 68.4 ms | 97.9 ms |
| 初测 | 低占用 · CPU 8× | 33.3 ms | 56.0 ms | 120.7 ms |
| 修后 | 高画质 · CPU 8× | 45.3 ms | 89.5 ms | 146.7 ms |
| 修后 | 低占用 · CPU 8× | 33.8 ms | 68.1 ms | 101.4 ms |

初测发现的无谓开销：`Stage.project` 每帧每个单位都新建 `THREE.Vector3`；`hud.fill` 与冷却遮罩每帧无条件写 CSS 变量。已改为复用一个投影暂存向量、同值时跳过 `setProperty`。同机复测波动大，不能把差值当作提速收益。

30 次换房的 `renderer.info.memory`（种子 2 连打十轮，每轮 3 次换房后采样）：

- geometries：55 → 52 → 52 …（共 11 个采样，之后恒为 52）
- textures：4 → 4 …（恒为 4）
- programs：11 → 13 → 13 …（之后恒为 13）

换房释放正常，未发现持续增长；`Runtime.getHeapUsage` GC 后约 12.0 MB。低端真实机、GPU 驱动内存与长时间（>30 次）仍需另机复核。
