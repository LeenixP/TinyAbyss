export interface Theme {
  stone:number; paving:number; cornice:number; cliff:number; metal:number
  flag:number; leaf:number; crystal:number; portal:number; flame:number; fog:number; sky:number
}
export const crypt:Theme={
  stone:0x596273,paving:0x85838a,cornice:0x818694,cliff:0x303a4b,metal:0xd59a4f,
  flag:0x9e2732,leaf:0x6b9048,crystal:0x42eede,portal:0x49f7ef,flame:0xff922c,fog:0x367986,sky:0x07141e
}
export const forge:Theme={...crypt,
  stone:0x564258,paving:0x79636a,cornice:0x866b7c,cliff:0x382837,flag:0x851b20,
  leaf:0xac5327,crystal:0xffb52b,portal:0xff6025,flame:0xff641c,fog:0xae3623,sky:0x200f20
}
export const vault:Theme={...crypt,stone:0x514f71,paving:0x807d99,flag:0x582a92,leaf:0x418784,crystal:0xc586ff,portal:0xad77ff,fog:0x44388a,sky:0x100f26}
export const garden:Theme={...crypt,
  stone:0x666b58,paving:0x8a896c,cornice:0x9c9c7a,cliff:0x343b2f,
  metal:0xb08a54,flag:0x8f6c38,leaf:0x579e5a,crystal:0x9be7a4,
  portal:0x7dffb1,flame:0xffa64d,fog:0x486657,sky:0x0c1b18
}
/** 冰晶王座：冷色石材与冰蓝火焰。 */
export const frost:Theme={...crypt,
  stone:0x4f6a86,paving:0x7f97ad,cornice:0x9db8cf,cliff:0x263a52,metal:0xb9d6ea,flag:0x1f4f8a,
  leaf:0x5fa7b8,crystal:0x9be8ff,portal:0x8cfaff,flame:0x7fd8ff,fog:0x3a6f95,sky:0x081826
}
export const themes={crypt,vault,forge,garden,frost}
export type ThemeId=keyof typeof themes
