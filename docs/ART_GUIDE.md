# 美术与 UI 规范

目标是能放在桌角的微缩模型。用大形状、明暗与剪影区分阵营，再用小面积金属和发光色引导视线。基准为 [常规房](../screenshots/01-crypt.png)、[近战](../screenshots/04-slash.png)、[锻王蓄力](../screenshots/08-warning.png) 与 [工坊](../screenshots/12-studio.png)。

## 生产流程

1. 启动 `npm run studio`。切换模型、装束、场景、动作与特效。转向滑杆查剪影，拖动进度到 45% 检查命中，在定格状态也可播放一次性特效。此页不读写玩家进度。
2. 人物先用 [ActorOptions](../src/engine/actors/style.ts) 配装。配色或武器变种写进 [costumes](../src/content/landscapes.ts)，键为单位 ID。需要新部件再看 [ACTORS](ACTORS.md)。Y 轴朝上，脚底原点，正面 +Z。默认战场中英雄倍率 1.2，骷髅 1.11，史莱姆 1.08，锻王 1.18。
3. 地牢以 1 单位石砖为尺。平台边长 10，出生点限定 ±3.8。近侧矮墙、后侧高墙，避免遮挡。用 RuinKit 的 wall、pillar、arch、portal、stairs、flag、torch、vines、barrel、chest、crystal、lava 等组合。静物写入 Masonry，受光与发光各一批。雾中远塔为本地画布绘制的景深层，战斗场地、建筑、装备和角色均为 3D 网格。
4. 调色从 crypt、vault 或 forge 派生。保留暖色火源、冷色轮廓与明亮主体。避免大面积纯白和同时堆叠多个强光。模型不用外部贴图。需要材质细节优先顶点色和削角。
5. 新动画在 contracts/visual.ts 注册动作名，在 actors/index.ts 的 frame 与相应关节中采样。常用受击、施法等由模拟派发。击退与成长由表现层触发：首领重击使英雄后仰并被推开，暴击推开小怪，带着新强化进入下一层时播放成长演出与 `grow` 特效；这些只改显示位置与姿态，不回写模拟坐标。闪避等仍只在工坊采样。新特效登记 effects 表、engine/effects.ts 的 palette 与穷尽分支。短暂表现使用独立几何和材质，禁用透明粒子的深度写入。复用 seal、ring、halo、sparks。换房检查释放。

## 界面

逻辑 480 × 540，整体等比缩放，放大上限 2.5。顶栏 44，底栏 71，中央优先留给战斗。层次从画布、血条与飘字、HUD 到遮罩、提示。沿用 [theme.css](../src/ui/theme.css) 的深青底、象牙文字、黄铜饰边、薄荷绿开关与 7px 圆角。正文 12–13px，按钮图标使用 [art.ts](../src/ui/art.ts) 的本地矢量图。新增按钮、状态条、物品行、面板优先复用 [components.ts](../src/ui/components.ts)。面板进入暂停，不在 HUD 内直接调用战斗结算。

满血单位不显示漂浮血条，受伤后才出现；英雄被前排遮挡时透出暖色剪影。提交前在 320 × 360、480 × 540 与放大图中辨认持武方向、血条、施法位置、地面红圈、文字和高亮。工坊近看通过后仍需回到实际战斗验证。
