import type {World} from './adventure'
import {dist,type Point} from './map'
import {plotName,type Plot,type Village} from './village-types'

export function newVillage(seed:number):Village{
  return {
    plots:[],project:null,repair:false,reason:'',started:0,rethink:0,interrupted:0,worked:0,
    motion:'idle',since:0,job:null,carry:{wood:0,ore:0},spent:{wood:0,ore:0},
    hunger:12+seed%33,fatigue:12,food:seed%3,tools:0,crop:0,faith:0,fear:0,history:[],
    npc:{id:101,x:-12.56,z:4.92,facing:1.7,action:'idle',since:0,until:0,route:[],
      intent:'整理种袋',goal:'备足过冬的口粮',thought:'先找些野菜。要是能开块田，往后就有余粮了。',
      trait:seed%2?'谨慎':'热心',site:-1,hunger:15,fatigue:0,food:1,herb:0,wood:0,bond:0,
      bread:0,parcels:0,harvests:0,exchanges:0,helps:0,memory:[],fearUntil:0,tradeAt:0,coins:0},
    missed:0,raised:0,repairs:0,meals:0,pauses:0,cache:{wood:0,ore:0},lastPrayer:0,rested:0
  }
}
export function recordDay(w:World,text:string){
  const history=w.village.history
  if(history.some(e=>e.text===text))return
  history.unshift({time:w.time,text})
  if(history.length>40)history.pop()
}
export function recall(w:World,text:string){
  const n=w.village.npc
  if(n.memory[0]?.text===text)return
  n.memory.unshift({time:w.time,text})
  n.memory.length=Math.min(n.memory.length,12)
}
export function use(w:World,p:Plot){
  p.uses++;p.usedAt=w.time
}
const gentle=['heal','bless','shower','grove','forest','vein']
export function villageMiracle(w:World,k:string,p:Point,radius:number){
  const v=w.village,n=v.npc
  const violent=k==='rain'||k==='bolt'
  const sight=violent?7:5
  const close=dist(w.hero,p)<=sight
  const sees=dist(n,p)<=sight
  if(k==='ford'||k==='sink')recordDay(w,'守护神改变了河上的通路')
  if(sees){
    const words:Record<string,string>={
      rain:'天上有火落下来，得先躲开。',
      bolt:'一道雷劈在近处，大地都在抖，得先躲开。',
      shower:'雨来得正好，省得我去挑水了，守护神听见了我们的难处。',
      heal:'那道圣光把伤口合上了，守护神真的在照看谷里。',
      bless:'金色的星灯罩住了洛安，守护神在护着他。',
      grove:'路边开出了能治伤的灵药花，是守护神的恩赐。',
      forest:'刚才还空着，转眼就长满了，守护神让山林缓过来了。',
      vein:'山石里亮起了晶簇，守护神给谷里添了矿脉。'
    }
    recall(w,words[k]??(violent?'天上有火落下来，得先躲开。':'那边亮了一下，像是守护神的手笔。'))
    if(violent)n.fearUntil=w.time+(n.trait==='谨慎'?14:7)
    if(!violent&&gentle.includes(k))recordDay(w,'禾音亲眼看见守护神的神迹，对守护神有了新的认识')
  }
  if(close&&violent)v.fear=Math.min(100,v.fear+6)
  if(!violent&&gentle.includes(k)){
    if(close){
      v.faith=Math.min(100,v.faith+(k==='heal'?18:11))
      v.fear=Math.max(0,v.fear-5)
    }else if(sees){
      v.faith=Math.min(100,v.faith+(k==='heal'?10:7))
      v.fear=Math.max(0,v.fear-3)
    }
  }
  for(const a of v.plots){
    if(dist(a,p)>radius+.65)continue
    if(k==='shower'&&a.kind==='field'&&v.crop>0){
      v.crop=Math.min(1,v.crop+.45)
      recordDay(w,'甘霖赶在麦收前落下，麦穗提前灌浆')
    }
    if(!violent||!a.hp)continue
    const ward=w.divine.blessedAt>=0&&w.time-w.divine.blessedAt<24&&dist(a,w.hero)<4
    const damage=ward?4:k==='rain'?34:22
    a.hp=Math.max(0,a.hp-damage)
    if(a.hp===0&&a.kind==='field')v.crop=0
    if(a.hp<70)v.rethink=Math.min(v.rethink,w.time+5)
    if(close){v.fear=Math.min(100,v.fear+12);v.faith=Math.max(0,v.faith-6)}
    recordDay(w,plotName(a)+(a.hp?'遭天火击伤':'倒塌，旧地基还在'))
  }
}
