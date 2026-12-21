import type { Group } from 'three'
import { part } from '../engine/actors/forge'
import type { Pose } from './cast'

const {sin,cos}=Math
const sides=[-1,1]

/** 同一副四足骨架。小鹿高颈、白斑与短尾，狼的重心压在前肢，向前探头扑咬。 */
export function wildlife(root:Group,deer:boolean) {
  const hide=deer?0xc4682d:0x566682, dark=deer?0x753723:0x2d324e
  const pale=deer?0xffedbf:0xbbcad5, foot=deer?0x3c292a:0x27263b
  const top=deer?.77:.62
  const body=part(root,'chest',[0,top,0],f=>{
    f.lathe([pale,hide,hide,dark],[
      [-.21,.14,.34],[-.135,.223,.485],[.08,.255,.525],[.205,.185,.38],[.231,.104,.33]])
    f.rock(hide,[0,.032,-.321],[.244,.245,.26])
    f.rock(hide,[0,.055,.32],[.268,.3,.265])
    if(deer) {
      f.spine(hide,[[0,.04,.31,.212],[0,.42,.48,.137],[0,.56,.49,.121]])
      f.spine(pale,[[0,-.043,.451,.093],[0,.146,.544,.101],[0,.411,.571,.057]])
      for(const s of sides) for(let i=0;i<7;i++)
        f.rock(pale,[s*(i%2?.216:.175),i%2?.135:.191,(i-4)*.087],[.037,.036,.041],5)
    } else {
      f.rock(pale,[0,.043,.445],[.216,.263,.204])
      for(const s of sides) for(let i=0;i<3;i++)
        f.spine([dark,hide],[[s*.119,.19,.376,.165],[s*.221,.13,.26-i*.062,.098],
          [s*(.36-i*.12),.111+i*.107,.112-i*.125,.002]],5)
    }
  })
  const tail=part(body,'tail',[0,.12,-.445],f=>{
    if(deer) f.spine(pale,[[0,0,0,.066],[0,.08,-.138,.109],[0,.19,-.213,.006]])
    else f.spine([dark,hide,pale],[[0,0,0,.083],[0,-.092,-.26,.125],[0,-.165,-.497,.156],[0,-.219,-.77,.006]])
  })
  const head=part(body,'head',deer?[0,.47,.49]:[0,.218,.464],f=>{
    const w=deer?.216:.269
    f.rock(hide,[0,.04,.063],[w,.217,.245],8)
    f.rock(pale,[0,-.055,.23],[.153,.119,.19])
    f.rock(hide,[0,.005,.216],[.151,.106,.171])
    f.rock(foot,[0,.003,.394],[.086,.061,.059])
    for(const s of sides) {
      f.spine([dark,hide],[[s*.123,.146,.073,.079],[s*w,.235,.053,.108],[s*(deer?.421:.266),.409,-.01,.002]],5)
      f.spine(0xbd7761,[[s*w,.231,.135,.047],[s*(deer?.359:.264),.348,.053,.002]],5)
      f.rock(foot,[s*w*.61,.076,.253],[.046,.064,.032])
      f.rock(deer?0xfff3df:0xffac32,[s*w*.6,.09,.277],[.021,.025,.021],5)
      if(deer) {
        f.spine(0xf9cf87,[[s*.086,.168,.012,.045],[s*.135,.394,-.084,.039],[s*.234,.503,-.119,.032],[s*.274,.631,-.117,.002]],5)
        f.spine(0xf9cf87,[[s*.135,.381,-.081,.035],[s*.152,.531,.031,.004]],5)
      } else {
        f.spine(pale,[[s*.15,0,.143,.116],[s*.247,-.033,.05,.081],[s*.356,-.085,-.083,.004]],5)
        f.spine(dark,[[s*.095,.088,.27,.026],[s*.206,.16,.217,.053],[s*.298,.193,.128,.004]],5)
        f.spine(0xfff9ce,[[s*.098,-.046,.349,.028],[s*.103,-.142,.339,.003]],5)
      }
    }
  })
  const legs=sides.flatMap(s=>sides.map(front=>{
    const leg=part(root,'leg',[s*.141,top,front*.319],f=>{
      const h=top, knee=front>0?.039:-.121
      f.spine([hide,dark,dark,foot],[[0,.073,0,.119],[0,-.26,.039,.09],[0,-h+.26,knee,.06],[0,-h+.107,0,.048],[0,-h+.022,.041,.077]],6)
      f.rock(foot,[0,-h+.055,.046],[.077,.06,.095],5)
    })
    return {leg,front,s}
  }))
  return ({t,phase,move,wind,hit,hurt,down}:Pose)=>{
    const graze=deer?(1-move)*Math.max(0,sin(t*1.72))**2:0
    body.position.y=top+.015*sin(t*4)+move*.056*cos(phase*2)-.106*wind-.375*down-.154*graze
    body.position.z=.225*hit-.117*wind-.122*hurt
    body.rotation.set(.17*wind-.209*hit+.52*graze,.077*move*sin(phase),1.52*down+.146*hurt)
    head.rotation.set(.193*hit-.37*wind+.412*graze-.103*move+.044*sin(t*4),.275*(1-move)*sin(t*1.99),.073*sin(t*2.6))
    tail.rotation.set(.135*sin(t*5)+.321*move,.35*sin(t*4+phase*.2),0)
    for(const {leg,s,front} of legs) {
      const swing=sin(phase)*s*front*move
      leg.rotation.x=swing*.64-.51*hit*front-1.37*down*front
      leg.position.y=top+.083*Math.max(0,cos(phase)*s*front)*move-.078*swing*swing-.53*down
    }
  }
}
