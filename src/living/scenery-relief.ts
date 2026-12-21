import * as T from 'three'
import {earthAt,originalGround,relief,type Land} from './map'

// 同一片草甸的分块共享属性。第一次动土才保存原始高度与颜色，恢复时不累积舍入误差。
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
  }),16)
  pools.frustumCulled=false
  pools.visible=false
  root.add(pools)
  let last:Land['earth']=[]
  const path=new T.Color(0xe4bb78),stone=new T.Color(0x808983),bank=new T.Color(0xeabd76)
  function bind(mesh:T.Mesh,grassy:boolean){
    const {position:p,color:c}=mesh.geometry.attributes
    let base:Float32Array|undefined
    return ()=>{
      if(!base){
        base=new Float32Array(p.count*(grassy?1:4))
        for(let i=0;i<p.count;i++){
          base[i]=p.getY(i)
          if(!grassy)base.set([c.getX(i),c.getY(i),c.getZ(i)],p.count+i*3)
        }
      }
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),e=earthAt(l,x,z)
        const j=p.count+i*3
        if(!e){
          p.setY(i,base[i])
          if(!grassy)c.setXYZ(i,base[j],base[j+1],base[j+2])
          continue
        }
        const d=Math.hypot(x-e.x,z-e.z)/e.radius,y=grassy?originalGround(l,x,z):base[i]
        const h=relief(l,e,x,z,y)
        const bury=grassy&&d<.83&&e.kind!=='hill'
        p.setY(i,bury?h-.47:base[i]+h-y)
        if(grassy)continue
        const tint=e.kind==='path'?path:e.kind==='pond'?bank:stone
        const t=Math.min(.86,3*(1-d))
        c.setXYZ(i,base[j]*(1-t)+t*tint.r,base[j+1]*(1-t)+t*tint.g,base[j+2]*(1-t)+t*tint.b)
      }
      p.needsUpdate=true
      if(!grassy){
        c.needsUpdate=true
        mesh.geometry.computeVertexNormals()
      }
    }
  }
  const soil=bind(lawn,false),plants=bind(grass,true)
  return (time:number,day:number)=>{
    pools.material.uniforms.clock.value=time
    pools.material.uniforms.sun.value=.42+.58*day
    if(last===l.earth||!last.length&&!l.earth.length)return
    last=l.earth
    soil();plants()
    pools.count=0
    for(const e of last)if(e.kind==='pond'){
      const m=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3().setScalar(e.radius*.91))
      m.setPosition(e.x,originalGround(l,e.x,e.z)-.3,e.z)
      pools.setMatrixAt(pools.count++,m)
    }
    pools.instanceMatrix.needsUpdate=true
    pools.visible=pools.count>0
  }
}
