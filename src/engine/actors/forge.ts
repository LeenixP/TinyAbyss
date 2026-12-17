import { BufferGeometry, Color, Euler, Float32BufferAttribute, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three'

type Point = [x:number,y:number,z:number]
type Ring = [y:number, radiusX:number, radiusZ:number, offsetX?:number, offsetZ?:number]
type Branch = [x:number,y:number,z:number,radius:number]
type Loop = Vector3[]
type Batch = { vertices:number[], colors:number[] }
const tau = Math.PI * 2
const batch = (): Batch => ({vertices:[], colors:[]})

/** 在一个关节的局部空间内“雕刻”。每关节只输出一个受光批次和可选的自发光批次。 */
export class Forge {
  private lit = batch()
  private light = batch()
  private current = this.lit
  private mat = new Matrix4()
  private tint = new Color()

  turn([x,y,z]: Point, [rx,ry,rz]: Point, draw:()=>void) {
    const prev = this.mat
    const local = new Matrix4().makeRotationFromEuler(new Euler(rx,ry,rz)).setPosition(x,y,z)
    this.mat = prev.clone().multiply(local)
    draw()
    this.mat = prev
  }
  glow(draw:()=>void) {
    const prev = this.current
    this.current = this.light
    draw()
    this.current = prev
  }
  private tri(a:Vector3,b:Vector3,c:Vector3) {
    const {vertices,colors} = this.current
    const {r,g,b:blue} = this.tint
    vertices.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z)
    colors.push(r,g,blue, r,g,blue, r,g,blue)
  }
  private solid(loops:Loop[], color:number|number[]) {
    const n = loops[0].length
    for(const loop of loops) for(const v of loop) v.applyMatrix4(this.mat)
    for(let i=0;i<loops.length-1;i++) {
      this.tint.setHex(typeof color==='number'?color:color[Math.min(i,color.length-1)])
      const a=loops[i], b=loops[i+1]
      for(let j=0;j<n;j++) {
        const k=(j+1)%n
        this.tri(a[j], b[j], b[k])
        this.tri(a[j], b[k], a[k])
      }
      for(let j=1;j<n-1;j++) {
        if(!i) this.tri(a[0],a[j],a[j+1])
        if(i===loops.length-2) this.tri(b[0],b[j+1],b[j])
      }
    }
  }
  /** 各环从下到上，颜色按相邻两环之间的带分配，末色延用。 */
  lathe(color:number|number[], rings:Ring[], sides=8, phase=Math.PI/sides) {
    this.solid(rings.map(([y,w,d,x=0,z=0])=>Array.from({length:sides},(_,i)=>{
      const a=phase+i*tau/sides
      return new Vector3(x+w*Math.cos(a),y,z+d*Math.sin(a))
    })),color)
  }
  rock(c:number, [x,y,z]:Point, [w,h,d]:Point, sides=7) {
    this.lathe(c,[[y-h,w*.5,d*.54,x,z],[y-h*.3,w,d,x,z],[y+h*.47,w*.93,d*.9,x,z],
      [y+h,w*.54,d*.48,x,z]],sides)
  }
  /** 沿三维折线放样，适合剑刃、尖发、骨骼、角。 */
  spine(c:number|number[], path:Branch[], sides=6, phase=Math.PI/sides) {
    const pts = path.map(([x,y,z])=>new Vector3(x,y,z))
    const axis = pts[1].clone().sub(pts[0]).normalize()
    let right = Math.abs(axis.x)>.86 ? new Vector3(0,0,1) : new Vector3(1,0,0)
    this.solid(pts.map((p,i)=>{
      const up=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(i-1,0)]).normalize()
      const front = right.clone().cross(up).normalize()
      right = up.clone().cross(front)
      return Array.from({length:sides},(_,k)=>{
        const a=phase+tau*k/sides, r=path[i][3]
        return p.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(front,r*Math.sin(a))
      })
    }),c)
  }
  /** XY 凸多边形，Z 正向为角色的正面。 */
  plate(c:number, xy:[number,number][], z:number, depth=.02) {
    const area=xy.reduce((sum,[x,y],i)=>{
      const [nx,ny] = xy[(i+1)%xy.length]
      return sum+x*ny-y*nx
    },0)
    const contour=area>0 ? [...xy].reverse() : xy
    this.solid([z-depth,z].map(h=>contour.map(([x,y])=>new Vector3(x,y,h))), c)
  }
  mount(parent:Group) {
    for (const part of [this.lit,this.light]) {
      if(!part.vertices.length) continue
      const g = new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(part.vertices,3))
      g.setAttribute('color',new Float32BufferAttribute(part.colors,3))
      const lit=part===this.lit
      if(lit) g.computeVertexNormals()
      const m=lit
        ? new MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.08})
        : new MeshBasicMaterial({vertexColors:true,toneMapped:false})
      const mesh=new Mesh(g,m)
      mesh.castShadow=mesh.receiveShadow=lit
      parent.add(mesh)
    }
  }
}

export function part(parent:Group, name:string, [x,y,z]:Point, make?:(f:Forge)=>void) {
  const g = new Group()
  g.name=name
  g.position.set(x,y,z)
  parent.add(g)
  if(make) {
    const f=new Forge()
    make(f)
    f.mount(g)
  }
  return g
}
