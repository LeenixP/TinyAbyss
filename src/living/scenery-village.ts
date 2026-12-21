import * as T from 'three'
import { disposeTree, halo } from '../engine/scene/atmosphere'
import { Masonry } from '../engine/scene/masonry'
import type { World } from './adventure'
import { ground, type Land } from './map'
import { beam } from './scenery-kit'
import { lotModel } from './scenery-lots'
import type { Plot } from './village-types'

// 货物的模型只在入库数量跨档时更换；每层木头、矿筐合成一个批次。
function cargo(m:Masonry,wood:number,ore:number,food:number,high:boolean){
  for(let j=0;j<wood;j++){
    const y=.398+.188*Math.floor(j/3),x=-.72+j%3*.221
    beam(m,[x,y,-.62],[x,y,.68],.217,0x61331f,7)
    beam(m,[x,y,.68],[x,y,.698],.176,0xffb970,7)
  }
  for(let j=0;j<ore;j++){
    const x=.22+(j%2)*.421,y=.462+Math.floor(j/2)*.377
    m.block(x,y,.22,.389,.32,.757,0x9c5328,.018)
    m.block(x,y+.123,.22,.411,.088,.773,0xdc9948,.019)
    for(let i=0;i<3;i++)m.rock(x,y+.198,.45-i*.209,.294,.258,.27,
      i===2?0x69d3ea:0x44769a,[0,i,.45],true)
  }
  for(let i=0;i<food;i++){
    const x=-.599+i*.406,y=high?1.127:.311,z=high?.411:-.416
    m.cylinder(x,y+.219,z,.151,.196,.412,7,0xc59656)
    m.cylinder(x,y+.406,z,.201,.094,.093,7,0xfac057)
    m.cylinder(x,y+.435,z,.105,.106,.061,7,0x872e26)
  }
}

function project(m:Masonry,stage:number){
  for(const s of [-1,1]){
    m.block(s*1.203,.133,0,.158,.521,2.212,0x7c7784,.023)
    if(stage<1)continue
    for(const a of [-1,1])
      m.cylinder(s*1.23,.722,a*1.113,.071,.061,1.977,6,0x996039)
    if(stage<2)continue
    beam(m,[s*1.232,.179,-1.101],[s*1.232,1.445,1.101],.154,0xffbd57)
    m.block(s*1.207,1.302,0,.331,.085,2.298,0xe1964a,.013)
    if(stage>2)m.block(0,1.244,-1.191,2.694,.097,.302,0xbb6938,.013)
  }
}

function wheat(high:boolean){
  const m=new Masonry(47)
  for(let row=-1;row<=1;row++){
    for(let j=-3;j<=3;j++){
      if(row===-1&&(j===-3||high&&j===3))continue
      const x=.289*j,z=row*.581
      const h=.57+m.random()*.271
      for(const s of [-1,1]){
        const a=x+s*(m.random()*.181+.114)
        m.tri([x-.077,-.041,z],[x+.071,h*.286,z-.053],[a,h*.616,z+.186],0x568d2a)
        m.tri([x+.073,-.019,z],[x-.046,h*.271,z+.089],[a,h*.751,z-.205],0x79a92a)
      }
      const tip=x+.086*Math.sin(j)
      beam(m,[x,0,z],[tip,h,z],.048,0xa7b334)
      m.rock(tip,h-.053,z,.199,.441,.216,m.vary(0xffc436,.15),[.24,0,-.288],true)
      m.rock(tip+.053,h+.126,z,.098,.239,.127,0xffdf66,[.1,0,-.331],true)
    }
  }
  return m.mesh()
}

function chimney(){
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(.17),
    new T.MeshBasicMaterial({transparent:true,opacity:.328,depthWrite:false,color:0xfff4d8}),5)
  const puff=new T.Object3D()
  smoke.frustumCulled=false
  function drift(t:number,low:boolean){
    smoke.visible=!low
    if(low)return
    for(let i=0;i<5;i++){
      const f=(t*.33+.2*i)%1
      puff.position.set(f*f*.947,.162+f*1.96,f*.263*Math.sin(t*1.4+i))
      puff.rotation.set(f,t+i,0)
      puff.scale.setScalar(.576+Math.sin(f*Math.PI)*.926-.5*f)
      puff.updateMatrix()
      smoke.setMatrixAt(i,puff.matrix)
    }
    smoke.instanceMatrix.needsUpdate=true
  }
  return {smoke,drift}
}

function lot(root:T.Group,l:Land,p:Plot){
  const site=new T.Group()
  site.name=p.kind
  site.position.set(p.x,ground(l,p.x,p.z)+.022,p.z)
  root.add(site)
  let shell:T.Group|undefined,stock:T.Mesh|undefined,crop:ReturnType<typeof wheat>|undefined
  let form='',supplies=''
  const hearth=p.kind==='house'?chimney():null
  if(hearth)site.add(hearth.smoke)
  const lamp=p.kind==='house'||p.kind==='shrine'||p.kind==='tower'?halo(0xffbe4a,2,.4):null
  if(lamp){
    if(p.kind==='house')lamp.position.set(.411,.984,1.024)
    if(p.kind==='shrine'){lamp.position.set(0,1.437,.413);lamp.material.color.setHex(0x5affda)}
    if(p.kind==='tower')lamp.position.set(0,2.859,.527)
    site.add(lamp)
  }
  function update(w:World,b:Plot,low:boolean,day:number){
    const v=w.village,working=v.project===b.kind,high=b.level>=2
    const stage=b.level?4:b.stage,upgrade=working&&b.level>0
    const ruin=b.hp<=0,damaged=b.hp<70
    const key=[b.level,b.stage,+upgrade,+damaged,+ruin].join(',')
    if(form!==key){
      form=key
      if(shell)disposeTree(shell)
      shell=lotModel(b.kind,b.level,ruin?1:stage)
      if(damaged){
        const base=shell.children[0] as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
        base.material.color.setHex(0x91776c)
      }
      if(upgrade||damaged){
        const m=new Masonry(82)
        if(upgrade)project(m,b.stage)
        if(damaged)for(let i=0;i<14;i++){
          const x=m.random()*2.101-1,z=i%2?1.051:-1.105
          m.rock(x,.237,z,.471,.52,.384,m.vary(0x4a3941),[i,.632,x])
        }
        shell.add(m.mesh())
      }
      site.add(shell)
      if(b.kind==='field'&&b.level){
        if(crop)disposeTree(crop)
        crop=wheat(high)
        site.add(crop)
      }
    }
    if(crop){
      crop.visible=!ruin&&v.crop>0
      if(crop.visible){
        crop.position.y=high?.291:.237
        crop.rotation.x=high?.155:0
        crop.scale.y=.202+.798*v.crop
        crop.material.color.setRGB(.18+.82*v.crop,1,.346+.654*v.crop)
      }
    }
    const active=b.level>0&&!ruin
    if(lamp){
      lamp.visible=active&&(!low||day<.5)
      lamp.material.opacity=(.102+.472*(1-day))*(1+.093*Math.sin(w.time*3))
    }
    if(hearth){
      hearth.smoke.position.set(-.667,high?3.483:2.826,-.466)
      hearth.drift(w.time,low||!active)
    }
    const stored=b.kind==='store'&&active
    const wood=stored?Math.min(9,Math.ceil(w.stock.wood/3)):working?Math.min(6,b.wood):0
    const ore=stored?Math.min(4,Math.ceil(w.stock.ore/7)):working?Math.min(2,b.ore):0
    const food=stored?Math.min(4,Math.ceil(v.food/3)):0
    const amount=wood+ore*10+food*100+Number(high)*1000+Number(stored)*2000+''
    if(supplies!==amount){
      supplies=amount
      if(stock){disposeTree(stock);stock=undefined}
      if(wood+ore+food){
        const m=new Masonry(3)
        cargo(m,wood,ore,food,high)
        stock=m.mesh()
        if(!stored){
          stock.position.set(.297,-.01,1.024)
          stock.scale.set(.742,.814,.61)
        }
        site.add(stock)
      }
    }
  }
  return {site,update,dispose(){
    hearth?.smoke.dispose()
    disposeTree(site)
  }}
}

/** 与存档一同重建，单个工地改造只替换该地的批次。 */
export function villageScenery(root:T.Group,l:Land){
  const pile=new Masonry(142)
  cargo(pile,3,1,0,false)
  const cache=pile.mesh()
  cache.position.set(-14.9,ground(l,-14.9,3.18)-.19,3.18)
  cache.scale.setScalar(.79)
  root.add(cache)
  const lots:ReturnType<typeof lot>[]=[]
  return {
    update(w:World,low:boolean,day:number){
      cache.visible=w.village.cache.wood+w.village.cache.ore>0
      const plots=w.village.plots
      while(lots.length>plots.length)lots.pop()!.dispose()
      for(let i=0;i<plots.length;i++){
        const b=plots[i],old=lots[i]?.site
        if(!old||b.kind!==old.name||b.x!==old.position.x||b.z!==old.position.z){
          lots[i]?.dispose()
          lots[i]=lot(root,l,b)
        }
        lots[i].update(w,b,low,day)
      }
    },
    dispose(){while(lots.length)lots.pop()!.dispose()}
  }
}
