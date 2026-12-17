import * as T from 'three'
import {randomStream} from './masonry'
import type {Theme} from './themes'

const css=(hex:number)=>'#'+hex.toString(16).padStart(6,'0')

/** 最远的雾层。用低分辨率画布生成景深模糊，近景全部走深度测试。 */
export function abyss(theme:Theme,seed:number) {
  const rnd=randomStream(seed)
  const canvas=document.createElement('canvas')
  canvas.width=720; canvas.height=810
  const g=canvas.getContext('2d')!
  g.scale(1.5,1.5)
  const gradient=g.createLinearGradient(0,0,0,540)
  gradient.addColorStop(0,css(theme.sky)); gradient.addColorStop(.29,css(theme.sky))
  gradient.addColorStop(.85,css(theme.fog)); gradient.addColorStop(1,css(theme.sky))
  g.fillStyle=gradient;g.fillRect(0,0,480,540)
  const light=(x:number,y:number,r:number,col:string,alpha:number)=>{
    const haze=g.createRadialGradient(x,y,0,x,y,r)
    haze.addColorStop(0,col); haze.addColorStop(1,col+'00')
    g.fillStyle=haze; g.globalAlpha=alpha;g.fillRect(x-r,y-r,r*2,r*2);g.globalAlpha=1
  }
  const tower=(x:number,y:number,w:number,alpha:number)=>{
    g.fillStyle=css(theme.sky);g.globalAlpha=alpha
    g.fillRect(x,y,w,540-y)
    g.fillRect(x-2,y,w+4,6)
    for(let j=0;j<4;j++) g.fillRect(x+w*j/3.65-1,y-6,w*.24,8)
    g.globalAlpha=alpha*.58;g.fillStyle='#060811';g.fillRect(x+w*.55,y,w*.45,540-y)
    for(let j=0;j<3;j++){
      if(rnd()<.51)continue
      const X=x+w*.28,Y=y+15+j*w
      light(X,Y,13,'#ff8e36',.58*alpha)
      g.fillStyle='#ffcd80'; g.globalAlpha=alpha;g.fillRect(X-1.6,Y-3,3.2,8)
    }
    g.globalAlpha=1
  }
  for(let i=0;i<44;i++) {
    const x=rnd()*480,y=rnd()*450,r=30+rnd()*95
    light(x,y,r,css(theme.fog),.07+rnd()*.18)
  }
  for(let i=0;i<25;i++) tower(i*21-9,32+rnd()*221,14+rnd()*30,.32+rnd()*.38)
  for(let i=0;i<50;i++) light(rnd()*480,200+rnd()*300,24+rnd()*73,css(theme.fog),.32)
  for(const x of [-8,418]) {
    tower(x,345+rnd()*48,30,.77);tower(x+38,391+rnd()*44,46,.87)
    g.strokeStyle=css(theme.sky);g.globalAlpha=.68;g.lineWidth=9;g.beginPath();g.arc(x+31,425,24,Math.PI,Math.PI*2);g.stroke();g.globalAlpha=1
  }
  for(let i=0;i<24;i++) light(rnd()*480,410+rnd()*90,30+rnd()*38,css(theme.fog),.24)
  for(const x of [25,445]) light(x,412,110,css(theme.fog),.26)
  g.filter='blur(3px)';g.drawImage(canvas,0,0,480,540)
  const shade=g.createRadialGradient(240,278,165,240,278,325)
  shade.addColorStop(0,'#03081100');shade.addColorStop(1,'#030811c8')
  g.fillStyle=shade;g.fillRect(0,0,480,540)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  return map
}

function softMap(contact:boolean){
  const c=document.createElement('canvas');c.width=c.height=128
  const g=c.getContext('2d')!,fog=g.createRadialGradient(64,64,0,64,64,64)
  for(const [i,alpha] of (contact?[1,.91,.64,.23,.065,0]:[1,.56,.21,.086,.022,0]).entries()) {
    fog.addColorStop(i/5,'rgba(255,255,255,'+alpha+')')
  }
  g.fillStyle=fog;g.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}
// 进程内共用的两个小贴图不随换房销毁。
export const bloomMap=softMap(false), contactMap=softMap(true)
export function halo(color:number,size:number,opacity:number){
  const sprite=new T.Sprite(new T.SpriteMaterial({map:bloomMap,transparent:true,depthWrite:false,color,opacity,blending:T.AdditiveBlending}))
  sprite.scale.setScalar(size);return sprite
}
export function groundShade(x:number,z:number,w:number,d:number,opacity=.75){
  const shade=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({transparent:true,map:contactMap,color:0x080713,opacity,depthWrite:false}))
  shade.rotation.x=-Math.PI/2;shade.position.set(x,.022,z)
  return shade
}
export function disposeTree(root:T.Object3D){
  root.traverse(obj=>{
    if(obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line || obj instanceof T.Sprite) {
      if(!(obj instanceof T.Sprite)) obj.geometry.dispose()
      const materials:T.Material[]=Array.isArray(obj.material)?obj.material:[obj.material]
      for(const mat of materials)mat.dispose()
    }
  })
  root.removeFromParent()
}
