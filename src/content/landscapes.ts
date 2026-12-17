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
export const costumes:Record<string,ActorOptions>={
  veteran:{helmet:'horned',shield:true,colors:{glow:0x78f6ff}},
  thorn:{spikes:true,colors:{body:0x7c4dab,glow:0xff7ad9}},
  priest:{weapon:'staff',armor:'mail',shield:false,accessory:'gem',colors:{cloth:0x4244af,glow:0x7cf9ff}}
}
export const layouts:Record<string,Layout>={
  crypt:{theme:'crypt',gate:.25,barrels:[[-4.17,-.97],[-3.37,-3.86]],cache:[3.35,-3.8],garden:[[-4.1,2.63],[4.65,.24]],
    intro:[[-.65,2.46,1.14],[2.22,1.65,-.62],[-3.43,.98,.84],[-.89,-2.24,.28],[2.38,-1.62,-.12]]},
  bell:{theme:'crypt',gate:-.64,barrels:[[4.08,-3.9],[3.18,-3.93]],cache:[-3.8,-1.3],garden:[[3.9,-1.1],[-4.2,3.4],[3.2,4.67]]},
  oath:{theme:'vault',gate:.83,barrels:[[-4.12,-1.54]],cache:[-3.49,-3.53],garden:[[-4.12,2.03],[3.79,-3.8],[4.6,1.7]]},
  forge:{theme:'forge',gate:0,barrels:[],garden:[[-4.27,-3.46],[4.07,-3.61],[4.59,.03],[-4.2,1.58]]}
}
