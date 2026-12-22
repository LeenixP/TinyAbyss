import type { Group } from 'three'
import { part, type Forge } from '../engine/actors/forge'
import { costume } from '../engine/actors/style'
import { armament, buckler, diamond } from '../engine/actors/equipment'
import { boot, coat, forelimb, mantle, portrait } from '../engine/actors/traveller'
import type { Pose } from './cast'
import { laborRig } from './cast-work'

const {sin,cos}=Math
const sides=[-1,1]
const clamp=(n:number)=>Math.min(1,Math.max(-1,n))

function goblin(f:Forge,archer:boolean) {
  const skin=archer?0xa7c55a:0x81bd58, hood=archer?0x683a7d:0x962e34
  f.rock(skin,[0,-.056,.001],[.446,.391,.379],9)
  f.rock(0x526734,[0,-.227,.268],[.26,.071,.061])
  f.rock(skin,[0,-.11,.335],[.138,.113,.164])
  for(const s of sides) {
    f.spine(skin,[[s*.326,.016,.042,.157],[s*.566,.085,.02,.122],[s*.856,.294,-.117,.006]],5)
    f.spine(0xdd8465,[[s*.433,.034,.181,.072],[s*.747,.221,-.039,.003]],5)
    f.turn([s*.175,-.019,.329],[0,s*.362,s*.3],()=>{
      f.rock(0x25152a,[0,0,0],[.112,.082,.057])
      f.rock(0xffad28,[0,0,.044],[.053,.062,.029])
      f.rock(0x42202a,[0,0,.067],[.021,.05,.015])
    })
    f.spine(0xffe6b5,[[s*.185,-.289,.319,.046],[s*.171,-.142,.36,.005]],5)
  }
  f.rock(0xf7bb55,[-.511,-.062,.053],[.067,.079,.062])
  f.lathe([0x3b2639,hood,hood],[
    [.09,.477,.432],[.159,.489,.425],[.461,.362,.319,0,-.093],[.63,.028,.036,0,-.477]])
  diamond(f,0xeeae43,0,.18,.403,.073,.092)
}

function recurve(f:Forge,hero:boolean) {
  for(const s of sides) {
    f.spine([0x773b21,hero?0xffc343:0xdeb685,0x834124,0xffd485],
      [[0,0,0,.044],[0,s*.165,0,.051],[0,s*.385,-.041,.058],[0,s*.611,-.252,.034],[0,s*.734,-.227,.008]])
    f.spine(0xffedb7,[[0,s*.615,-.248,.011],[0,0,-.348,.01]],4)
  }
}

function pick(f:Forge) {
  f.spine([0x723918,0x422322],[[0,-.244,0,.047],[0,.58,0,.045],[0,.78,0,.042]])
  f.spine([0xd9edff,0x677d95,0x647188,0xd9edff],[[0,.566,-.365,.005],[0,.678,-.167,.078],
    [0,.693,0,.116],[0,.655,.203,.076],[0,.515,.42,.007]],5)
  f.rock(0xe79c36,[0,.689,0],[.116,.11,.069])
}

function hatchet(f:Forge) {
  f.spine([0x64361c,0xe09946],[[0,-.174,0,.045],[0,.493,0,.057],[0,.65,0,.059]])
  f.turn([0,.542,0],[0,-Math.PI/2,0],()=>{
    f.plate(0x405066,[[-.167,.097],[.224,.189],[.27,-.182],[-.159,-.077]],.065,.13)
    f.plate(0xe4feff,[[.201,.185],[.287,.237],[.325,0],[.287,-.232],[.201,-.164]],.071,.142)
  })
}

// 长矛：枪杆、枪头与铜箍。
function spear(f:Forge,len=1.25) {
  f.spine([0x6b4333,0x7a4a2c,0xb7ccdd,0xffffff],[[0,-.5,0,.03],[0,len-.4,0,.03],[0,len-.32,0,.058],[0,len,.004,.004]],5)
  f.rock(0xd9b25a,[0,len-.36,0],[.1,.09,.1],5)
}
// 骨盾：盾面用兽骨与兽皮拼成。
function boneShield(f:Forge) {
  f.plate(0x6a4a3d,[[-.24,-.3],[.24,-.3],[.29,.06],[0,.38],[-.29,.06]],.07,.07)
  f.plate(0xead8b2,[[-.2,-.26],[.2,-.26],[.24,.05],[0,.32],[-.24,.05]],.1,.04)
  for(const s of sides)f.spine(0xead8b2,[[s*.1,-.2,.13,.035],[s*.14,.04,.13,.04],[0,.24,.13,.02]],5)
  f.rock(0x962e34,[0,0,.14],[.12,.12,.06],6)
}
// 木槌、鹤嘴锄与行囊等职业器具。
function mallet(f:Forge) {
  f.spine([0x844423,0xf0ab44],[[0,-.2,0,.045],[0,.5,0,.042]])
  f.spine([0xb8ecff,0x405469,0xf0ab44,0x405469,0xb8ecff],[[0,.46,-.2,.1],[0,.46,-.1,.115],[0,.46,0,.12],[0,.46,.1,.115],[0,.46,.2,.1]],6)
}
function staff(f:Forge) {
  f.spine([0x6b4333,0x8a5a3a,0x6b4333],[[0,-.62,0,.035],[0,.5,0,.035],[0,.78,0,.05],[0,.9,0,.03]],5)
  f.rock(0x7fb6e6,[0,.96,0],[.13,.17,.13],6)
  f.glow(()=>f.rock(0xbff3ff,[0,.96,0],[.07,.1,.07],5))
}
function backpack(f:Forge,rolls:number[]) {
  f.rock(0x6d4428,[0,.2,-.37],[.46,.5,.26],7)
  f.rock(0x8a5a3a,[0,.44,-.38],[.5,.14,.3],7)
  rolls.forEach((c,i)=>f.lathe([c,0xffd06a,c],[[-.2,.085,.085,-.2+i*.2,-.47],[.2,.085,.085,-.2+i*.2,-.47],[.24,.1,.1,-.2+i*.2,-.47]],7))
  for(const s of sides)f.spine(0x4b3326,[[s*.17,.44,-.3,.035],[s*.19,.2,-.12,.035],[s*.17,-.02,.16,.03]],5)
}
function quiver(f:Forge) {
  f.lathe([0x6d4428,0x8a5a3a],[[-.2,.09,.07,-.12,-.3],[.24,.11,.09,-.16,-.32]],7)
  for(let i=0;i<3;i++)f.spine(i%2?0xf2f6fb:0xd9483b,[[-.12+i*.04,.2,-.31,.012],[-.16+i*.07,.46,-.36,.004]],4)
}
function apron(f:Forge) {
  f.plate(0x7a4a2c,[[-.21,-.4],[.21,-.4],[.24,.12],[-.24,.12]],.25,.03)
  f.plate(0x5b3a25,[[-.12,-.14],[.12,-.14],[.13,.02],[-.13,.02]],.285,.02)
  for(const s of sides)f.spine(0x5b3a25,[[s*.2,.14,.2,.03],[s*.15,.36,-.02,.03],[s*.12,.4,-.2,.03]],5)
}

// 静态装束并入躯干或头部的同一批网格，只有手持物与盾牌单独成件，避免为每个职业增加绘制调用。
interface Kit {
  torso?:(f:Forge)=>void
  head?:(f:Forge)=>void
  parts?:(hand:Group,off:Group)=>(p:Pose)=>void
}

/** 中立职业与城卫的专属器具：轮廓、头饰、背负物与手持工具各不相同。 */
function roleKit(role:string):Kit{
  if(role==='guard')return {
    head:f=>f.spine([0x3f6d96,0x7fb6e6,0x3f6d96],[[0,.5,-.14,.05],[0,.7,-.05,.085],[0,.66,.16,.03]],5),
    torso:f=>{
      for(const z of [.255,-.235])f.plate(0x3f6d96,[[-.2,-.36],[.2,-.36],[.23,.16],[-.23,.16]],z,.03)
      diamond(f,0xd9b25a,0,-.1,.29,.1,.13)
    },
    parts:(hand,off)=>{
      const lance=part(hand,'spear',[0,0,0],f=>spear(f,1.3))
      const shield=part(off,'shield',[-.117,-.258,.262],f=>{
        f.plate(0xd9b25a,[[-.23,-.36],[.23,-.36],[.28,.09],[0,.4],[-.28,.09]],.03,.03)
        f.plate(0x3f6d96,[[-.2,-.32],[.2,-.32],[.24,.08],[0,.35],[-.24,.08]],.07,.05)
        diamond(f,0xffffff,0,.02,.09,.08,.13)
      })
      return (p:Pose)=>{
        lance.rotation.set(.42-.5*p.wind+.7*p.hit,.1,.1-.3*p.wind)
        shield.rotation.set(.36*p.alert,-1.1+.62*p.alert,.17,'YXZ')
      }
    }
  }
  if(role==='adventurer')return {
    torso:f=>f.turn([0,.393,-.272],[0,0,0],()=>mantle(f,costume('hero',{colors:{cloth:0x3f8a55}}))),
    parts:(_hand,off)=>{
      const shield=part(off,'shield',[-.117,-.258,.262],f=>buckler(f,costume('hero',{colors:{leather:0x5b3a25,body:0x2e443b,trim:0xf1c85b}})))
      return (p:Pose)=>{shield.visible=!p.job&&!p.cargo;shield.rotation.set(.41*p.alert,-1.126+.687*p.alert,.173,'YXZ')}
    }
  }
  if(role==='hunter')return {
    head:f=>f.spine([0xf2f6fb,0xd9483b],[[.2,.4,-.1,.03],[.3,.62,-.2,.035],[.36,.82,-.34,.004]],5),
    torso:f=>{
      quiver(f)
      f.turn([0,.4,0],[0,0,0],()=>{
        for(const s of sides)f.rock(0x8a7a62,[s*.24,.02,-.02],[.26,.16,.3],6)
        f.rock(0x9c8c72,[0,.03,-.2],[.34,.16,.2],6)
      })
    },
    parts:(hand)=>{
      const knife=part(hand,'knife',[0,0,0],f=>{
        f.lathe([0x5b3a25,0xf1c85b],[[-.14,.04,.04],[.02,.05,.05],[.06,.045,.045]],6)
        f.spine([0xb7ccdd,0xffffff],[[0,.05,0,.05],[0,.3,0,.045],[0,.5,0,.004]],4)
      })
      return (p:Pose)=>{knife.visible=!p.job&&!p.cargo&&!p.gather;knife.rotation.set(1.2+.7*p.hit-.8*p.wind,.3,.4)}
    }
  }
  if(role==='trader')return {torso:f=>backpack(f,[0x2a9b93,0xe76522,0xffd06a])}
  if(role==='farmer')return {
    torso:f=>f.turn([.26,.3,-.2],[0,0,-.5],()=>{
      f.spine(0x844423,[[0,-.3,0,.035],[0,.9,0,.03]],5)
      f.plate(0x405469,[[-.14,.84],[.14,.84],[.12,.95],[-.12,.95]],.14,.18)
    })
  }
  if(role==='miner')return {
    head:f=>{
      f.rock(0x405469,[0,.47,.2],[.14,.12,.1],6)
      f.glow(()=>f.rock(0xffe9a0,[0,.47,.27],[.09,.09,.06],5))
    },
    torso:f=>f.turn([.24,.3,-.22],[0,0,-.5],()=>{
      f.spine([0x723918,0x422322],[[0,-.3,0,.04],[0,.8,0,.035]],5)
      f.spine([0xd9edff,0x677d95,0x647188,0xd9edff],[[0,.72,-.3,.005],[0,.8,-.12,.06],[0,.82,0,.09],[0,.8,.12,.06],[0,.72,.3,.005]],5)
    })
  }
  if(role==='wanderer')return {
    torso:f=>{
      f.turn([0,.393,-.272],[0,0,0],()=>mantle(f,costume('hero',{colors:{cloth:0x4a5f86}})))
      f.turn([0,.47,-.3],[0,0,0],()=>f.lathe([0x8a7a62,0xc9b287,0x8a7a62],[[-.3,.1,.1],[.3,.1,.1]],7))
    },
    parts:(hand)=>{
      const stick=part(hand,'staff',[0,0,0],staff)
      return (p:Pose)=>{stick.visible=!p.job||p.job==='talk';stick.rotation.set(.3+.25*sin(p.phase)*p.move,.1,.08)}
    }
  }
  if(role==='artisan')return {
    head:f=>f.lathe([0xb56b3e,0xffd37f],[[.27,.37,.35],[.33,.375,.355]],10),
    torso:apron,
    parts:(hand)=>{
      const hammer=part(hand,'mallet',[0,0,0],mallet)
      return (p:Pose)=>{hammer.visible=p.job!=='talk';hammer.rotation.set(1.0,.2,.35)}
    }
  }
  return {}
}

/** 黑牙部落成员的专属装束：首领、战士、巡逻者、弓手与采集者一眼可分。 */
function tribeKit(role:string):Kit{
  if(role==='chief')return {
    head:f=>{
      for(const s of sides)f.spine([0xead8b2,0xfff3df],[[s*.3,.3,-.05,.09],[s*.56,.46,-.08,.075],[s*.66,.72,-.04,.03],[s*.6,.92,0,.004]],6)
      f.rock(0xead8b2,[0,.42,.3],[.34,.26,.2],7)
      for(const s of sides)f.rock(0x25152a,[s*.09,.44,.4],[.07,.07,.04],5)
    },
    torso:f=>f.turn([0,.42,0],[0,0,0],()=>{
      for(const s of sides)f.rock(0x7a6a58,[s*.3,.02,-.02],[.32,.2,.36],6)
      f.rock(0x8a7a62,[0,.04,-.24],[.4,.2,.24],6)
    }),
    parts:(hand)=>{
      const club=part(hand,'club',[0,0,0],f=>{
        f.spine([0x5b3a30,0x6a4a3d],[[0,-.2,0,.05],[0,.5,0,.06],[0,.86,0,.1]],6)
        f.rock(0x4a3a36,[0,.98,0],[.34,.36,.34],7)
        for(let i=0;i<5;i++){const a=i*1.257;f.spine(0xead8b2,[[.12*cos(a),.98,.12*sin(a),.03],[.26*cos(a),1.02,.26*sin(a),.004]],4)}
      })
      return (p:Pose)=>{club.rotation.set(.9-.7*p.wind+1.1*p.hit,.2,.35)}
    }
  }
  if(role==='warrior')return {
    torso:f=>{
      f.plate(0xd9d2c0,[[-.3,.2],[.3,.2],[.3,.27],[-.3,.27]],.26,.02)
      for(const s of sides)f.rock(0x5a4a48,[s*.3,.4,0],[.22,.14,.26],6)
    },
    parts:(hand,off)=>{
      const lance=part(hand,'spear',[0,0,0],f=>spear(f,1.15))
      const shield=part(off,'shield',[-.117,-.258,.262],boneShield)
      return (p:Pose)=>{
        lance.rotation.set(.42-.5*p.wind+.7*p.hit,.1,.1-.3*p.wind)
        shield.rotation.set(.36*p.alert,-1.1+.62*p.alert,.17,'YXZ')
      }
    }
  }
  if(role==='patroller')return {
    head:f=>{
      for(let i=0;i<3;i++)f.spine(i%2?0xd84832:0xead8b2,[[-.1+i*.1,.5,-.1,.03],[-.12+i*.12,.74,-.22,.03],[-.14+i*.14,.9,-.4,.004]],5)
    },
    parts:(hand,off)=>{
      const lance=part(hand,'spear',[0,0,0],f=>spear(f,1.15))
      const torch=part(off,'torch',[-.117,-.258,.262],f=>{
        f.spine([0x5b3a30,0x6a4a3d],[[0,-.1,0,.035],[0,.42,0,.045]],5)
        f.glow(()=>f.rock(0xff8a2c,[0,.56,0],[.16,.28,.16],6))
        f.glow(()=>f.rock(0xffe08a,[0,.6,0],[.09,.18,.09],5))
      })
      return (p:Pose)=>{
        lance.rotation.set(.42-.5*p.wind+.7*p.hit,.1,.1-.3*p.wind)
        torch.rotation.set(-.9,.2,-.2)
      }
    }
  }
  if(role==='archer')return {
    head:f=>f.spine([0xead8b2,0xd84832],[[.18,.5,-.1,.03],[.28,.72,-.22,.035],[.32,.92,-.36,.004]],5),
    torso:quiver
  }
  // 采集者：背篓与药草，不带兵器。
  return {
    torso:f=>f.turn([0,.1,-.36],[0,0,0],()=>{
      f.lathe([0x8a6a42,0xb08a52,0x8a6a42],[[-.2,.2,.15],[.18,.27,.2],[.24,.28,.21]],8)
      f.rock(0x6fa24d,[0,.34,0],[.36,.2,.28],6)
      f.rock(0xd9483b,[.08,.42,.04],[.12,.1,.1],5)
    })
  }
}

/** 在既有旅人骨架上增加背囊、短弓、工具与分离的脚支点。 */
const roleColors:Record<string,{hair:number,body:number,armor:number,cloth:number,trim:number,leather:number}>={
  guard:{hair:0x3d2a24,body:0x27405e,armor:0x8da2b6,cloth:0x4c7fa3,trim:0xe6c15a,leather:0x4b3326},
  trader:{hair:0x4b2a20,body:0x374a45,armor:0x8a7e69,cloth:0x2a9b93,trim:0xffd06a,leather:0x6d4428},
  adventurer:{hair:0x6a3720,body:0x2e443b,armor:0x7c8c80,cloth:0x3f8a55,trim:0xf1c85b,leather:0x5b3a25},
  hunter:{hair:0x4e2f22,body:0x34422e,armor:0x7f7a63,cloth:0x5b7c3a,trim:0xd8b46a,leather:0x5a3c28},
  farmer:{hair:0x5a3424,body:0x3d5b42,armor:0x9c8e72,cloth:0xe0b24a,trim:0x4b9b62,leather:0x6b472c},
  miner:{hair:0x4a3025,body:0x3b444c,armor:0x9a9c9d,cloth:0x6f7c88,trim:0xffc857,leather:0x513b2d},
  wanderer:{hair:0x2f2826,body:0x353f56,armor:0x87857c,cloth:0x5978a8,trim:0xc9b287,leather:0x5b4636},
  artisan:{hair:0x382720,body:0x49392f,armor:0x8d8778,cloth:0xb56b3e,trim:0xffd37f,leather:0x6a4329}
}
export function traveller(root:Group,hero:boolean,archer:boolean,farmer=false,role?:string,tribe?:string) {
  const style=costume('hero',farmer?{
    hair:'crop',armor:'mail',accessory:'none',
    colors:{body:0x1e875c,armor:0x60ba7e,hair:0x4b2346,cloth:0xffbc32,trim:0xffe7aa,leather:0x783828}
  }:hero?{
    colors:{body:0x1c4899,armor:0x4085cb,hair:0xaa4119,cloth:0xff3034,trim:0xffca45}
  }:role&&roleColors[role]?{
    hair:'crop',armor:'mail',accessory:'none',colors:roleColors[role]
  }:{
    armor:'mail',accessory:'none',
    colors:{body:0x412938,armor:0x65516b,cloth:archer?0x834984:0xb23722,trim:0xc4824c}
  })
  const kit=role?roleKit(role):{},gear=tribe?tribeKit(tribe):{}
  const torso=part(root,'chest',[0,.51,0],f=>{
    coat(f,style)
    if(farmer){
      f.lathe([0xffdf86,0x146b50],[[-.214,.403,.357],[-.171,.392,.352],[.048,.24,.22]])
      f.plate(0xffda9a,[[-.196,-.19],[.204,-.192],[.125,.063],[-.125,.063]],.33,.05)
      f.rock(0xad5728,[-.291,.044,-.151],[.163,.138,.109],6)
    }else if(hero){
    f.rock(0x7b381d,[0,.18,-.358],[.258,.233,.182])
    f.spine([0x4d2b22,0xebb75a,0x4d2b22,0xebb75a,0x4d2b22],[
      [-.291,.33,-.382,.119],[-.245,.33,-.382,.126],[-.127,.33,-.382,.126],[.127,.33,-.382,.126],
      [.245,.33,-.382,.126],[.291,.33,-.382,.119]])
    f.turn([0,.135,-.525],[0,Math.PI,0],()=>diamond(f,0xffc241,0,0,.017,.048,.055))
    }
    kit.torso?.(f);gear.torso?.(f)
  })
  const head=part(torso,'head',[0,.87,.043],f=>{
    if(!hero&&!farmer&&!role){goblin(f,archer);kit.head?.(f);gear.head?.(f);return}
    portrait(f,style)
    if(role==='guard')f.lathe([0x5f7488,0x93a7ba,0xc7d4dd],[[.13,.5,.49],[.25,.5,.49],[.35,.43,.42],[.42,.24,.23]],8)
    else if(role==='trader')f.lathe([0x7b5a2e,0xcaa055,0xf0c968],[[.29,.64,.61],[.36,.63,.6],[.44,.28,.27]],10)
    else if(role==='adventurer')f.lathe([0xb58a3a,0xf1c85b],[[.29,.505,.495],[.34,.505,.495]],8)
    else if(role==='hunter')f.lathe([0x31592f,0x4d7b3f,0x355a32],[[.18,.47,.46],[.36,.42,.41],[.48,.17,.16]],8)
    else if(role==='farmer')f.lathe([0xdcb04b,0xf6d98a],[[.27,.6,.58],[.33,.58,.56],[.43,.22,.21]],9)
    else if(role==='miner')f.lathe([0x545c63,0x9ca5aa,0xd1b25a],[[.18,.49,.48],[.33,.46,.45],[.41,.24,.23]],8)
    else if(role==='wanderer')f.lathe([0x344c78,0x5979ab],[[.2,.5,.49],[.37,.4,.39],[.43,.14,.13]],8)
    else if(role==='artisan')f.lathe([0x7a3e26,0xc97944],[[.27,.51,.5],[.39,.45,.44],[.45,.2,.2]],8)
    if(farmer){
      // 禾音的高发髻、花扣与薄荷绿头巾，俯视仍有独立轮廓。
      f.rock(0x612244,[0,.444,-.328],[.281,.25,.224],9)
      f.lathe([0x277459,0x52cd8a,0x93e87d],[[.107,.486,.497],[.152,.498,.499],
        [.294,.471,.476],[.363,.411,.395]],11)
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        f.rock(0xffeed7,[.357+.106*cos(a),.224+.122*sin(a),.349],[.076,.085,.056],5)
      }
      f.rock(0xffb426,[.357,.224,.4],[.081,.081,.052],6)
      for(const side of sides){
        f.spine(0x4b2346,[[.355*side,-.074,-.148,.117],[.411*side,-.365,-.135,.128],[.354*side,-.489,.018,.071]])
        f.rock(0xffbc29,[.359*side,-.451,-.023],[.099,.071,.111])
      }
      kit.head?.(f);gear.head?.(f)
      return
    }
    f.lathe([0xe39329,0xffcf4b],[[.109,.493,.482],[.148,.496,.488],[.199,.49,.481]])
    diamond(f,0xffcc50,0,.191,.466,.107,.144)
    diamond(f,0x00c9ea,0,.192,.481,.055,.088)
    kit.head?.(f);gear.head?.(f)
  })
  const scarf=hero?part(torso,'cape',[0,.393,-.272],f=>mantle(f,style)):null
  const legs=sides.map(s=>part(root,'boot',[s*.169,.51,0],f=>boot(f,style)))
  const arm=(s:number)=>part(torso,'shoulder',[s*.323,.382,0],f=>forelimb(f,s,style))
  const main=arm(1),off=arm(-1)
  const hand=part(main,'palm',[.117,-.258,.262])
  const labor=laborRig(torso,head,legs,main,off,hand)
  const blade=part(hand,'blade',[0,0,0],f=>armament(f,style))
  blade.scale.setScalar(hero?.91:.646)
  const shield=hero?part(off,'shield',[-.117,-.258,.262],f=>buckler(f,style)):null
  const bow=hero||archer?part(hand,'bow',[0,0,0],f=>recurve(f,hero)):null
  const tool=part(off,'pick',[-.117,-.258,.262],pick)
  const axe=part(off,'axe',[-.117,-.258,.262],hatchet)
  const flask=hero?part(hand,'flask',[0,.122,0],f=>{
    f.lathe([0x088686,0x29efbb,0xb26b2e],[[-.148,.063,.063],[-.031,.114,.114],[.082,.059,.059],[.136,.045,.045]])
  }):null
  const kitUpdate=kit.parts?.(hand,off),gearUpdate=gear.parts?.(hand,off)
  return (p:Pose)=>{
    const {t,phase,move,wind,hit,hurt,down,shoot,gather,rest,drink,bowEquipped,alert,work,age}=p
    const ranged=hero?bowEquipped:archer
    const equipped=!farmer&&!p.cargo&&!p.job&&!gather&&!drink&&!rest
    const step=sin(phase)*move,breath=sin(t*3.1)
    const reach=work==='ore'||work==='wood'?0:gather
    // 每名角色的作业节拍错开，避免多人同时挥斧。
    const chop=gather*(1-cos(age*7.39+(p.id??0)*1.3))*.5
    const push=hit+.47*chop
    const carry=1-alert
    const twist=wind*.86-hit*.95+step*.163-shoot*.58
    const slope=clamp(p.slope??0)
    torso.position.set(.038*step,.51+.012*breath-.085*wind+.049*step*step-.267*rest-.057*gather-.055*reach-.295*down,
      .2*push-.088*wind-.094*hurt-.28*down-.089*gather)
    torso.rotation.set(.117*move+.26*hit-.14*wind-.23*hurt+.192*gather+.192*chop+.271*reach-.101*rest-1.49*down+.26*slope,
      twist,.03*step+.214*hurt-.093*gather+.035*sin(t*.7+(p.id??0))*carry,'YXZ')
    head.rotation.set(-.261+.049*breath-.064*move-.28*drink+.11*rest+.31*gather-.12*slope,
      -.74*twist+carry*(.18*sin(t*1.615)+.14*sin(t*.43+(p.id??0)*1.7)),.073*sin(t*2.51))
    if(scarf) scarf.rotation.set(.203+.085*sin(t*4)+.371*move,.162*sin(t*3.3)-.47*hit,.086*cos(t*4))
    for(let i=0;i<2;i++){
      const s=sides[i],leg=legs[i]
      leg.rotation.set(-s*.68*step-.074*s*push-.99*rest-1.37*down+.1*slope,.128*s,-.064*s)
      leg.position.y=.51-.093*step*step+.092*move*Math.max(0,s*cos(phase))-.229*rest-.343*down+.06*Math.max(0,slope)*Math.max(0,-s*sin(phase))*move
      leg.position.z=s*.072*push
    }
    main.rotation.set(.104-.345*step-1.02*wind-.6*hit-.718*shoot-1.37*drink-.71*(gather-chop)+.31*rest,
      .046+.7*wind-.241*hit-.709*shoot-.331*gather,.051+.74*wind-.288*drink+.21*rest)
    main.position.z=.211*shoot+.182*reach+.05*hit
    off.position.z=0
    off.rotation.set(.029+.471*step-.46*alert+.372*hit-.79*shoot-.97*(gather-chop)+.268*rest,
      .16*alert-.333*wind+.928*shoot+.22*gather,-.046-.285*rest)
    if(shield){
      shield.visible=!ranged&&equipped
      shield.rotation.set(.41*alert,-1.126+.687*alert,.173,'YXZ')
    }
    const pacifist=role==='trader'||role==='farmer'||role==='miner'||role==='wanderer'||role==='artisan'||tribe==='gatherer'
    // 自带主手兵器的角色不再重复佩剑：城卫与部落战士用矛，猎人用短刀，首领用木棒。
    const armed=role==='guard'||role==='hunter'||tribe==='chief'||tribe==='warrior'||tribe==='patroller'
    blade.visible=!ranged&&equipped&&!pacifist&&!armed
    blade.rotation.set(1.035+.062*breath+.743*carry-.825*wind+1.27*hit+.287*step-.162*move,.339-.597*hit,.421-.62*wind,'YXZ')
    if(bow){
      bow.visible=ranged&&equipped
      bow.rotation.set(.588+.243*step,.293+.47*shoot,-.949+.467*shoot)
    }
    tool.visible=work==='ore'
    axe.visible=work==='wood'
    tool.rotation.set(.392+.71*chop,-.14,.262)
    axe.rotation.copy(tool.rotation)
    if(flask) flask.visible=!!drink
    kitUpdate?.(p)
    gearUpdate?.(p)
    labor(p)
  }
}
