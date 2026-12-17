# 第七阶段交接（UI-01 键盘选卡与焦点回退完成）

- 工作区 TinyAbyss。上一检查点 90c7394（GROW-01）。
- 本阶段完成 UI-01：
  - `main.ts` keydown：choice 阶段方向键在 `.overlay .card` 间循环移动焦点（左右/上下都支持），Enter 用原生 button 行为只领取一次（e.repeat 时 preventDefault）。
  - `hud.ts` sync 记录打开 s.panel 前的 activeElement（lastPanel/previousFocus），关闭面板重建后焦点回到原触发按钮（含 hero-info 等非 header 按钮）；同步 key 已含 affix。
  - 浏览器新增 keyboardUI：settings Escape 回焦、hero-info Enter 开 panel/Escape 回焦、方向键 pick-0→1→2→0、Enter 只 room+1/upgrade+1 一次。
- 本轮验证：check、validate、14 项模拟测试、test:offline 全过（新增 browser 输出：键盘选卡通过）。
- 下一步：BUG-01 多窗口存档冲突 → MOB-01 / MAP-01 → 探索扩展。
