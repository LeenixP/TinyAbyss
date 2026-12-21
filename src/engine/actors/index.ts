import { Color, Group, Mesh, Quaternion, Vector3 } from 'three'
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
interface Accent { thrust?:boolean; recoil?:number; riposte?:number }
function frame(m:Motion,p:number,t:number,guard=0,accent?:Accent) {
  const attack=m==='attack', cast=m==='cast'
  const pace = m==='walk'?.54:m==='run'?1:0
  const stride = sin(t*(pace===1?13:8))
  const push = smooth((p-.24)/(IMPACT-.24))
  const release = 1-smooth((p-.56)/.44)
  const riposte = sin(PI*clamp(((accent?.riposte??1)-.065)/.31))
  const pulse = sin(PI*clamp(p))
  const impact = (attack||cast)?push*release:0
  return {
    t,cast,pace,impact,riposte,
    thrust:attack && accent?.thrust ? impact : 0,
    breathe:sin(t*3.4),
    step:stride*pace,
    bounce:pace*stride*stride,
    wind:(attack||cast)?smooth(p/.24)*(1-push):0,
    sweep:attack?smooth((p-.28)/.29)*(1-smooth((p-.6)/.4))*(accent?.thrust?.24:1):0,
    // guard：预警锁定期间叠加的举盾量，不打断主手正在进行的动作。
    block:Math.max(m==='block'?sin(PI*clamp(p))**.5:0,guard),
    hurt:m==='hit'||m==='knockback'?sin(PI*Math.sqrt(clamp(p)))*(m==='hit'?.69:1):.36*(accent?.recoil??0),
    dodge:m==='dodge'?pulse:0,
    die:m==='death'?smooth(p):0,
    cheer:m==='victory'?smooth(p/.32)*(1-smooth((p-.48)/.48)):0,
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
  const inverse=new Quaternion(), neutral=new Quaternion(), anchor=new Vector3()
  const up=new Vector3(0,1,0)
  const heft=boss?.66:1
  if(!boss && weapon==='hammer') mainHand.scale.setScalar(.47)
  return {
    sockets:{head,mainHand,offHand},
    animate({t,cast,breathe,step,bounce,pace,wind,impact,sweep,die,cheer,hurt,dodge,block,grow,thrust,riposte}:Frame) {
      const bob=.022*breathe+.106*bounce-.069*wind-.074*dodge-.031*hurt+.082*grow
      trunk.position.set(dodge*.248+side*.062*(wind-sweep),hip*(1+bob-.52*die-.054*block),(.266*impact+.115*thrust-.09*wind-.151*hurt-.264*dodge-.49*die)*hip)
      trunk.rotation.set(
        .166*pace+.169*impact-.113*wind+.216*dodge-.28*hurt-1.47*die,
        side*(wind*.698-sweep*.672-impact*.211+block*.413-.36*riposte+step*.216)*heft,
        .027*step+.312*dodge+.16*hurt+.103*die,'YXZ')
      head.rotation.set(-.279+.029*breathe-.116*pace-.103*wind-.194*cheer+.091*impact,
        -.63*trunk.rotation.y+.059*sin(t*1.73)+.31*cheer,-.049*sin(t*2.04)+.28*die)
      // 头发和围巾的节奏错开，让待机时的轮廓也有变化。
      if(tail) tail.rotation.set(.113+.089*sin(t*4)+.436*pace+.18*impact,.16*sin(t*3.3)-sweep*.49,.07*cos(t*4))
      left.rotation.set(step*.716-.176*impact+1.164*die, -.19,.103+dodge*.339)
      right.rotation.set(-step*.716+.259*impact+1.385*die,.19,-.103-dodge*.22)
      // 将固定的脚位换算到髋关节局部坐标，避免扭身时腿的支点也绕髋转。
      const plant = smooth((wind+impact+sweep+block)*1.3)*(1-pace)
      if(plant) inverse.copy(trunk.quaternion).invert()
      for(let sign=-1;sign<=1;sign+=2) {
        const leg=sign===-1?left:right
        const x=sign*(boss?.448:.16)
        leg.position.set(x,0,0)
        if(!plant) continue
        const stride=sign===side?impact:0
        anchor.set(x,hip+.075*sin(PI*stride),.15*stride).sub(trunk.position).applyQuaternion(inverse)
        leg.position.lerp(anchor,plant)
        leg.quaternion.slerp(neutral.setFromAxisAngle(up,sign*.19).premultiply(inverse),plant)
      }
      a.position.z=thrust*.175
      a.rotation.set(-.064+.056*breathe-.49*step*side-(boss?.86:.52)*wind-.694*impact-1.19*cheer-.22*thrust+.64*die,
        side*(.113+.669*wind-.364*sweep),side*(.039+wind*.61+grow*.66+.417*die))
      b.rotation.set(.052-.047*breathe+.462*step*side-.841*block-.52*riposte+.43*impact+.62*die-.44*grow,
        side*(.409*block-.324*wind-.52*riposte),-side*(.031+.562*die+.69*grow))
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

/** 进化挂件：只加在真实激活的职业进化上，沿现有武器与几何生长。 */
type Attachment = { group: Group; animate?: (clock: number) => void }

/** 天罚雷暴：沿骑士剑身抬高金色分叉剑脊，青色电弧内芯在两岔间分叉。 */
function judgmentFork(mainHand: Group, { colors: m }: Style) {
  const group = part(mainHand, 'evolution-judgment', [0, 0, 0], f => {
    // 中央剑脊顺着原有刀身向剑尖延伸，不替换刀身。
    f.spine([m.trim, 0xf6c968, 0xfff0b6], [[0, .82, .085, .034], [0, 1.08, .098, .046], [0, 1.32, .062, .032], [0, 1.5, .012, .002]], 5)
    // 两片分叉从剑脊向两侧张开，轮廓明显宽于原剑刃。
    for (const s of [-1, 1]) {
      f.spine([m.trim, 0xe9b654, 0xfff1bf], [
        [s * .035, .86, .04, .05], [s * .13, 1.06, .04, .06], [s * .245, 1.3, .025, .047],
        [s * .31, 1.52, .005, .028], [s * .29, 1.7, -.015, .002]
      ], 5)
      f.glow(() => f.spine([m.glow, 0xe8fcff], [
        [s * .11, 1.02, .086, .021], [s * .21, 1.26, .067, .017], [s * .28, 1.49, .035, .004]
      ], 4))
    }
    f.glow(() => f.spine([m.glow, 0xffffff], [[0, 1.01, .116, .019], [0, 1.39, .072, .004]], 4))
    // 护手中央加一枚小雷纹，静态待机也能与普通剑区分。
    f.glow(() => f.rock(0xffe7a4, [0, .18, .135], [.062, .075, .026], 5))
    f.glow(() => f.rock(m.glow, [0, .18, .158], [.032, .042, .018], 5))
  })
  return group
}

/** 霜华新星：星杖顶端悬浮冰环，环上四枚冰棱随呼吸缓慢绕杖旋转。 */
function frostHalo(mainHand: Group, { colors: m }: Style) {
  const baseY = 1.18
  const ring = part(mainHand, 'evolution-frostnova', [0, baseY, 0], f => {
    const circle = (radius: number, y: number, tube: number, segments = 20) => {
      const pts: [number, number, number, number][] = []
      for (let i = 0; i <= segments; i++) {
        const a = i / segments * Math.PI * 2
        pts.push([Math.cos(a) * radius, y, Math.sin(a) * radius, tube])
      }
      return pts
    }
    f.spine([0x8bdcf7, 0xe4faff, 0xa9ebff, 0xf4feff], circle(.42, 0, .04), 5)
    f.glow(() => f.spine([m.glow, 0xf2feff], circle(.35, .03, .017, 18), 4))
    // 四枚冰棱朝上，交错放四枚低矮冰晶，低画质下轮廓仍有起伏。
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4 * 0
      const x = Math.cos(a) * .42, z = Math.sin(a) * .42
      f.spine([0x74d2f2, 0xd8f8ff, 0xffffff], [
        [x, -.02, z, .07], [x * 1.1, .13, z * 1.1, .056], [x * 1.03, .3, z * 1.03, .03], [x * .96, .48, z * .96, .002]
      ], 5)
      f.glow(() => f.spine([0xc7f6ff, 0xffffff], [[x * 1.03, .08, z * 1.03, .02], [x * .97, .31, z * .97, .004]], 4))
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4
      const x = Math.cos(a) * .42, z = Math.sin(a) * .42
      f.spine([0x9fe4fa, 0xe9fbff], [[x, -.08, z, .045], [x * 1.16, -.2, z * 1.16, .022], [x * 1.24, -.28, z * 1.24, .002]], 5)
    }
  })
  ring.rotation.order = 'YXZ'
  ring.rotation.x = .13
  return {
    group: ring,
    animate(clock: number) {
      ring.position.y = baseY + Math.sin(clock * 2.2) * .05
      ring.rotation.y = clock * .9
    }
  }
}

function buildAttachment(id: string, style: Style, sockets: { mainHand: Group; offHand: Group }): Attachment | null {
  if (id === 'judgment') return { group: judgmentFork(sockets.mainHand, style) }
  if (id === 'frostnova') return frostHalo(sockets.mainHand, style)
  return null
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
  const attachments=new Map<string,Attachment>()
  const clearAttachment=(group:Group)=>{
    group.removeFromParent()
    group.traverse(obj=>{
      if(obj instanceof Mesh){
        obj.geometry.dispose()
        obj.material.dispose()
      }
    })
    group.clear()
  }
  /** 按激活的进化差异增删挂件：已有不重复建，失去的立刻释放；未知 ID 忽略。 */
  const syncEvolution=(ids:Iterable<string>)=>{
    const desired=new Set(ids)
    const added:string[]=[],removed:string[]=[]
    for(const [id,item] of [...attachments]){
      if(desired.has(id))continue
      clearAttachment(item.group)
      attachments.delete(id)
      removed.push(id)
    }
    for(const part of desired){
      if(attachments.has(part))continue
      const item=buildAttachment(part,style,rig.sockets)
      if(!item)continue
      attachments.set(part,item)
      added.push(part)
    }
    return {added,removed,active:[...attachments.keys()]}
  }
  const pose=(motion:Motion,progress:number,seconds:number,guard=0,accent?:Accent)=>{
    const clock=motion==='death'?clamp(progress):seconds
    rig.animate(frame(motion,progress,clock,guard,accent))
    for(const item of attachments.values())item.animate?.(clock)
  }
  pose('idle',0,0)
  return {
    root,height,pose,sockets:rig.sockets,syncEvolution,parts:()=>[...attachments.keys()],
    dispose(){
      attachments.clear()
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
