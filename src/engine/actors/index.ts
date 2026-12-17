import { Color, Group, Mesh } from 'three'
import { IMPACT, type ModelId, type Motion } from '../../contracts/visual'
import { part } from './forge'
import { costume, type ActorOptions, type Style } from './style'
import { armament, buckler } from './equipment'
import { portrait, coat, boot, forelimb, mantle } from './traveller'
import { furnace, infernal, gauntlet, greave } from './warden'
export type { ActorOptions }

const {sin,cos,PI} = Math
const clamp = (v:number)=>Math.min(1,Math.max(0,v))
function smooth(v:number) {
  const a=clamp(v)
  return a*a*(3-2*a)
}

/** 单次动作由模拟进度采样，不依赖帧率。预备、命中、随动和回收共用一条时间轴。 */
function frame(m:Motion,p:number,t:number) {
  const attack=m==='attack', cast=m==='cast'
  const pace = m==='walk'?.54:m==='run'?1:0
  const stride = sin(t*(pace===1?13:8))
  const push = smooth((p-.24)/(IMPACT-.24))
  const pulse = sin(PI*clamp(p))
  const impact = (attack||cast)?push*(1-smooth((p-IMPACT)/.55)):0
  return {
    t,cast,pace,impact,
    breathe:sin(t*3.4),
    step:stride*pace,
    bounce:pace*stride*stride,
    wind:(attack||cast)?smooth(p/.24)*(1-push):0,
    sweep:attack?smooth((p-.3)/.32)*(1-smooth((p-.62)/.38)):0,
    block:m==='block'?sin(PI*clamp(p))**.5:0,
    hurt:m==='hit'||m==='knockback'?sin(PI*Math.sqrt(clamp(p)))*(m==='hit'?.69:1):0,
    dodge:m==='dodge'?pulse:0,
    die:m==='death'?smooth(p):0,
    cheer:m==='victory'?(.82+.18*sin(t*6)):0,
    grow:m==='grow'?pulse:0
  }
}
type Frame = ReturnType<typeof frame>

function jelly(group:Group,{colors:c,spikes}:Style) {
  const darker = new Color(c.body).multiplyScalar(.47).getHex()
  const lighter = new Color(c.body).lerp(new Color(c.glow),.26).getHex()
  const head=part(group,'dome',[0,0,0],f=>{
    f.lathe([darker,c.body,c.body,c.body,lighter],[
      [.054,.62,.51],[.182,.62,.545],[.32,.571,.522],[.654,.465,.416,.019,-.018],
      [.858,.332,.314,.051,-.067],[.952,.13,.118,.076,-.093]],10)
    for(const s of [-1,1]) {
      f.turn([s*.201,.483,.42],[-.257,s*.419,s*.22],()=>{
        f.plate(0x143330,[[-.091,.143],[.09,.153],[.09,-.115],[0,-.156],[-.091,-.115]],.022,.071)
        f.glow(()=>f.rock(c.glow,[0,0,.03],[.045,.105,.016],6))
      })
      if(spikes) f.spine([darker,c.glow],[[s*.288,.619,-.047,.183],
        [s*.449,.86,-.071,.093],[s*.409,1.097,-.204,.005]],5)
    }
    f.rock(0xeaffdb,[-.149,.809,.252],[.091,.066,.05],5)
    f.rock(0xd2ffb5,[-.254,.731,.243],[.037,.034,.024],5)
  })
  const base=part(group,'puddle',[0,0,0],f=>{
    f.lathe([darker,lighter,c.body],[[.007,.647,.631],[.046,.744,.68],[.099,.728,.626],[.152,.542,.486]],11)
    for(const i of [-1,1]) {
      f.rock(lighter,[i*.562,.063,i*.211],[.284,.08,.239])
      f.rock(c.body,[i*.819,.037,i*.436],[.098,.038,.117])
    }
  })
  const mainHand=part(head,'bud',[.591,.167,-.022],f=>f.rock(c.body,[0,0,0],[.114,.141,.109]))
  const offHand=part(head,'drop',[-.643,.181,-.184],f=>f.rock(lighter,[0,0,0],[.081,.081,.071]))
  return {
    sockets:{head,mainHand,offHand},
    animate({t,wind,impact,hurt,pace,die,dodge,breathe,block,grow,cheer}:Frame) {
      const hop = Math.max(0,sin(t*9))*pace+cheer*Math.abs(sin(t*6))
      const squeeze = wind*.39+hurt*.32+block*.16+.053*breathe
      const w=1+.58*squeeze+die*.42
      head.scale.set(w, (1-squeeze+impact*.26+hop*.14+grow*.28)*(1-die*.97),w)
      head.position.set(.053*cos(t*3)-dodge*.32,.33*hop+impact*.19,impact*.38-hurt*.11)
      head.rotation.x=impact*.37-hurt*.18
      mainHand.position.y=.227+.094*sin(t*6)
      offHand.position.y=.313+.143*cos(t*5)
      base.scale.setScalar(1+squeeze*.24+die*.31-hop*.146)
    }
  }
}

function biped(group:Group,style:Style,boss:boolean) {
  const {weapon,shield,cape}=style
  // 常见对阵朝向下，骷髅反手持剑，剑刃避开身体剪影。
  const side=boss || style.face==='skull'?-1:1
  const hip=boss?1.09:.51
  const trunk=part(group,'hips',[0,hip,0],f=>(boss?furnace:coat)(f,style))
  const head=part(trunk,'head',boss?[0,1.47,.632]:[0,.87,.043],f=>(boss?infernal:portrait)(f,style))
  const tail=cape&&!boss?part(trunk,'cape',[0,.4,-.193],f=>mantle(f,style)):null
  const leg=(s:number)=>part(trunk,'leg',[s*(boss?.448:.16),0,0],f=>boss?greave(f,s,style):boot(f,style))
  const arm=(s:number)=>part(trunk,'shoulder',[s*(boss?1.03:.323),boss?1.122:.382,0],
    f=>(boss?gauntlet:forelimb)(f,s,style))
  const hand=(parent:Group,s:number)=>part(parent,s===side?'weapon':'shield',
    boss?[s*.338,-.911,.738]:[s*.117,-.258,.262],f=>{
      if(s===side) armament(f,style)
      else if(shield) buckler(f,style)
    })
  const a=arm(side), b=arm(-side)
  const mainHand=hand(a,side),offHand=hand(b,-side)
  const left=leg(-1),right=leg(1)
  const heft=boss?.66:1
  if(!boss && weapon==='hammer') mainHand.scale.setScalar(.47)
  return {
    sockets:{head,mainHand,offHand},
    animate({t,cast,breathe,step,bounce,pace,wind,impact,sweep,die,cheer,hurt,dodge,block,grow}:Frame) {
      const bob=.022*breathe+.106*bounce-.069*wind-.074*dodge-.031*hurt+.082*grow
      trunk.position.set(dodge*.248,hip*(1+bob-.52*die),(.266*impact-.151*hurt-.264*dodge-.49*die)*hip)
      trunk.rotation.set(
        .166*pace+.169*impact-.113*wind+.216*dodge-.28*hurt-1.47*die,
        side*(wind*.548-sweep*.672-impact*.211+block*.513+step*.216)*heft,
        .027*step+.312*dodge+.16*hurt+.103*die,'YXZ')
      head.rotation.set(-.279+.029*breathe-.116*pace-.103*wind-.194*cheer+.091*impact,
        -.52*trunk.rotation.y+.059*sin(t*1.73),-.049*sin(t*2.04)+.28*die)
      // 头发和围巾的节奏错开，让待机时的轮廓也有变化。
      if(tail) tail.rotation.set(.113+.089*sin(t*4)+.436*pace+.18*impact,.16*sin(t*3.3)-sweep*.49,.07*cos(t*4))
      left.rotation.set(step*.716-.176*impact+1.164*die, -.19,.103+dodge*.339)
      right.rotation.set(-step*.716+.259*impact+1.385*die,.19,-.103-dodge*.22)
      a.rotation.set(-.064+.056*breathe-.49*step*side-.404*wind-.694*impact-1.73*cheer+.64*die,
        side*(.113+.669*wind-.364*sweep),side*(.039+wind*.61+grow*.66+.417*die))
      b.rotation.set(.052-.047*breathe+.462*step*side-.841*block+.43*impact+.62*die-.44*grow,
        side*(.409*block-.324*wind),-side*(.031+.562*die+.69*grow))
      if(weapon==='hammer') {
        mainHand.rotation.set(1.71-1.799*wind+1.384*impact+.036*breathe,side*(.067-.349*sweep-.119*impact),-side*.173,'YXZ')
      } else {
        const angle=weapon==='staff'?.245:.793
        mainHand.rotation.set(angle+.061*breathe-.694*wind+(cast?.909:1.174)*impact+.642*sweep+.83*cheer,
          side*(-.332+wind*.19-.46*sweep+.401*impact),side*(-.323-.217*wind+.448*sweep),'YXZ')
      }
      offHand.rotation.set(.104+.704*block,-side*(.921-.731*block),side*(.166+.131*block),'YXZ')
    }
  }
}

/** 冰晶守卫：复用锻王头骨挂点，在头顶与两侧叠加冰晶王冠。 */
function crystals(head:Group,{colors:m}:Style) {
  part(head,'crystal',[0,.24,-.03],f=>{
    f.spine([m.armor,0xc9f6ff,m.glow],[[0,.08,0,.13],[0,.6,-.04,.1],[0,1.02,-.14,.004]],5)
    for(const s of [-1,1]) {
      f.spine([m.armor,0xd9fbff,m.glow],[[s*.2,.06,-.05,.11],[s*.42,.42,-.12,.075],[s*.54,.72,-.27,.004]],5)
      f.spine([m.armor,m.glow],[[s*.42,-.06,.04,.09],[s*.68,.22,-.02,.058],[s*.8,.44,-.13,.003]],5)
    }
    f.glow(()=>f.rock(0xd9fbff,[0,.2,.35],[.08,.17,.055],5))
  })
}

export function createActor(id: ModelId, options:ActorOptions={}) {
  const style=costume(id,options)
  const root=new Group()
  root.name=id
  const group=part(root,'rig',[0,0,0])
  group.scale.setScalar(style.scale*(id==='skeleton'?.855:1))
  const rig=id==='slime'?jelly(group,style):biped(group,style,id==='boss')
  if(style.crystal&&id==='boss') crystals(rig.sockets.head,style)
  const height=({hero:1.95,skeleton:1.67,slime:1.02,boss:3.8})[id]*style.scale
  const pose=(motion:Motion,progress:number,seconds:number)=>{
    const clock=motion==='death'?clamp(progress):seconds
    rig.animate(frame(motion,progress,clock))
  }
  pose('idle',0,0)
  return {
    root,height,pose,sockets:rig.sockets,
    dispose(){
      root.removeFromParent()
      group.traverse(obj=>{
        if(obj instanceof Mesh){
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      root.clear()
    }
  }
}
