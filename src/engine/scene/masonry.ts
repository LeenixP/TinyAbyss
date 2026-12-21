import * as T from 'three'

export type XYZ = [number,number,number]
export const tint = (hex:number, gain:number) => new T.Color(hex).multiplyScalar(gain).getHex()
export function randomStream(seed:number) {
  return () => ((seed=Math.imul(seed,1664525)+1013904223>>>0) / 4294967296)
}
const sphere = new T.IcosahedronGeometry(1)
const facet = new T.OctahedronGeometry(1)
const v = new T.Vector3(), euler = new T.Euler()

/** 将静物直接烘成位置和顶点色，不为每块砖保留 Mesh。所有尺寸为全长。 */
export class Masonry {
  private pos:number[]=[]
  private rgb:number[]=[]
  get vertexCount(){return this.pos.length/3}
  readonly random
  constructor(seed:number) { this.random=randomStream(seed) }
  vary(hex:number, span=.24) { return tint(hex,1+(this.random()-.5)*span*2) }
  private vertex(p:XYZ,c:T.Color,shade:number) {
    this.pos.push(...p)
    this.rgb.push(c.r*shade,c.g*shade,c.b*shade)
  }
  tri(a:XYZ,b:XYZ,c:XYZ,col:number,gain=1) {
    const rgb=new T.Color(col)
    this.vertex(a,rgb,gain); this.vertex(b,rgb,gain); this.vertex(c,rgb,gain)
  }
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,col:number,gain=1,bottom=gain) {
    const rgb=new T.Color(col)
    for (const p of [a,b,c,a,c,d]) this.vertex(p,rgb,p===a||p===b?bottom:gain)
  }
  /** 按俯视顺时针绕 Y 轴排列各圈。 */
  loft(rings:XYZ[][],color:number,shades:number[],cap=true) {
    const n=rings[0].length
    for(let k=1;k<rings.length;k++){
      const a=rings[k-1],b=rings[k]
      for(let i=0;i<n;i++) {
        const j=(i+1)%n
        this.quad(a[i],b[i],b[j],a[j],color,shades[k-1])
      }
    }
    if(cap){
      const p=rings[rings.length-1]
      for(let i=2;i<n;i++) this.tri(p[0],p[i],p[i-1],color,shades[shades.length-1])
    }
  }
  /** 削角石材，b 是顶部斜边宽度，yaw 绕 Y，rough 引入崩角。 */
  block(x:number,y:number,z:number,w:number,h:number,d:number,col:number,b=.036,yaw=0,rough=0) {
    const a=w/2,c=d/2,co=Math.cos(yaw),si=Math.sin(yaw)
    b=Math.min(b,h*.48,a*.36,c*.36)
    const bevels=Array.from({length:4},()=>b*(.82+rough*this.random()*2.7))
    const ring=(dy:number,s:number):XYZ[]=>{
      const X=a-s,Z=c-s,[q,r,t,u]=bevels.map(k=>Math.min(k,X*.85,Z*.85))
      return [[-X+q,-Z],[X-r,-Z],[X,-Z+r],[X,Z-t],[X-t,Z],[-X+u,Z],[-X,Z-u],[-X,-Z+q]].map(([i,j])=>[x+i*co+j*si,y+dy,z-i*si+j*co])
    }
    if(!b) {
      const corners=(dy:number)=>ring(dy,0).filter((_,i)=>i%2===0)
      this.loft([corners(-h/2),corners(h/2)],col,[.9,1])
    } else this.loft([ring(-h/2,0),ring(h/2-b,0),ring(h/2,b)],col,[.78,1.15,1])
  }
  cylinder(x:number,y:number,z:number,r:number,R:number,h:number,n:number,col:number) {
    const ring=(w:number,Y:number):XYZ[]=>Array.from({length:n},(_,i)=>[x+w*Math.cos(2*i*Math.PI/n),Y,z+w*Math.sin(2*i*Math.PI/n)])
    this.loft([ring(r,y-h/2),ring(R,y+h/2)],col,[.88,1])
  }
  rock(x:number,y:number,z:number,w:number,h:number,d:number,col:number,turn:XYZ=[0,0,0],sharp=false) {
    const a=(sharp?facet:sphere).attributes.position
    euler.set(...turn)
    const c = new T.Color(col)
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i).set(v.x*w/2,v.y*h/2,v.z*d/2).applyEuler(euler)
      this.vertex([x+v.x,y+v.y,z+v.z],c,Math.max(.35,.95+v.y/h*.55))
    }
  }
  /** 水平圆带。参数 start/end 可用于残缺符文、指示线。 */
  arc(x:number,y:number,z:number,r:number,width:number,col:number,start=0,end=Math.PI*2,n=48){
    const point=(a:number,s:number):XYZ=>[x+s*Math.cos(a),y,z+s*Math.sin(a)]
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n
      this.quad(point(a,r),point(a,r-width),point(b,r-width),point(b,r),col)
    }
  }
  mesh(glow=false){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    geometry.computeVertexNormals()
    const opts={vertexColors:true,side:T.DoubleSide}
    const mesh=new T.Mesh(geometry,glow ? new T.MeshBasicMaterial(opts):new T.MeshLambertMaterial({...opts,flatShading:true}))
    mesh.castShadow=mesh.receiveShadow=!glow
    return mesh
  }
}
