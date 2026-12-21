import type {Point} from './map'

export const kinds=['house','field','store','bench','shrine','tower','market'] as const
export type Kind=typeof kinds[number]
export const names={
  house:['松木屋','石木暖居'],field:['麦田','梯田'],store:['储物棚','谷仓'],
  bench:['工作台','木工坊'],shrine:['星愿龛'],tower:['守望塔'],market:['风铃粮亭']
}
export type Load={wood:number,ore:number}
export type Plot=Point & Load & {
  kind:Kind,level:number,stage:number,work:number,hp:number,uses:number,finished:number,usedAt:number
}
export const plotName=(p:Plot)=>names[p.kind][Math.max(0,p.level-1)]
export const door=(p:Point)=>({x:p.x,z:p.z+1.85})
export const motions=['idle','carry','drop','clear','build','sleep','eat','craft','pray','talk','sow','harvest','chop','mine','gather','flee','walk','rest'] as const
export type Motion=typeof motions[number]
export type Moment={time:number,text:string}
export type Farmer=Point & {
  id:101,facing:number,route:Point[],action:Motion,since:number,until:number,
  intent:string,goal:string,thought:string,trait:'热心'|'谨慎',site:number,
  hunger:number,fatigue:number,food:number,herb:number,wood:number,bond:number,coins:number,
  bread:number,parcels:number,harvests:number,exchanges:number,helps:number,memory:Moment[],fearUntil:number,tradeAt:number
}
export const jobs=['haul','work','sleep','eat','craft','pray','store','fetch'] as const
export type Job=typeof jobs[number]
export type Village={
  plots:Plot[],project:Kind|null,reason:string,repair:boolean,started:number,rethink:number,
  motion:Motion,since:number,job:Job|null,carry:Load,worked:number,interrupted:number,
  hunger:number,fatigue:number,food:number,tools:number,crop:number,
  faith:number,fear:number,history:Moment[],npc:Farmer,missed:number,
  spent:Load,raised:number,repairs:number,meals:number,pauses:number,
  cache:Load,lastPrayer:number,rested:number
}
