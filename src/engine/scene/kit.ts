import * as T from 'three'
import {Masonry,tint,type XYZ} from './masonry'
import {groundShade,halo} from './atmosphere'
import type {Theme} from './themes'

const tau=Math.PI*2
export class RuinKit {
  readonly rock:Masonry
  readonly light:Masonry
  readonly root=new T.Group()
  readonly flames:{mesh:T.Mesh;light:T.PointLight;glow:T.Sprite;power:number}[]=[]
  constructor(readonly theme:Theme,seed:number) {
    this.rock=new Masonry(seed)
    this.light=new Masonry(seed+1)
  }
  shade(x:number,z:number,w:number,d:number,opacity?:number) {this.root.add(groundShade(x,z,w,d,opacity))}
  glow(x:number,y:number,z:number,color:number,size:number,opacity:number) {
    const g=halo(color,size,opacity);g.position.set(x,y,z);this.root.add(g);return g
  }

  floor(){
    const m=this.rock,t=this.theme,r=m.random
    m.block(0,-.55,0,10, .65,10,0x22202b,0)
    for(let i=0;i<10;i++) for(let j=0;j<10;j++){
      const x=i-4.5,z=j-4.5
      const gain=Math.min(1.04,.5+(Math.min(i,j)+r()*.65)*.29)
      const col=m.vary(tint(t.paving,gain),.13)
      m.block(x,-.19-r()*.016,z,.99,.38,.99,col,.028,r()*.02-.01,1)
      for(let k=0;k<5;k++) {
        const X=x+r()*.8-.4,Z=z+r()*.8-.4,s=.014+r()*.065
        m.tri([X,.002,Z],[X+s,.002,Z-s*.33],[X+s*.34,.002,Z-s*.6],m.vary(col,.33))
      }
      if(r()<.27) {
        let a:XYZ=[x-.43,.003,z+r()*.6-.3]
        for(let k=0;k<3;k++){
          const b:XYZ=[a[0]+r()*.24,.003,a[2]+r()*.27-.105]
          m.tri(a,b,[a[0],.003,a[2]-.016],tint(col,.45));a=b
        }
      }
      if(i===0||j===0||i===9||j===9){
        const len=1.3+r()*1.98
        m.block(x,-.75,z,1.01,.83,1.01,m.vary(t.stone),.06,0,1)
        m.block(x,-1.03-len/2,z,1.05,len,1.05,m.vary(t.cliff),.1,r()*.18,1)
        m.rock(x,-len-.63,z,1.14,1.5,1.15,tint(t.cliff,.52),[r()*.2,r(),0])
        for(let k=0;k<2;k++){
          if(j===9&&i>=5&&i<=7)continue
          const X=x+(i===9?.56:r()-.5),Z=z+(j===9?.56:r()-.5)
          m.block(X,-1.4-r(),Z,.31+r()*.6,1+r()*2,.36+r()*.48,m.vary(t.cliff),.08,r()*.37,1)
        }
      }
    }
    // 埋入石地的断续黄铜星盘
    for(let i=0;i<12;i++){
      const a=tau*i/12
      for (const r of [2.13,2.24])m.arc(0,.006,0,r,.025,0x9e8257,a+.048,a+tau/12-.048,6)
      const pt=(s:number,d:number):XYZ=>[s*Math.cos(a+d),.008,s*Math.sin(a+d)]
      m.quad(pt(1.89,0),pt(2.18,.04),pt(2.4,0),pt(2.18,-.04),t.metal)
    }
  }
  wall(side:'west'|'north',min:number,max:number,rows:number){
    const m=this.rock,t=this.theme,west=side==='west'
    for(let j=0;j<rows;j++) {
      for(let i=min;i<max-.02;){
        const w=Math.min(max-i,i===min&&j%2?.61:1.11+m.random()*.29)
        const p=i+w/2,edge=-5.04+m.random()*.064
        m.block(west?edge:p,.32+j*.63,west?p:edge,west?.83:w-.014,.621,west?w-.014:.83,
          m.vary(j===rows-1?t.cornice:t.stone,.17),.047,0,.83)
        i+=w
      }
    }
  }
  pillar(x:number,z:number,height:number,width=.87) {
    const m=this.rock,t=this.theme
    m.block(x,.17,z,width+.24,.34,width+.24,m.vary(t.stone),.05,0,.7)
    const n=Math.ceil((height-.54)/.66),h=(height-.54)/n
    for(let i=0;i<n;i++)m.block(x,.34+h*(i+.5),z,width,h-.016,width,m.vary(t.stone),.053,m.random()*.07-.035,.75)
    m.block(x,height-.22,z,width+.12,.16,width+.12,t.cornice,.026)
    m.block(x,height-.03,z,width+.23,.26,width+.23,m.vary(t.cornice),.043,0,.8)
  }
  arch(cx:number,z:number,r:number,spring:number){
    const m=this.rock,t=this.theme
    for(const s of [-1,1])this.pillar(cx+s*(r+.31),z,spring,.67)
    for(let i=0;i<11;i++){
      const a=i*Math.PI/11+.004,b=(i+1)*Math.PI/11-.004
      const key=i===5,R=r+(key?.79:.62)+m.random()*.06
      const p=(rad:number,angle:number,front:number):XYZ=>[cx+rad*Math.cos(angle),spring+rad*Math.sin(angle),z+front]
      const row=(d:number)=>[p(r,a,d),p(R,a,d),p(R,b,d),p(r,b,d)]
      const back=row(-.48),face=row(key?.61:.51),bevel=row(key?.67:.57)
      const col=m.vary(key?t.metal:t.cornice,.18)
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        m.quad(back[j],back[k],face[k],face[j],col,.76)
        const [x,y,d]=bevel[j]
        bevel[j]=[x+(cx+(r+R)/2*Math.cos((a+b)/2)-x)*.115,y+(spring+(r+R)/2*Math.sin((a+b)/2)-y)*.115,d]
      }
      for(let j=0;j<4;j++){
        const k=(j+1)%4;m.quad(face[j],face[k],bevel[k],bevel[j],col,1.08)
      }
      m.quad(bevel[0],bevel[1],bevel[2],bevel[3],col)
    }
  }
  stairs(x:number,z:number,w:number,count:number,rise:number,depth:number) {
    for(let i=0;i<count;i++){
      const h=rise*(count-i)
      for(const sign of [-1,1]){
        this.rock.block(x+sign*w*.25,h/2,z+i*depth,w/2-.016,h,depth+.01,this.rock.vary(this.theme.cornice),.027,0,.6)
      }
    }
  }
  portal(x:number,z:number) {
    const t=this.theme,m=this.rock,f=this.light
    this.arch(x,z,1.23,2.38)
    this.stairs(x,z-.31,2.46,5,.158,.353)
    // 门洞内部向后延伸，悬空的双菱形封印。
    m.block(x,1.5,z-.71,2.49,3.06,.15,tint(t.sky,.4),0)
    for(const k of [-1,1])m.block(x+1.36*k,1.5,z-.78,.36,3,1.2,t.cliff,0)
    const p=(i:number,r:number):XYZ=>[x+Math.cos(i)*r,2.12+Math.sin(i)*r*1.49,z-.04]
    for(let i=0;i<4;i++){
      const a=i*tau/4,b=a+tau/4
      f.quad(p(a,.55),p(a,.51),p(b,.51),p(b,.55),t.portal)
      f.tri(p(a,i%2?.45:.32),p(a+1.57,.115),p(a-1.57,.115),0xfff5bb)
      f.tri(p(a,.67),p(a+.07,.59),p(a-.07,.59),t.portal)
    }
    for(let i=0;i<22;i++)f.rock(x+m.random()*2-1,.9+m.random()*2.19,z-.12,.035,.08,.03,t.portal,[0,0,0],true)
    this.glow(x,1.22,z+.01,t.portal,3.85,.54);this.glow(x,2.13,z+.09,t.portal,1.8,.43)
    const light=new T.PointLight(t.portal,7.5,4.4,1.6)
    light.position.set(x,1.27,z+.23);this.root.add(light)
  }
  flag(x:number,y:number,z:number,w:number,h:number,west=false){
    const m=this.rock,t=this.theme
    const p=(u:number,v:number,d=0):XYZ=>{
      const wave=.05*Math.sin(u*12)+v*.04+d
      return [x+(west?wave:u*w),y-v*h,z+(west?-u*w:wave)]
    }
    for(let i=0;i<6;i++){
      const u=i/6-.5,b=u+1/6,v=1-Math.abs(u)*.45,a=1-Math.abs(b)*.45
      m.quad(p(u,0),p(u,v),p(b,a),p(b,0),i%3?t.flag:tint(t.flag,.75))
      m.quad(p(u,v-.053,.01),p(u,v,.01),p(b,a,.01),p(b,a-.053,.01),t.metal)
    }
    for(const k of [-1,1]){
      m.quad(p(k*.44,0,.023),p(k*.48,.002,.023),p(k*.48,.78,.023),p(k*.44,.78,.023),t.metal)
      m.tri(p(0,.44,.082),p(k*.32,.34,.082),p(k*.19,.5,.082),0xffce86)
      m.rock(...p(k*.65,0),.15,.16,.15,t.metal)
    }
    m.quad(p(0,.16,.09),p(.092,.41,.09),p(0,.76,.09),p(-.092,.41,.09),0xffd087)
    m.block(x,y,z,west?.1:w*1.31,.108,west?w*1.31:.1,t.metal,.015)
  }
  torch(x:number,y:number,z:number,power=8){
    const m=this.rock,t=this.theme
    m.cylinder(x,y-.48,z,.066,.097,.79,7,0x392429)
    m.cylinder(x,y-.11,z,.107,.247,.26,8,0x553127)
    m.cylinder(x,y-.046,z,.224,.238,.087,8,t.metal)
    for(let i=0;i<4;i++)m.cylinder(x+.175*Math.cos(i*1.57),y+.063,z+.175*Math.sin(i*1.57),.056,.018,.36,5,0x33212a)
    const flame=new Masonry(3)
    flame.rock(0,.19,0,.33,.64,.35,0xffb526,[0,.24,-.21])
    flame.rock(.054,.41,0,.21,.48,.18,0xff7a13,[0,.25,.19],true)
    flame.rock(.054,.14,.056,.278,.51,.296,0xffffae)
    const mesh=flame.mesh(true);mesh.position.set(x,y,z)
    const light=new T.PointLight(t.flame,power,5.8,1.7);light.position.set(x,y+.28,z)
    this.root.add(mesh,light)
    this.flames.push({mesh,light,glow:this.glow(x+.11,y+.26,z+.155,t.flame,3.8,.68),power})
  }
  vines(x:number,y:number,z:number,n:number){
    const m=this.rock,r=m.random,t=this.theme
    for(let i=0;i<n;i++){
      const X=x+r()*.79-.4,Z=z+r()*.66-.33,l=4+Math.floor(r()*7)
      for(let k=0;k<l;k++) {
        const w=(1-k/l*.64)*(.26+r()*.18)
        const col=tint(m.vary(t.leaf,.5),1.15-k/l*.76)
        m.rock(X+Math.sin(i+k*2)*.107,y-k*.173,Z+Math.cos(i+k*2)*.1,w,.41,w*.56,col,[r(),r()*3,(k%2?1:-1)*.64],true)
      }
    }
  }
  barrel(x:number,z:number,h=1.18){
    const m=this.rock,rad=h*.39
    const ring=(y:number,w:number):XYZ[]=>Array.from({length:12},(_,i)=>[x+w*rad*Math.cos(i*tau/12),y*h,z+w*rad*Math.sin(i*tau/12)])
    const rings=[ring(0,.85),ring(.52,1),ring(1,.84)]
    for(let i=0;i<12;i++){
      const j=(i+1)%12,col=m.vary(0x905334,.32)
      for(let k=0;k<2;k++)m.quad(rings[k][i],rings[k+1][i],rings[k+1][j],rings[k][j],col)
    }
    m.cylinder(x,h-.025,z,rad*.85,rad*.83,.05,12,0xb77a49)
    for(const k of [.16,.78])m.cylinder(x,k*h,z,rad*(k<.2?.917:.995),rad*(k<.2?.967:.954),.099,12,0x494351)
    this.shade(x,z,1.76,1.66)
  }
  chest(x:number,z:number){
    const m=this.rock,t=this.theme
    for(let i=0;i<3;i++)m.block(x,.146+i*.214,z,1.38,.208,.86,m.vary(0x8c4424),.023)
    for(let i=0;i<7;i++){
      const v=(a:number,k:number):XYZ=>[x+k*.69,.68+.41*Math.sin(a),z+.422*Math.cos(a)]
      const a=i*Math.PI/7,b=(i+1)*Math.PI/7
      m.quad(v(a,-1),v(a,1),v(b,1),v(b,-1),m.vary(0x9a512c))
      for(const s of [-1,1]){
        m.tri(v(a,s),v(b,s),[x+s*.69,.68,z],0x6d3625)
        const band=(q:number,k:number):XYZ=>[x+s*(.56+k*.071),.68+.44*Math.sin(q),z+.45*Math.cos(q)]
        m.quad(band(a,-1),band(a,1),band(b,1),band(b,-1),t.metal)
      }
    }
    for(const k of [-1,1])m.block(x+k*.56,.362,z,.14,.68,.89,t.metal,.022)
    for(const y of [.09,.66])m.block(x,y,z,1.46,.104,.921,t.metal,.014)
    m.block(x,.588,z+.489,.283,.32,.092,0xffca60,.03)
    m.rock(x,.595,z+.537,.099,.141,.022,0x382439)
    this.shade(x,z,2.41,1.88)
  }
  crystal(x:number,y:number,z:number,h:number){
    const c=this.theme.crystal
    for(let k=-1;k<=1;k++)this.light.rock(x+k*h*.18,y+h*(k?.24:.43),z+(k?h*.14:0),h*.32,h*(k?.81:1.24),h*.34,tint(c,k?.64:1),[0,k*.62,-k*.46],true)
    this.glow(x,y+h*.54,z+.07,c,h*2.8,.42)
  }
  /** 平台断层的发光熔流，近侧与侧沿共用同一截面。 */
  lava(u:number,side:boolean){
    const f=this.light
    const at=(offset:number,y:number,d:number):XYZ=>side?[d,y,u+offset]:[u+offset,y,d]
    for(let i=0;i<7;i++){
      const a=i*.116-.407,b=a+.119,z=5.31+f.random()*.09
      const col=[0xff4612,0xffb01c,0xffec67,0xff9229][i%4]
      f.quad(at(a,-.2,4.98),at(b,-.2,4.98),at(b,-1,z),at(a,-1,z),col)
      const h=-3.9-f.random()*1.3
      f.quad(at(a,-1,z),at(b,-1,z),at(b-.02,h,z+.32),at(a+.015,h,z+.32),col,.38,1)
    }
    this.glow(...at(0,-1.45,5.53),0xff6011,3.13,.96)
    this.glow(...at(0,-3.55,5.94),0xff4311,4.06,.78)
    let p=at(0,.014,4.98)
    for(let k=0;k<10;k++){
      const q=at((f.random()-.5)*.49,.014,4.86-k*.276)
      f.quad(p,[p[0]+.047,.015,p[2]+.038],[q[0]+.04,.015,q[2]+.036],q,k%3?0xff7814:0xffbc39)
      p=q
    }
  }
  rubble(x:number,z:number,n:number){
    const m=this.rock,r=m.random
    for(let k=0;k<n;k++){
      const a=r()*tau,d=r()*.63,s=.07+r()*.22
      m.rock(x+Math.cos(a)*d,.035,z+Math.sin(a)*d,s,.62*s,s*.85,m.vary(this.theme.stone),[r(),r()*3,r()])
    }
  }
}
