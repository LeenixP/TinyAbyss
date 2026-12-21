import type { createActor } from './index'

function ease(t:number){
  const x=Math.max(0,Math.min(1,t))
  return x*x*(3-2*x)
}

/** 接在 victory 姿态后。先看向门，再分两步转身，最后垂剑或把杖收回身侧。 */
export function faceExit(unit:ReturnType<typeof createActor>, hero:{x:number;z:number;facing:number},
  age:number,gate:number,priest:boolean) {
  const diff=Math.atan2(gate-hero.x,-4.95-hero.z)-hero.facing
  const yaw=Math.atan2(Math.sin(diff),Math.cos(diff))
  const turn=ease((age-.38)/.78)
  const {head,mainHand,offHand}=unit.sockets
  unit.root.rotation.y=hero.facing+yaw*turn
  head.rotation.y+=Math.max(-.64,Math.min(.64,yaw*(ease((age-.2)/.56)-turn)))
  for(const leg of head.parent!.children){
    if(leg.name!=='leg') continue
    const lead=leg.position.x*yaw>0
    const phase=(age-(lead?.33:.48))/.69
    // 大转角分为两次落脚，步幅随实际转角缩小。
    const step=ease(phase*2)
    const second=ease(phase*2-1)
    const delta=yaw*((step+second)*.5-turn)
    const x=leg.position.x
    leg.position.set(x*Math.cos(delta),.088*Math.min(1,Math.abs(yaw))*
      (Math.sin(Math.PI*step)+Math.sin(Math.PI*second)),-x*Math.sin(delta))
    leg.rotation.y+=delta
  }
  const rest=ease((age-.55)/.61)
  mainHand.rotation.x+=rest*(priest?-.21:.9)
  mainHand.parent!.rotation.z-=rest*(priest?.12:.26)
  offHand.parent!.rotation.x+=rest*(priest?.12:.26)
}
