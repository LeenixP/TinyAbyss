import * as T from 'three'
import type { Layout } from '../content/landscapes'
import { makeRoom } from './scene/room'

export const WIDTH=480, HEIGHT=540
export class Stage {
  readonly renderer=new T.WebGLRenderer({antialias:true,alpha:false,stencil:true,powerPreference:'low-power'})
  readonly scene=new T.Scene()
  readonly camera=new T.OrthographicCamera(-7.97,7.97,8.96625,-8.96625,.1,70)
  private room?:ReturnType<typeof makeRoom>
  private readonly projection = new T.Vector3()
  private sun=new T.DirectionalLight(0xffe1bb,2.33)
  private sky=new T.HemisphereLight(0xc4d7ff,0xb198ab,1.26)
  private rim=new T.DirectionalLight(0x94d9ff,1.42)
  constructor(parent:HTMLElement){
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.domElement.className='world'
    parent.append(this.renderer.domElement)
    this.camera.position.set(9,12.8,15.75)
    this.camera.lookAt(0,1.21,0)
    this.camera.updateMatrixWorld()
    this.sun.position.set(-4,9,6)
    this.sun.castShadow=true
    this.sun.shadow.mapSize.set(1536,1536)
    this.sun.shadow.normalBias=.031
    this.sun.shadow.bias=-.00038
    Object.assign(this.sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:28})
    this.sun.shadow.camera.updateProjectionMatrix()
    this.rim.position.set(1.2,3,-5)
    const key=new T.PointLight(0xffcf8a,9,6,1.7)
    key.position.set(1.32,3.66,3.42)
    this.scene.add(this.sun,this.sky,this.rim,key)
    this.resize(1,false)
  }
  resize(scale:number,low:boolean) {
    const ratio=low?1:Math.min(2.5,Math.max(1.65,scale*devicePixelRatio))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(WIDTH,HEIGHT,false)
    this.renderer.shadowMap.enabled=!low
  }
  setRoom(layout:Layout,seed:number){
    this.room?.dispose()
    this.room=makeRoom(layout,seed)
    this.scene.background=this.room.sky
    this.scene.add(this.room.root)
    const hot=layout.theme==='forge',cold=layout.theme==='frost'
    this.rim.color.setHex(hot?0xff6032:cold?0x8cfaff:0x94d9ff)
    this.sky.color.setHex(hot?0xd1b9ff:cold?0xd4ecff:0xc4d7ff)
  }
  project(x:number,y:number,z:number){
    const v=this.projection.set(x,y,z).project(this.camera)
    return {x:(v.x+1)*WIDTH/2,y:(1-v.y)*HEIGHT/2}
  }
  dispose(){
    this.room?.dispose()
    this.room=undefined
    this.sun.shadow.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
  draw(seconds:number){
    this.room?.animate(seconds,1)
    this.renderer.render(this.scene,this.camera)
  }
}
