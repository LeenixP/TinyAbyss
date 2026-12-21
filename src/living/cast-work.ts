import type { Group } from 'three'
import { part } from '../engine/actors/forge'
import type { Pose } from './cast'

const {sin,cos,PI}=Math
const smooth=(t:number)=>{const v=Math.min(1,Math.max(0,t));return v*v*(3-2*v)}
const iron=0x405469,edge=0xb8ecff,honey=0xf0ab44,wood=0x844423

/** 每个工具由掌心带动。搬运物横跨双手，按放下的深度前移，不能跟着步态翻转。 */
export function laborRig(torso:Group,head:Group,legs:Group[],main:Group,off:Group,hand:Group){
  const hammer=part(hand,'mallet',[0,0,0],f=>{
    f.spine([wood,honey,wood],[[0,-.161,0,.046],[0,.043,0,.042],[0,.112,0,.054],[0,.654,0,.047]])
    f.spine([edge,iron,honey,iron,edge],[[0,.559,-.224,.109],[0,.559,-.174,.119],
      [0,.559,-.057,.123],[0,.559,.057,.123],[0,.559,.204,.119],[0,.559,.216,.111]],6)
  })
  const hoe=part(hand,'hoe',[0,0,0],f=>{
    f.spine(wood,[[0,-.289,0,.048],[0,.78,0,.039]])
    f.plate(iron,[[-.151,.659],[.151,.659],[.131,.774],[-.131,.774]],.137,.197)
    f.plate(edge,[[-.128,.529],[.128,.529],[.149,.742],[-.149,.742]],.198,.086)
  })
  const sickle=part(hand,'sickle',[0,0,0],f=>{
    f.spine([wood,honey],[[0,-.165,0,.048],[0,.273,0,.051],[0,.349,0,.064]])
    f.spine([iron,edge,edge,edge],[[0,.315,0,.039],[0,.568,.069,.076],[0,.662,.226,.066],[0,.603,.381,.044],[0,.516,.48,.003]],5)
  })
  const loaf=part(hand,'bread',[0,.083,0],f=>{
    f.rock(0xb35426,[0,0,0],[.116,.147,.109])
    f.rock(0xffc062,[0,.061,.03],[.136,.108,.098])
    for(const s of [-1,1]) f.rock(0xffedaa,[s*.045,.15,.049],[.011,.022,.035])
  })
  const cargo=part(torso,'delivery',[0,.346,.461])
  const logs=part(cargo,'logs',[0,0,0],f=>{
    for(const j of [-1,0,1]){
      const y=j?0:.22,z=j*.113
      f.spine([0xffcd73,wood,honey,wood,honey,wood,0xffcd73],[
        [-.728,y,z,.106],[-.711,y,z,.13],[-.37,y,z,.13],[-.311,y,z,.13],
        [.311,y,z,.13],[.37,y,z,.13],[.711,y,z,.13],[.728,y,z,.106]],7)
    }
  })
  const basket=part(cargo,'basket',[0,0,0],f=>{
    f.lathe([wood,0xb07432,wood],[
      [-.102,.41,.186],[-.062,.469,.211],[.118,.504,.22],[.191,.512,.227]],8)
  })
  const stone=part(cargo,'ore',[0,0,0],f=>{
    for(const s of [-1,0,1])f.rock(s?0x5a768d:0x70d5ed,[s*.243,s?.166:.202,0],[.183,s?.153:.226,.154],5)
  })
  const greens=part(cargo,'food',[0,0,0],f=>{
    for(const i of [-1,0,1]){
      const x=.239*i
      f.spine(0x8aca3c,[[x,.161,0,.104],[x+.073,.42,.128,.001]],5)
      f.rock(i?0xef5927:0xffc445,[x,.217,.037],[.142,.129,.14],5)
    }
  })
  const chips=part(torso,'work-chips',[0,0,0],f=>f.glow(()=>{
    for(let i=0;i<6;i++){
      const a=PI*i/3,r=.157+.052*(i%2)
      f.spine(i%2?0xffdf75:0xfff6b1,[[r*cos(a),i*.049,r*sin(a),.046],
        [2*r*cos(a),i*.086,2*r*sin(a),.005]],4)
    }
  }))

  return ({job,cargo:load,age,phase,move,t,forge}:Pose)=>{
    const build=job==='build'||job==='craft',till=job==='clear'||job==='sow'
    const harvest=job==='harvest',drop=job==='drop',eat=job==='eat'
    hammer.visible=build
    hoe.visible=till
    sickle.visible=harvest
    loaf.visible=eat
    logs.visible=load==='wood'||load==='mixed'
    basket.visible=load==='ore'||load==='food'
    stone.visible=load==='ore'||load==='mixed'
    stone.position.y=load==='mixed'?.224:0
    greens.visible=load==='food'
    chips.visible=false
    if(load||drop){
      const bend=drop?smooth(age/.63):0
      const step=sin(phase)*move
      torso.position.y-=.049+.192*bend
      torso.rotation.set(-.105+.612*bend,.081*step,.047*step)
      head.rotation.x+=.151+.45*bend
      main.position.z=off.position.z=.055+.128*bend
      main.rotation.set(-.41+.494*bend,-.258,-.059)
      off.rotation.set(-.41+.494*bend,.258,.059)
      cargo.position.set(0,.388-.189*bend,.491+.163*bend)
      cargo.rotation.x=-torso.rotation.x
      return
    }
    if(build||till||harvest){
      const cycle=age%(build?.841:1.171)/(build?.841:1.171)
      // 先蓄力，短促下击，留出木槌回弹和身体回正的时间。
      const lift=smooth(cycle/.292)*(1-smooth((cycle-.292)/.231))
      const impact=smooth((cycle-.308)/.186)*(1-smooth((cycle-.535)/.463))
      const lean=job==='craft'?(forge?.286:.133):till?.554:.393
      torso.position.y-=.061*impact
      torso.position.z+=impact*.137
      torso.rotation.set(.087-.191*lift+lean*impact,.214*lift-.239*impact,.12*lift-.096*impact)
      head.rotation.set(.049+.092*lift,.129*impact,.072*lift)
      const sway=harvest?.987*lift-.992*impact:0
      main.position.z=.138*impact
      main.rotation.set(-.369-1.07*lift+.361*impact,-.233-.289*impact+sway,.156+.54*lift)
      off.rotation.set(-.577+.256*lift-.213*impact,.452,-.337)
      const tool=build?hammer:till?hoe:sickle
      tool.rotation.set(1.035-.321*lift+(job==='craft'?.015:.294)*impact,-.18,-.078+.286*lift)
      for(let i=0;i<legs.length;i++){
        const s=i===0?-1:1
        legs[i].position.z=s*.116
        legs[i].rotation.x=-s*.159
      }
      const dust=(cycle-.459)/.432
      if(dust>0&&dust<1){
        chips.visible=true
        chips.position.set(-.316,job==='craft'?(forge?.396:.611):.071,.904)
        chips.scale.setScalar(Math.sin(PI*dust))
      }
    }else if(job==='sleep'){
      const doze=smooth(age/.68)
      head.rotation.set(.352*doze+.064*sin(t*2.55),.055,.267*doze)
      torso.rotation.x=.188*doze
      main.rotation.set(-.427,-.88,-.327)
      off.rotation.set(-.449,.824,.263)
    }else if(eat||job==='pray'||job==='talk'){
      const bite=(1-cos(age*5.117))*.5
      if(eat){
        main.rotation.set(-.396-1.055*bite,-.634,-.53)
        head.rotation.x+=.335*bite
      }else if(job==='pray'){
        const dip=(1-cos(age*2.241))*.5
        head.rotation.x=.14+.436*dip
        torso.rotation.x=.148+.26*dip
        torso.position.y-=.089
        main.rotation.set(-.853,-1.117,-.221)
        off.rotation.set(-.853,1.117,.221)
      }else{
        main.rotation.set(-.762-.376*bite,-.167,.572+.318*bite)
        head.rotation.set(-.087+.143*sin(age*6),.263*sin(t*2),-.064)
      }
    }
  }
}
