import type { Group } from 'three'
import { part } from '../engine/actors/forge'
import { costume } from '../engine/actors/style'
import { boot, coat, forelimb, portrait } from '../engine/actors/traveller'
import { dist, height, type Land } from './map'
import type { World } from './adventure'

/** 绮罗戴一顶宽边草帽。丝卷随收货、售罄和丢货出现或消失。 */
export function merchantFigure(root:Group,l:Land){
  const amber=0xffc34f,teal=0x087678,ink=0x45253c
  const style=costume('hero',{hair:'crop',armor:'mail',accessory:'gem',
    colors:{hair:ink,cloth:0xe76522,trim:amber,body:teal,glow:0x94ffda}})
  const base=part(root,'merchant',[0,0,0])
  base.scale.setScalar(.91)
  const body=part(base,'chest',[0,.51,0],f=>{
    coat(f,style)
    f.lathe([amber,teal],[[-.195,.393,.327],[-.148,.394,.329],[.052,.258,.224]])
    f.lathe([0x7e422b,0xbf6635,0x87492f],[[-.06,.297,.215,0,-.393],[.033,.364,.215,0,-.394],
      [.29,.372,.219,0,-.395],[.334,.383,.228,0,-.395]])
  })
  const load=part(body,'cargo',[0,.37,-.427],f=>{
    for(const j of [-1,0,1]){
      const x=j*.244
      f.lathe([j?0x67d4b3:0xff816e,amber,0xffe198],[[0,.119,.119,x],[.164,.119,.119,x],
        [.198,.128,.128,x],[.239,.121,.121,x]])
    }
  })
  const head=part(body,'bonnet',[0,.88,.051],f=>{
    portrait(f,style)
    f.lathe([0x95502b,amber,0xeba441,teal,0xffde83,0xf7881c],[
      [.174,.72,.679],[.218,.75,.71],[.246,.746,.709],[.383,.413,.411],
      [.471,.369,.365],[.622,.13,.117],[.654,.039,.039]
    ],12)
    for(const side of [-1,1]){
      f.rock(amber,[side*.422,-.165,.148],[.057,.088,.049],5)
      f.spine(ink,[[side*.343,-.117,.026,.096],[side*.372,-.354,.097,.104],[side*.321,-.519,.22,.054]])
    }
    f.spine(0xef5632,[[.278,.456,.268,.08],[.496,.599,.162,.099],[.629,.847,-.021,.014]])
  })
  const legs=[-1,1].map(i=>part(base,'boot',[i*.157,.51,0],f=>boot(f,style)))
  const arms=[-1,1].map(i=>part(body,'arm',[i*.33,.38,0],f=>forelimb(f,i,style)))
  const lamp=part(arms[0],'handlamp',[-.117,-.258,.262],f=>{
    f.spine(ink,[[0,0,0,.028],[0,-.192,0,.028]])
    f.lathe([ink,amber],[[-.171,.142,.142],[-.132,.153,.153],[-.092,.077,.077]])
    f.lathe(ink,[[-.412,.127,.127],[-.368,.146,.146]])
    f.glow(()=>f.lathe(0xffe7a5,[[-.368,.112,.112],[-.265,.151,.151],[-.169,.11,.11]]))
  })
  let phase=0,last=-1
  return (w:World)=>{
    const s=w.society,m=s.merchant,t=w.time,alarm=s.phase==='ambush',market=s.phase==='market'
    const facing=market?.14:m.facing
    const moving=m.action==='walk'||m.action==='run'
    const dt=t-last,refresh=last<0||dt>.45||dt<0
    const turn=facing-base.rotation.y
    base.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(refresh?1:Math.min(1,dt*10))
    if(!refresh&&moving)phase+=dist(base.position,m)*5.55
    base.position.set(m.x,height(l,m.x,m.z),m.z)
    last=t
    const stride=moving?Math.sin(phase):0,breathe=Math.sin(t*3.3)
    const wave=market&&s.stocked?Math.max(0,Math.sin(t*1.92)):0
    body.position.y=.51+.013*breathe+.058*stride*stride-(alarm?.127:0)
    body.rotation.set(alarm?.43:moving?.161:.021,.107*stride,.045*stride)
    head.rotation.set(-.227+.046*breathe-(alarm?.26:0),Math.sin(t*(alarm?4.7:1.55))*(alarm?.64:.21),.069*wave)
    for(let i=0;i<2;i++){
      const sign=i*2-1
      legs[i].rotation.set(-sign*.66*stride+(alarm?.44:0),sign*.096,-sign*(alarm?.39:.056))
      legs[i].position.y=.51-.092*stride*stride+(moving?.093*Math.max(0,sign*Math.cos(phase)):0)-(alarm?.109:0)
    }
    arms[0].rotation.set(.251+.264*stride,-.126,-.228)
    arms[1].rotation.set(-.36*stride-.56*wave-(alarm?1.55:0),-.214,.07+1.16*wave+(alarm?.34:0))
    lamp.rotation.set(-arms[0].rotation.x+.118*breathe,0,.21)
    load.visible=s.stocked
  }
}
