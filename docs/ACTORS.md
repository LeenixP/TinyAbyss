# 角色工坊

入口为 `src/engine/actors/index.ts`，所有坐标均为右手系。Y 向上，朝 +Z，地面 y=0。外层控制位置、朝向和世界缩放，内部关节随动作更新。返回的 `height` 为血条使用的名义高度，已经包含配置倍率。帽尖、角和武器可能超出它。

```ts
import { createActor } from './src/engine/actors/index'
const mage = createActor('hero', {
  armor: 'mail', weapon: 'staff', shield: false, helmet: 'open',
  accessory: 'gem', colors: { cloth: 0x4244af, glow: 0x8becff }
})
mage.root.rotation.y = 1.2
mage.pose('cast', 0.45, 2.1)
// 挂入场景使用，退场后释放几何和材质
mage.dispose()
```

- `style.ts` 定义造型配置，十六进制颜色使用 sRGB。英雄与骷髅共用 `traveller.ts` 的头、发、衣、四肢、披风。头盔覆盖发型。手持部件见 `equipment.ts`。武器从手心延伸向局部 +Y，盾面朝局部 +Z。锤王复用双足关节，专用外壳见 `warden.ts`。史莱姆适用 `scale / colors.body / colors.glow / spikes`。变装只影响外观，战斗属性由游戏内容提供。
- 每帧在渲染前调用 `pose(动作名, 归一化进度, 演出秒数)`。步态和呼吸采样秒数，单次动作按进度采样。预备段结束于 0.24，命中以 `contracts/visual.ts` 的 `IMPACT` 为准，然后随动、回收。死亡停在 1。动作切换、伤害和命中事件由外层模拟负责，避免渲染丢帧时跳过结算。
- 从 `sockets.head / mainHand / offHand` 采样世界位置，对史莱姆分别为躯体和两侧液滴。剑尖局部位置约为 (0, 1.27, 0)，锤头中心为 (0, 1.43, 0)。挂点下的网格和材质由角色负责释放。共用外部特效应单独挂到场景。
- 新部件用 `forge.ts` 局部坐标绘制。`lathe` 从下到上放样多边形截面，`spine` 沿折线放样半径，`plate` 挤出凸轮廓，`turn` 叠加局部变换，`glow` 输出不受灯光影响的颜色。同一关节中的几何按受光和发光分批生成，禁止在每帧创建几何体。
- 建议在约 35 CSS 像素/世界单位的实战尺度检查脸、剑盾和剪影，再近看细节。默认英雄、骷髅、史莱姆、锤王分别有 10、9、5、12 个网格，阴影绘制另计。体型或武器变化较大时须人工复查穿插和攻击距离，姿态系统没有反向运动学或武器碰撞检测。
