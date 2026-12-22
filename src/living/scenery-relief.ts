import * as T from 'three'
import {earthAt,originalGround,ground,TERRAIN_WATER,type Land,type Point} from './map'

const AMP=[0,1,1.8,2.8] as const
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
function floodRadius(l:Land,s:Land['strokes'][number],p:Point){
  const amp=AMP[s.strength]??1,need=(originalGround(l,p.x,p.z)-TERRAIN_WATER)/amp
  if(need>=1||need<=0)return 0
  let lo=0,hi=1
  for(let i=0;i<12;i++){const mid=(lo+hi)/2,w=mid*mid*(3-2*mid);if(w<need)lo=mid;else hi=mid}
  return s.radius*(1-(lo+hi)/2)
}

const path=new T.Color(0xe4bb78),stone=new T.Color(0x8c8f8a),bank=new T.Color(0xeabd76),cliff=new T.Color(0x5d554c)
const rock=new T.Color(0x8f918b),rockDark=new T.Color(0x62666d),snow=new T.Color(0xf4f8fc),deep=new T.Color(0x2e3a44)

// 同一片草甸的分块共享属性。第一次动土才保存原始高度与颜色，恢复时不累积舍入误差。
// 目标值立即算好，显示值在 rise 秒内缓动过去，让山脉升起、深渊下切有过程。
export function bindRelief(root:T.Group,l:Land,lawn:T.Mesh,grass:T.Mesh){
  const pools=new T.InstancedMesh(new T.CircleGeometry(1,32),new T.ShaderMaterial({
    uniforms:{clock:{value:0},sun:{value:1}},side:T.DoubleSide,
    vertexShader:`
      varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float clock,sun;
      void main(){
        float r=length(p);
        float crest=sin(26.*r-clock*2.4+.5*sin(p.y*15.));
        vec3 c=mix(vec3(.018,.27,.42),vec3(.11,.76,.65),smoothstep(.26,.88,r));
        c+=smoothstep(.86,1.,crest)*.16+smoothstep(.82,.99,r)*.19;
        gl_FragColor=vec4(c*sun,1.);
        #include <colorspace_fragment>
      }
    `
  }),128)
  pools.frustumCulled=false
  pools.visible=false
  root.add(pools)
  let lastEarth:Land['earth']|undefined
  let lastStrokes:Land['strokes']|undefined
  function bind(mesh:T.Mesh,grassy:boolean){
    const {position:p,color:c}=mesh.geometry.attributes
    const stride=grassy?1:4
    let base:Float32Array|undefined,from=new Float32Array(0),to=new Float32Array(0)
    let start=-1,rise=1
    function retarget(time:number,duration:number){
      if(!base){
        base=new Float32Array(p.count*stride)
        for(let i=0;i<p.count;i++){
          base[i*stride]=p.getY(i)
          if(!grassy)base.set([c.getX(i),c.getY(i),c.getZ(i)],i*4+1)
        }
      }
      if(!from.length){from=new Float32Array(p.count*stride);to=new Float32Array(p.count*stride)}
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),o=i*stride
        from[o]=p.getY(i)
        const before=originalGround(l,x,z),now=ground(l,x,z),delta=now-before
        if(!grassy){from[o+1]=c.getX(i);from[o+2]=c.getY(i);from[o+3]=c.getZ(i)}
        if(Math.abs(delta)<1e-6){
          to[o]=base[o]
          if(!grassy){to[o+1]=base[o+1];to[o+2]=base[o+2];to[o+3]=base[o+3]}
          continue
        }
        const e=earthAt(l,x,z)
        const bury=grassy&&e?.kind==='pond'&&Math.hypot(x-e.x,z-e.z)<e.radius*.83
        to[o]=bury?now-.47:base[o]+delta
        if(grassy)continue
        let tint:T.Color,t=0
        if(e){
          const d=Math.hypot(x-e.x,z-e.z)/e.radius
          tint=e.kind==='path'?path:e.kind==='pond'?bank:stone
          t=Math.min(.86,3*(1-d))
        }else{
          tint=delta>0?stone:cliff
          t=Math.min(.78,Math.abs(delta)*.34)
          if(delta<0)t=Math.min(.9,t+Math.min(.3,-delta*.16))
        }
        to[o+1]=base[o+1]*(1-t)+t*tint.r;to[o+2]=base[o+2]*(1-t)+t*tint.g;to[o+3]=base[o+3]*(1-t)+t*tint.b
      }
      start=time;rise=duration
      if(duration<=0){apply(1);start=-1;settle()}
    }
    function apply(k:number){
      for(let i=0;i<p.count;i++){
        const o=i*stride
        p.setY(i,from![o]+(to![o]-from![o])*k)
        if(grassy)continue
        c.setXYZ(i,from![o+1]+(to![o+1]-from![o+1])*k,from![o+2]+(to![o+2]-from![o+2])*k,from![o+3]+(to![o+3]-from![o+3])*k)
      }
      p.needsUpdate=true
      if(!grassy)c.needsUpdate=true
    }
    // 缓动结束后重算法线，再按坡度补裸岩、按高度补雪线、按深度压暗谷底。
    function settle(){
      if(!base)return
      // 缓动用的起止数组用完即放，下一笔再分配。
      from=new Float32Array(0);to=new Float32Array(0)
      mesh.geometry.computeVertexNormals()
      if(grassy)return
      const n=mesh.geometry.attributes.normal
      for(let i=0;i<p.count;i++){
        const y=p.getY(i)
        if(Math.abs(y-base![i*4])<.05)continue
        const steep=clamp((.86-n.getY(i))*3.2),s=clamp((y-4.4)*.9),d=clamp((-y-.4)*.5)
        if(steep<=0&&s<=0&&d<=0)continue
        const r=n.getX(i)*2.3+n.getZ(i)*1.7
        let cr=c.getX(i),cg=c.getY(i),cb=c.getZ(i)
        const tone=r>.2?rock:rockDark
        cr+=(tone.r-cr)*steep*.8;cg+=(tone.g-cg)*steep*.8;cb+=(tone.b-cb)*steep*.8
        cr+=(snow.r-cr)*s;cg+=(snow.g-cg)*s;cb+=(snow.b-cb)*s
        cr+=(deep.r-cr)*d;cg+=(deep.g-cg)*d;cb+=(deep.b-cb)*d
        c.setXYZ(i,cr,cg,cb)
      }
      c.needsUpdate=true
    }
    return {
      retarget,
      step(time:number){
        if(start<0)return
        const k=clamp((time-start)/rise)
        if(k>=1){apply(1);start=-1;settle();return}
        apply(k*k*(3-2*k))
      },
      get busy(){return start>=0}
    }
  }
  const soil=bind(lawn,false),plants=bind(grass,true)
  return (time:number,day:number)=>{
    pools.material.uniforms.clock.value=time
    pools.material.uniforms.sun.value=.42+.58*day
    if(lastEarth!==l.earth||lastStrokes!==l.strokes){
      const first=lastEarth===undefined&&lastStrokes===undefined
      lastEarth=l.earth;lastStrokes=l.strokes
      // 读档与换图直接到位，只有玩家新画的笔迹才播放升起过程。
      soil.retarget(time,first?0:1.15)
      plants.retarget(time,first?0:1.15)
      pools.count=0
      for(const e of l.earth)if(e.kind==='pond'&&pools.count<pools.instanceMatrix.count){
        const m=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3().setScalar(e.radius*.91))
        m.setPosition(e.x,originalGround(l,e.x,e.z)-.3,e.z)
        pools.setMatrixAt(pools.count++,m)
      }
      for(const s of l.strokes)if(s.kind==='canyon'){
        for(const p of s.points){
          if(ground(l,p.x,p.z)>=TERRAIN_WATER-.05||pools.count>=pools.instanceMatrix.count)continue
          const radius=floodRadius(l,s,p)
          if(radius<.25)continue
          const m=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3().setScalar(radius))
          m.setPosition(p.x,TERRAIN_WATER+.035,p.z)
          pools.setMatrixAt(pools.count++,m)
        }
      }
      pools.instanceMatrix.needsUpdate=true
      pools.visible=pools.count>0
    }
    soil.step(time)
    plants.step(time)
  }
}
