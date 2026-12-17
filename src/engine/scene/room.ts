import * as T from 'three'
import { RuinKit } from './kit'
import { themes, type ThemeId } from './themes'
import { abyss, disposeTree, bloomMap } from './atmosphere'

export interface Layout {
  theme:ThemeId
  gate:number
  barrels:[number,number][]
  cache?:[number,number]
  garden:[number,number][]
}
export const layouts:Layout[]=[
  {theme:'crypt',gate:.25,barrels:[[-4.17,-.97],[-3.37,-3.86]],cache:[3.35,-3.8],garden:[[-4.1,2.63],[4.65,.24]]},
  {theme:'crypt',gate:-.64,barrels:[[4.08,-3.9],[3.18,-3.93]],cache:[-3.8,-1.3],garden:[[3.9,-1.1],[-4.2,3.4],[3.2,4.67]]},
  {theme:'vault',gate:.83,barrels:[[-4.12,-1.54]],cache:[-3.49,-3.53],garden:[[-4.12,2.03],[3.79,-3.8],[4.6,1.7]]},
  {theme:'forge',gate:0,barrels:[],garden:[[-4.27,-3.46],[4.07,-3.61],[4.59,.03],[-4.2,1.58]]}
]

export function makeRoom(layout:Layout,seed:number){
  const {gate,theme}=layout,hot=theme==='forge',t=themes[theme]
  const kit=new RuinKit(t,seed),m=kit.rock,r=m.random
  kit.floor()
  kit.wall('west',-5,1.18,5);kit.wall('west',1.18,3.55,2)
  kit.wall('north',-4.85,gate-1.58,6);kit.wall('north',gate+1.53,5.05,6)
  kit.portal(gate,-4.95)
  for(const [x,z,h] of [[-4.9,-4.95,4.58],[-4.94,-1.97,3.85],[-4.97,1.05,3.58],[-4.93,3.55,1.87],[4.88,-4.95,4.19]])kit.pillar(x,z,h)
  kit.flag(-4.54,3.02,-.45,1.26,2.14,true)
  kit.flag(-3.31,3.63,-4.53,1.19,2.27)
  kit.flag(3.52,3.57,-4.54,1.15,2.12)
  for(const [x,z] of layout.barrels)kit.barrel(x,z)
  if(layout.cache)kit.chest(...layout.cache)
  // 前沿残垛刻意留低，避免遮住近战单位。
  for(const [x,z,h] of [[-4.64,4.64,.92],[-3.62,4.72,.51],[-2.6,4.76,.36],[.53,4.78,.37],[1.52,4.78,.66],[2.53,4.78,.29],[4.7,4.7,.53],[4.81,3.06,.33],[4.87,2.08,.56],[4.89,-1.54,.58],[4.9,-2.55,1.12],[4.88,-3.56,1.52]]){
    m.block(x,h/2,z,.96,h,.85,m.vary(t.stone),.064,r()*.1,.9)
    kit.rubble(x*.9,z*.9,6)
  }
  kit.flag(1.38,-.33,5.09,1.17,1.84)
  if(!hot) for(const [x,y,z] of [[-4.79,3.38,1.44],[-4.45,4.07,-4.53],[-2.41,3.87,-4.47],[3.07,3.91,-4.51],[-3.64,.66,5.06],[.43,.37,5.16],[2.39,.22,5.13],[5.14,.44,2.54],[5.09,1.39,-3.02],[-4.63,1.97,3.99]])kit.vines(x,y,z,6)
  for(const [x,z] of layout.garden){
    kit.rubble(x,z,12);kit.crystal(x,.03,z,.74+r()*.45)
  }
  for(const [x,z] of [[gate-1.62,-4.14],[gate+1.62,-4.14],[-4.08,1.07]]) {
    const west=x===-4.08,y=west?2.05:2.13
    m.block(x-(west?.19:0),y-.54,z-(west?0:.21),west?.53:.105,.115,west?.104:.51,0x3a2625,0)
    kit.torch(x,y,z,hot?11:9)
  }
  // 两片静态几何，石材受光、封印和水晶自发光。
  const masonry=m.mesh()
  const {position,color}=masonry.geometry.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const edge=Math.max(Math.abs(x),Math.abs(z))
    // 缝隙和墙根的接触暗部，越靠近深渊越偏向冷色。
    const occlusion=y<.1&&y>-.27?1-Math.min(.6,Math.max(0,edge-2.42)*.25):1
    const fog=Math.min(.78,Math.max(0,-y-.26)*.23)
    const gain=occlusion*(y<-.28?.85:1)*(1-fog)
    color.setXYZ(i,color.getX(i)*gain*(hot?1:.82)+fog*(hot?.27:.018),
      color.getY(i)*gain*.95+fog*(hot?.042:.137),color.getZ(i)*gain+fog*(hot?.018:.178))
  }
  kit.root.add(masonry,kit.light.mesh(true))
  const sky=abyss(t,seed)
  const dust=new Float32Array(3*68)
  for(let i=0;i<dust.length;i+=3){dust[i]=(r()-.5)*12;dust[i+1]=r()*5;dust[i+2]=(r()-.5)*11}
  const motes=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({map:bloomMap,size:.141,color:hot?0xff9844:0xffdf8b,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  motes.geometry.setAttribute('position',new T.BufferAttribute(dust,3));kit.root.add(motes)
  return {
    root:kit.root,sky,
    animate(time:number,scale:number){
      kit.flames.forEach(({mesh,light,glow,power},i)=>{
        const f=1+.138*Math.sin(time*8+i*2.1)+.083*Math.sin(time*17+i)
        mesh.scale.y=f;mesh.rotation.z=.14*Math.cos(time*6+i)
        light.intensity=power*f;glow.material.opacity=.64*f
      })
      motes.material.size=scale*4.6
      for(let i=0;i<dust.length;i+=3) dust[i+1]=(Math.sin(i*319)*4+4+time*(.25+i*.001))%5.6
      motes.geometry.attributes.position.needsUpdate=true
    },
    dispose(){disposeTree(kit.root);sky.dispose()}
  }
}
