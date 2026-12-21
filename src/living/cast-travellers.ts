import type { Group } from 'three'
import { part, type Forge } from '../engine/actors/forge'
import { costume } from '../engine/actors/style'
import { armament, buckler, diamond } from '../engine/actors/equipment'
import { boot, coat, forelimb, mantle, portrait } from '../engine/actors/traveller'
import type { Pose } from './cast'
import { laborRig } from './cast-work'

const {sin,cos}=Math
const sides=[-1,1]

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
export function traveller(root:Group,hero:boolean,archer:boolean,farmer=false,role?:string) {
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
  const torso=part(root,'chest',[0,.51,0],f=>{
    coat(f,style)
    if(farmer){
      f.lathe([0xffdf86,0x146b50],[[-.214,.403,.357],[-.171,.392,.352],[.048,.24,.22]])
      f.plate(0xffda9a,[[-.196,-.19],[.204,-.192],[.125,.063],[-.125,.063]],.33,.05)
      f.rock(0xad5728,[-.291,.044,-.151],[.163,.138,.109],6)
      return
    }
    if(!hero)return
    f.rock(0x7b381d,[0,.18,-.358],[.258,.233,.182])
    f.spine([0x4d2b22,0xebb75a,0x4d2b22,0xebb75a,0x4d2b22],[
      [-.291,.33,-.382,.119],[-.245,.33,-.382,.126],[-.127,.33,-.382,.126],[.127,.33,-.382,.126],
      [.245,.33,-.382,.126],[.291,.33,-.382,.119]])
    f.turn([0,.135,-.525],[0,Math.PI,0],()=>diamond(f,0xffc241,0,0,.017,.048,.055))
  })
  const head=part(torso,'head',[0,.87,.043],f=>{
    if(!hero&&!farmer&&!role)return goblin(f,archer)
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
      return
    }
    f.lathe([0xe39329,0xffcf4b],[[.109,.493,.482],[.148,.496,.488],[.199,.49,.481]])
    diamond(f,0xffcc50,0,.191,.466,.107,.144)
    diamond(f,0x00c9ea,0,.192,.481,.055,.088)
  })
  const scarf=hero?part(torso,'cape',[0,.393,-.272],f=>mantle(f,style)):null
  const legs=sides.map(s=>part(root,'boot',[s*.169,.51,0],f=>boot(f,style)))
  const arm=(s:number)=>part(torso,'shoulder',[s*.323,.382,0],f=>forelimb(f,s,style))
  const main=arm(1),off=arm(-1)
  const hand=part(main,'palm',[.117,-.258,.262])
  const labor=hero||farmer?laborRig(torso,head,legs,main,off,hand):null
  const blade=part(hand,'blade',[0,0,0],f=>armament(f,style))
  blade.scale.setScalar(hero?.91:.646)
  const shield=hero?part(off,'shield',[-.117,-.258,.262],f=>buckler(f,style)):null
  const bow=hero||archer?part(hand,'bow',[0,0,0],f=>recurve(f,hero)):null
  const tool=labor?part(off,'pick',[-.117,-.258,.262],pick):null
  const axe=labor?part(off,'axe',[-.117,-.258,.262],hatchet):null
  const flask=hero?part(hand,'flask',[0,.122,0],f=>{
    f.lathe([0x088686,0x29efbb,0xb26b2e],[[-.148,.063,.063],[-.031,.114,.114],[.082,.059,.059],[.136,.045,.045]])
  }):null
  return (p:Pose)=>{
    const {t,phase,move,wind,hit,hurt,down,shoot,gather,rest,drink,bowEquipped,alert,work,age}=p
    const ranged=hero?bowEquipped:archer
    const equipped=!farmer&&!p.cargo&&!p.job&&!gather&&!drink&&!rest
    const step=sin(phase)*move,breath=sin(t*3.1)
    const reach=work==='ore'||work==='wood'?0:gather
    const chop=gather*(1-cos(age*7.39))*.5
    const push=hit+.47*chop
    const carry=1-alert
    const twist=wind*.63-hit*.81+step*.163-shoot*.58
    torso.position.set(.038*step,.51+.012*breath-.073*wind+.049*step*step-.267*rest-.057*gather-.055*reach-.295*down,
      .166*push-.088*wind-.094*hurt-.28*down-.089*gather)
    torso.rotation.set(.117*move+.164*hit-.11*wind-.23*hurt+.192*gather+.192*chop+.271*reach-.101*rest-1.49*down,twist,.03*step+.214*hurt-.093*gather,'YXZ')
    head.rotation.set(-.261+.049*breath-.064*move-.28*drink+.11*rest+.31*gather,
      -.74*twist+.18*sin(t*1.615)*carry,.073*sin(t*2.51))
    if(scarf) scarf.rotation.set(.203+.085*sin(t*4)+.371*move,.162*sin(t*3.3)-.47*hit,.086*cos(t*4))
    for(let i=0;i<2;i++){
      const s=sides[i],leg=legs[i]
      leg.rotation.set(-s*.68*step-.074*s*push-.99*rest-1.37*down,.128*s,-.064*s)
      leg.position.y=.51-.093*step*step+.092*move*Math.max(0,s*cos(phase))-.229*rest-.343*down
      leg.position.z=s*.072*push
    }
    main.rotation.set(.104-.345*step-.69*wind-.694*hit-.718*shoot-1.37*drink-.71*(gather-chop)+.31*rest,
      .046+.7*wind-.241*hit-.709*shoot-.331*gather,.051+.462*wind-.288*drink+.21*rest)
    main.position.z=.211*shoot+.182*reach
    off.position.z=0
    off.rotation.set(.029+.471*step-.46*alert+.372*hit-.79*shoot-.97*(gather-chop)+.268*rest,
      .16*alert-.333*wind+.928*shoot+.22*gather,-.046-.285*rest)
    if(shield){
      shield.visible=!ranged&&equipped
      shield.rotation.set(.41*alert,-1.126+.687*alert,.173,'YXZ')
    }
    const pacifist=role==='trader'||role==='farmer'||role==='miner'||role==='wanderer'||role==='artisan'
    blade.visible=!ranged&&equipped&&!pacifist
    blade.rotation.set(1.035+.062*breath+.743*carry-.825*wind+1.27*hit+.287*step-.162*move,.339-.597*hit,.421-.62*wind,'YXZ')
    if(bow){
      bow.visible=ranged&&equipped
      bow.rotation.set(.588+.243*step,.293+.47*shoot,-.949+.467*shoot)
    }
    if(tool&&axe){
      tool.visible=work==='ore'
      axe.visible=work==='wood'
      tool.rotation.set(.392+.71*chop,-.14,.262)
      axe.rotation.copy(tool.rotation)
    }
    if(flask) flask.visible=!!drink
    labor?.(p)
  }
}
