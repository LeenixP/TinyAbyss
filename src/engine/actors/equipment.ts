import type {Forge} from './forge'
import type {Style} from './style'

export function diamond(f:Forge,c:number,x:number,y:number,z:number,w:number,h=w) {
  f.plate(c,[[x,y-h],[x+w,y],[x,y+h],[x-w,y]],z)
}

export function armament(f:Forge, {weapon,colors:m}:Style) {
  if(weapon==='none') return
  if(weapon==='hammer') {
    f.lathe([m.trim,m.body,m.trim,m.body,m.trim],[
      [-.53,.12,.12],[-.39,.14,.14],[.32,.092,.092],[.39,.13,.13],[.94,.12,.12],[1.08,.19,.19]])
    for(const y of [.51,.75]) f.lathe(m.trim,[[y,.135,.135],[y+.056,.135,.135]])
    f.turn([0,1.43,0],[0,0,0],()=>{
      f.lathe([m.body,m.trim,m.armor,m.body,m.trim],[
        [-.58,.46,.64],[-.46,.68,.77],[-.39,.69,.78],[.36,.69,.78],
        [.42,.68,.77],[.54,.5,.61]],8)
      for(const sign of [-1,1]) f.turn([0,0,sign*.71],[0,sign===1?0:Math.PI,0],()=>{
        f.plate(m.body,[[-.32,-.3],[.32,-.3],[.32,.3],[-.32,.3]],.02,.05)
        f.glow(()=>diamond(f,m.glow,0,0,.04,.29,.37))
        diamond(f,m.body,0,0,.06,.15,.2)
        f.glow(()=>diamond(f,0xffdd68,0,0,.08,.06,.11))
      })
      for(const s of [-1,1]) f.turn([s*.55,0,0],[0,s*Math.PI*.5,0],()=>{
        f.glow(()=>diamond(f,m.glow,0,0,.11,.41,.38))
        diamond(f,m.body,0,0,.13,.27,.24)
      })
    })
    return
  }
  if(weapon==='staff') {
    f.lathe([m.trim,m.leather,m.trim,m.armor],[
      [-.64,.018,.018],[-.53,.06,.06],[.74,.041,.041],[.81,.081,.081],[.88,.06,.06]])
    for(const s of [-1,1]) f.spine(m.trim,[[0,.84,0,.064],[s*.19,1,0,.047],[s*.21,1.22,0,.002]])
    f.glow(()=>f.lathe(m.glow,[[.89,.005,.005],[1.11,.13,.1],[1.35,.004,.004]],5))
    return
  }
  // 刃面采用菱形截面，脊线在转腕时反射光线。
  f.lathe([m.trim,m.leather,m.trim], [[-.25,.042,.042],[-.15,.066,.066],[.137,.05,.05],[.19,.065,.065]])
  f.spine(m.trim,[[-.239,.115,0,.015],[-.17,.19,0,.054],[0,.191,0,.068],
    [.17,.19,0,.054],[.239,.115,0,.015]])
  f.lathe([0xb7ccdd,0xeaf9ff,0xffffff], [[.2,.111,.082],[.32,.132,.099],
    [1.02,.104,.081],[1.27,.002,.002]],4,0)
  for(const s of [-1,1]) f.turn([0,.21,0],[0,s===1?0:Math.PI,0],()=>{
    diamond(f,m.trim,0,0,.08,.095,.105)
    diamond(f,m.body,0,0,.092,.051,.063)
    f.glow(()=>diamond(f,m.glow,0,0,.106,.029,.04))
  })
}

export function buckler(f:Forge,{colors:m}:Style) {
  const rim = (c:number,scale:number,z:number,depth:number)=>{
    f.turn([0,.02,z],[0,0,0],()=>f.plate(c,[
      [0,.423*scale],[.335*scale,.261*scale],[.29*scale,-.083*scale],
      [0,-.462*scale],[-.29*scale,-.083*scale],[-.335*scale,.261*scale]
    ],depth,depth))
  }
  rim(m.leather,1,0,.09)
  rim(0xcedde8,1,.09,.056)
  rim(0x61718a,.85,.146,.018)
  rim(m.body,.76,.164,.02)
  diamond(f,m.trim,0,0,.204,.061,.286)
  diamond(f,m.trim,0,.068,.211,.179,.048)
  diamond(f,0xffecd5,0,.062,.22,.041,.07)
  for(const s of [-1,1]) f.rock(m.trim,[s*.28,.248,.151],[.03,.03,.022],5)
}
