// 纯数据契约。浏览器渲染器与无 DOM 模拟共享此表。
export const models = ['hero','skeleton','slime','boss'] as const
export const motions = ['idle','walk','run','attack','cast','block','dodge','hit','knockback','death','victory','grow'] as const
/** ward：举盾接下重击的弧形盾面；rebound：接首招后沿弧线打回首领脚下的锤体。 */
export const effects = ['slash','bolt','guard','heal','fire','frost','shock','sigil','spawn','grow','kill','loot','shot','warning','ward','rebound'] as const
export const icons = ['slash','bolt','guard','heal','sword','shield','ring','amulet','flame','frost','heart','gem'] as const
export type ModelId = typeof models[number]
export type Motion = typeof motions[number]
export type FxId = typeof effects[number]
export type IconId = typeof icons[number]
export const IMPACT = 0.45
