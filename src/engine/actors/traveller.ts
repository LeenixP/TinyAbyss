import { Color } from 'three'
import {diamond} from './equipment'
import type {Forge} from './forge'
import type {Style} from './style'

const sides = [-1,1]
const ink = 0x211829
const shade=(hex:number,k:number)=>new Color(hex).multiplyScalar(k).getHex()

function haircut(f: Forge, {hair,colors:m}: Style) {
  if(hair==='none') return
  const root=shade(m.hair,.48),sun=shade(m.hair,1.98)
  f.lathe([root,m.hair,m.hair,sun],[
    [-.211,.38,.254,0,-.154],[.037,.473,.39,0,-.084],
    [.24,.479,.45,0,-.04],[.411,.35,.33,-.058,-.061],[.47,.17,.15,-.035,-.085]])
  for(const s of sides) {
    f.spine([m.hair,root],[[s*.348,.209,.12,.145],[s*.382,.048,.15,.104],[s*.34,-.154,.16,.005]],5)
    f.spine([root,m.hair],[[s*.293,.12,-.11,.19],[s*.397,.024,-.208,.121],[s*.531,-.053,-.291,.007]],5)
  }
  // 非对称前额、鬓角、后脑三层发束。
  f.spine([sun,m.hair],[[.122,.329,.191,.161],[.192,.199,.307,.135],[.34,.002,.326,.005]],5)
  f.spine(m.hair,[[.054,.276,.249,.168],[-.083,.17,.365,.125],[-.258,-.003,.349,.006]],5)
  f.spine([sun,m.hair],[[-.102,.322,.172,.169],[-.301,.165,.264,.127],[-.429,.01,.253,.005]],5)
  if(hair==='crop') return
  f.spine([m.hair,sun],[[.183,.284,-.013,.183],[.113,.434,-.114,.114],[-.021,.572,-.293,.006]],5)
  f.spine([m.hair,sun],[[-.144,.244,-.037,.228],[-.241,.38,-.165,.168],[-.466,.47,-.329,.005]],5)
  for(const s of sides) {
    f.spine([sun,m.hair],[[s*.242,.21,-.085,.206],[s*.435,.24,-.187,.127],
      [s*.599,.243,-.408,.005]],5)
    f.spine([m.hair,root],[[s*.142,.219,-.237,.215],[s*.23,.14,-.416,.162],[s*.32,.067,-.584,.004]],5)
  }
}

function skull(f:Forge,{colors:m}:Style) {
  f.lathe(m.skin,[[-.185,.323,.31],[.046,.473,.397],[.267,.438,.383],
    [.409,.331,.292],[.455,.18,.151]])
  f.lathe(m.skin,[[-.343,.252,.258,0,.052],[-.275,.29,.278,0,.052]])
  f.plate(ink,[[-.245,-.28],[.245,-.28],[.281,-.136],[-.281,-.136]],.281,.141)
  for(const s of sides) {
    f.turn([s*.188,.003,.353],[0,s*.225,s*.23],()=>{
      f.plate(ink,[[-.131,-.052],[-.041,-.124],[.1,-.081],[.133,.078],[-.135,.062]],.021,.103)
      f.glow(()=>{
        diamond(f,m.glow,0,-.01,.032,.051,.07)
        diamond(f,0xffeda3,0,-.01,.037,.021,.042)
      })
    })
    for(let i=0;i<2;i++) f.rock(m.skin,[s*(.05+.104*i),-.192,.269],[.05,.059,.056],5)
    f.rock(m.skin,[s*.103,-.255,.26],[.051,.046,.057],5)
  }
  f.plate(ink,[[0,-.037],[.056,-.149],[-.056,-.149]],.358,.084)
}

export function portrait(f:Forge,style:Style) {
  const {face,helmet,colors:m}=style
  if(face==='skull') skull(f,style)
  else {
    f.lathe(m.skin,[[-.327,.229,.267,0,.041],[-.209,.372,.353,0,.016],
      [.092,.415,.383],[.251,.36,.343],[.312,.24,.238]])
    for(const s of sides) {
      f.rock(m.skin,[s*.39,-.103,.001],[.08,.094,.083])
      f.turn([s*.155,-.052,.357],[0,s*.184,0],()=>{
        f.rock(ink,[0,0,0],[.047,.092,.028],6)
        f.rock(0xfff9d5,[-.011,.045,.023],[.012,.013,.008],5)
        f.plate(shade(m.hair,.4),[[-s*.074,.083],[s*.07,.139],[s*.083,.168],[-s*.071,.127]],.024,.062)
        f.rock(0xe88862,[s*.058,-.104,-.006],[.05,.019,.012],5)
      })
    }
  }
  if(helmet==='none') return haircut(f,style)
  f.lathe([m.trim,m.armor,0xe1edfd],[[.128,.514,.472],[.174,.514,.472],[.374,.456,.411],[.51,.184,.175]])
  for(const s of sides) {
    f.rock(m.armor,[s*.398,-.039,.022],[.094,.247,.223])
    if(helmet==='horned') f.spine([m.trim,0xffecb1],[[s*.362,.262,0,.138],[s*.574,.277,0,.094],[s*.653,.535,0,.003]])
  }
  diamond(f,m.trim,0,.256,.446,.082,.174)
}

export function coat(f:Forge,{armor,accessory,colors:m}:Style) {
  if(armor==='bone') {
    f.lathe(m.skin,[[-.084,.19,.139],[.024,.251,.161],[.075,.185,.113]])
    f.spine(m.skin,[[0,0,-.07,.062],[0,.624,-.07,.073]])
    for(let i=0;i<3;i++) for(const s of sides) {
      const y=.16+.11*i, w=.154+.043*i
      f.spine(m.skin,[[0,y+.041,-.109,.043],[s*w,y+.003,0,.041],[s*w*.74,y,.125,.045],
        [s*.036,y+.039,.158,.039]],5)
    }
    f.lathe(m.cloth,[[.43,.224,.188],[.529,.25,.213]])
    return
  }
  const plate=armor==='plate'
  f.lathe([m.body,m.leather,plate?m.armor:m.body,m.body],[
    [-.153,.317,.247],[.009,.255,.198],[.124,.257,.211],
    [.338,.343,.243],[.457,.277,.211]])
  diamond(f,m.trim,0,.069,.21,.101,.083)
  diamond(f,m.leather,0,.069,.226,.05,.036)
  f.spine(m.leather,[[-.215,.4,.138,.048],[0,.264,.23,.046],[.163,.134,.172,.044]],5)
  f.lathe(m.cloth,[[.362,.26,.248],[.464,.388,.333],[.593,.342,.278]])
  f.turn([0,.459,.003],[.101,0,-.193],()=>f.lathe(shade(m.cloth,1.28),[
    [-.031,.336,.312],[.028,.414,.341],[.098,.323,.265]]))
  if(accessory==='sun') {
    f.rock(m.trim,[.19,.401,.262],[.081,.079,.037],8)
    diamond(f,0xffffbd,.19,.399,.299,.037,.059)
  }
  if(accessory==='gem') {
    diamond(f,m.trim,0,.387,.338,.098,.139)
    f.glow(()=>diamond(f,m.glow,0,.387,.35,.071,.102))
  }
}

export function mantle(f:Forge,{colors:m}:Style) {
  // 倾斜的下摆和背部暗褶，避开双腿。
  f.lathe([shade(m.cloth,1.28),m.cloth,m.cloth],[
    [-.594,.435,.09,-.109,-.447],[-.534,.451,.103,-.098,-.403],
    [-.191,.353,.119,-.039,-.193],[.016,.288,.131]])
  for(const s of sides) f.spine(shade(m.cloth,.68),[[s*.124,0,-.053,.064],
    [s*.185-.041,-.279,-.323,.064],[s*.283-.089,-.574,-.486,.003]],5)
  f.spine([m.cloth,shade(m.cloth,1.34)],[[-.109,.051,-.027,.123],[-.272,.046,-.329,.125],
    [-.486,.14,-.664,.098],[-.488,.032,-.977,.007]],5)
}

export function forelimb(f:Forge,s:number,{armor,colors:m}:Style) {
  if(armor==='bone') {
    f.spine(m.skin,[[0,0,0,.066],[s*.132,-.21,.031,.047],[s*.117,-.258,.247,.041]])
    f.rock(m.skin,[s*.132,-.21,.031],[.067,.069,.061],5)
  } else {
    f.rock(m.body,[s*.046,-.107,.041],[.129,.165,.128])
    f.spine([m.trim,m.leather,m.trim],[[s*.091,-.201,.055,.109],[s*.099,-.209,.098,.118],
      [s*.114,-.25,.213,.108],[s*.117,-.258,.235,.11]])
    f.lathe([m.trim,armor==='plate'?m.armor:m.body],[
      [-.083,.197,.179,s*.038],[-.04,.206,.188,s*.022],[.102,.159,.157],[.136,.083,.085]])
  }
  f.rock(armor==='bone'?m.skin:m.leather,[s*.117,-.258,.262],[.104,.109,.119])
}

export function boot(f:Forge,{armor,colors:m}:Style) {
  if(armor==='bone') {
    f.spine(m.skin,[[0,0,0,.073],[0,-.235,.037,.059],[0,-.425,.004,.053]])
    f.rock(m.skin,[0,-.235,.038],[.083,.079,.085])
    f.rock(m.skin,[0,-.45,.044],[.106,.06,.152])
    return
  }
  f.lathe([m.leather,m.trim,m.body],[[-.401,.123,.125],[-.26,.15,.141],[-.212,.148,.137],[0,.131,.129]])
  f.lathe([0x281f2b,m.leather,m.leather],[
    [-.51,.151,.213,0,.063],[-.455,.157,.216,0,.064],[-.392,.151,.184,0,.051],[-.354,.119,.124]])
}
