import type {ModelId} from '../../contracts/visual'

export interface ActorOptions {
  scale?:number
  face?:'human'|'skull'
  hair?:'windswept'|'crop'|'none'
  helmet?:'open'|'horned'|'none'
  armor?:'plate'|'mail'|'bone'
  cape?:boolean
  weapon?:'sword'|'staff'|'hammer'|'none'
  shield?:boolean
  accessory?:'sun'|'gem'|'none'
  colors?:Partial<Palette>
  spikes?:boolean
  crystal?:boolean
}
export type Palette = Record<'cloth'|'hair'|'skin'|'armor'|'trim'|'leather'|'glow'|'body',number>
export type Style = Required<Omit<ActorOptions,'colors'>> & { colors:Palette }
const knight: Style = {
  scale:1,face:'human',hair:'windswept',helmet:'none',armor:'plate',
  cape:true,weapon:'sword',shield:true,accessory:'sun',spikes:false,crystal:false,
  colors:{cloth:0xcf2737,hair:0x894122,skin:0xffc68a,armor:0xaabed1,
    trim:0xffbd54,leather:0x63351f,glow:0x75eeff,body:0x263756}
}
const styles: Record<ModelId,Style> = {
  hero: knight,
  skeleton: {...knight,face:'skull',hair:'none',armor:'bone',cape:false,shield:false,accessory:'none',
    colors:{...knight.colors,skin:0xead6b2,glow:0xff9a29,cloth:0x7b2936,trim:0xad8457}},
  slime: {...knight,weapon:'none',shield:false,accessory:'none',
    colors:{...knight.colors,body:0x55c854,glow:0xedff95}},
  boss: {...knight,weapon:'hammer',shield:false,spikes:true,
    colors:{...knight.colors,armor:0x493951,trim:0xb4533a,body:0x241d33,
      glow:0xff5315,cloth:0x7a1923,skin:0xa92824}}
}
export function costume(id:ModelId,opts:ActorOptions):Style {
  const base=styles[id]
  return {...base,...opts,colors:{...base.colors,...opts.colors}}
}
