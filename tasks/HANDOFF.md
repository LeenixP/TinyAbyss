# 第八阶段交接（BUG-01 多窗口存档冲突完成）

- 工作区 TinyAbyss。上一检查点 28b1852（UI-01）。
- 本阶段完成 BUG-01：
  - `session.ts` Session 增 revision/conflict；loadSession 读 data.revision，persist 写前比对 localStorage 的 revision，不一致置 conflict 停止覆盖（不覆盖他人新档）；存储抛错维持 blocked。
  - `screens.ts` conflict 优先渲染「存档冲突」面板：说明 + 导出当前副本（export） + 重新载入（reload，main 新增 case）；hud 同步 key 含 conflict。revision 写入旧 envelope 兼容（旧档 revision 读作 0）。
  - browser 新增 conflictUI（同 context 两页 A/B：B 先写、A 后写检测冲突、存储不变、下载副本 seed/auto 正确）与 storageBlocked（localStorage getter 抛错仍可玩并提示手动导出）。
- 本轮验证：check、validate、14 项模拟测试、test:offline 全过（新增两条 browser 输出）。
- 下一步：MOB-01 棘刺凝胶 → MAP-01 废弃庭院 → EVENT-01 / BOSS-01 / BOSS-02 探索扩展。
