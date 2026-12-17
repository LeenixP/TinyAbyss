import type { ThemeId } from '../engine/scene/themes'
import type { ActorOptions } from '../engine/actors'

export interface Layout {
  theme:ThemeId
  /** 主拱门中心 X，须在 [-1,1] 内。以下各点均为 [x,z]。 */
  gate:number
  barrels:[number,number][]
  cache?:[number,number]
  garden:[number,number][]
  /** 开始前的亮相姿势 [x,z,yaw]，按英雄和出生点顺序。 */
  intro?:[number,number,number][]
}
export interface HeroOutfit {
  name:string
  description:string
  /** 仅覆盖英雄配色；缺省沿用职业默认装束。 */
  colors?:NonNullable<ActorOptions['colors']>
}
/** 开局可选外观：default 始终可用，其余由独立档案解锁。 */
export const outfits:Record<string,HeroOutfit>={
  default:{name:'余烬红',description:'余烬骑士与星辉祭司的初始披风配色。'},
  frostblue:{name:'霜蓝誓约',description:'首次通关解锁：冰蓝披风、银甲与寒霜辉光。',
    colors:{cloth:0x2c74b8,armor:0xcdeeff,hair:0xdff8ff,trim:0xa6e4f5,glow:0x8cfaff}},
  embergold:{name:'熔金誓约',description:'困难通关解锁：炭黑披风、鎏金甲与熔火辉光。',
    colors:{cloth:0x2b2a33,armor:0xe6c06a,hair:0xf0d48a,trim:0xfff0b0,glow:0xffb347}},
  voidviolet:{name:'虚空回响',description:'无尽第 5 轮解锁：紫罗兰披风与虚空辉光。',
    colors:{cloth:0x5b2d91,armor:0x9a8fc7,hair:0xe6dcff,trim:0xd9b8ff,glow:0xc39bff}},
  verdant:{name:'翠焰誓约',description:'无尽第 10 轮解锁：翠绿披风与生机辉光。',
    colors:{cloth:0x1f7a4d,armor:0xbfe8cf,hair:0xfff2c2,trim:0x9af0b8,glow:0x7dffb0}}
}
export const costumes:Record<string,ActorOptions>={
  veteran:{helmet:'horned',shield:true,colors:{glow:0x78f6ff}},
  thorn:{spikes:true,colors:{body:0x7c4dab,glow:0xff7ad9}},
  priest:{weapon:'staff',armor:'mail',shield:false,accessory:'gem',colors:{cloth:0x4244af,glow:0x7cf9ff}},
  frostguard:{weapon:'staff',crystal:true,spikes:true,colors:{cloth:0x1f3f73,hair:0xc8f4ff,skin:0x7fd3e6,armor:0x385f86,trim:0x9bdff2,leather:0x27466b,glow:0x8cfaff,body:0x152a45}}
}
const cryptLayout:Layout={theme:'crypt',gate:.25,barrels:[[-4.17,-.97],[-3.37,-3.86]],cache:[3.35,-3.8],garden:[[-4.1,2.63],[4.65,.24]],
  intro:[[-.65,2.46,1.14],[2.22,1.65,-.62],[-3.43,.98,.84],[-.89,-2.24,.28],[2.38,-1.62,-.12]]}
const bellLayout:Layout={theme:'crypt',gate:-.64,barrels:[[4.08,-3.9],[3.18,-3.93]],cache:[-3.8,-1.3],garden:[[3.9,-1.1],[-4.2,3.4],[3.2,4.67]]}
const oathLayout:Layout={theme:'vault',gate:.83,barrels:[[-4.12,-1.54]],cache:[-3.49,-3.53],garden:[[-4.12,2.03],[3.79,-3.8],[4.6,1.7]]}
const forgeLayout:Layout={theme:'forge',gate:0,barrels:[],garden:[[-4.27,-3.46],[4.07,-3.61],[4.59,.03],[-4.2,1.58]]}
/** 同房位的变体沿用经典布局的几何，只换主题。 */
export const layouts:Record<string,Layout>={
  crypt:cryptLayout,bell:bellLayout,oath:oathLayout,forge:forgeLayout,
  't1-garden':{...cryptLayout,theme:'garden'},'t1-vault':{...cryptLayout,theme:'vault'},
  't2-garden':{...bellLayout,theme:'garden'},'t2-vault':{...bellLayout,theme:'vault'},
  't3-crypt':{...oathLayout,theme:'crypt'},'t3-garden':{...oathLayout,theme:'garden'},
  frost:{...forgeLayout,theme:'frost'},
  courtyard:{theme:'garden',gate:-.32,barrels:[[3.92,3.18],[-3.52,-3.05]],cache:[3.31,-3.57],garden:[[4.15,.42],[-4.18,1.12],[.85,-3.92]],
    intro:[[-.83,2.07,.6],[2.3,1.3,-.55],[-1.6,-1.2,.42],[2.4,-2,-.18]]}
}
export const layoutNames:Record<string,string>={crypt:'幽烬地牢',bell:'沉钟回廊',oath:'守誓者厅',forge:'熔火王座',courtyard:'废弃庭院',
  't1-garden':'苔痕庭院','t1-vault':'紫晶前厅','t2-garden':'荆棘庭院','t2-vault':'紫晶回廊','t3-crypt':'誓约回廊','t3-garden':'荆棘圣所',frost:'冰晶王座'}
