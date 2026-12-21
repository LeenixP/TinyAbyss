import type { World } from './adventure'
import { adviceIds,goals,kinds,type Advice,type Mind } from './mind'
import { projectSteps,villageTitle } from './village-plan'
import { plotName } from './village-types'

type Memory=Mind['memories'][number]
type Conversation=Mind['history'][number]
const merchantEvents=['meet','rescue','gift','loss','trade','lamp','legacy','miracle'] as const
export type MerchantEvent=typeof merchantEvents[number]
type Entry<K>={kind:K,site:number,text:string,first:number,last:number,count:number}
type Exchange={
  id:Advice|'legacy',original:Conversation,recent:Conversation,count:number,helped:number,hurt:number
}
export type Chronicle={
  since:number,hero:Entry<Memory['kind']>[],merchant:Entry<MerchantEvent>[],guardian:Exchange[]
}
export function createChronicle():Chronicle{return {since:0,hero:[],merchant:[],guardian:[]}}

// 救援、交易可能是临时相助，也可能是完成目标，同一件事按内容合并。受伤和探索按地点归并。
function identity(item:Pick<Entry<string>,'kind'|'site'|'text'>){
  const kind=item.kind==='friend'?'achievement':item.kind
  return kind+'|'+item.site+'|'+(['discovery','danger','fall'].includes(kind)?'':item.text)
}
function append<K extends string>(rows:Entry<K>[],kind:K,site:number,text:string,time:number,max:number){
  const id=identity({kind,site,text})
  const item=rows.find(x=>identity(x)===id)
  if(item){
    item.last=time
    item.count++
  }else if(rows.length<max)rows.push({kind,site,text,first:time,last:time,count:1})
}
export function keepHero(w:World,m:Memory){
  if(m.importance<5&&m.kind!=='discovery')return
  const text=m.kind==='achievement'?m.text
    .replace(/^点亮第 \d+ 盏星灯/,'点亮守夜星灯')
    .replace(/^把 \d+ 处新地标/,'把新地标'):m.text
  append(w.chronicle.hero,m.kind,m.site,text,m.time,96)
}
export function keepMerchant(w:World,kind:MerchantEvent,text:string,site=-1){
  append(w.chronicle.merchant,kind,site,text,w.time,48)
}
export function keepExchange(w:World,id:Exchange['id'],line:Conversation){
  const list=w.chronicle.guardian
  const item=list.find(e=>e.id===id&&(id!=='legacy'||e.original.choice===line.choice))
  if(item){
    item.recent={...line}
    item.count++
  }else list.push({id,original:{...line},recent:{...line},count:1,helped:0,hurt:0})
}
export function keepOutcome(w:World,id:Advice,delta:number){
  const e=w.chronicle.guardian.find(a=>a.id===id)
  // 旧档可能保留了承诺，却已没有原对话。
  if(!e||e.helped+e.hurt>=e.count)return
  if(delta>0)e.helped++
  if(delta<0)e.hurt++
}
export function lingeringDoubt(w:World,id:Advice){
  const e=w.chronicle.guardian.find(a=>a.id===id)
  return e?Math.min(10,Math.max(0,e.hurt-e.helped)*6):0
}
export function routeLosses(w:World,site:number){
  return w.chronicle.merchant.find(a=>a.kind==='loss'&&a.site===site)?.count??0
}

// 只从已校验的短记忆回填；不补造相遇时刻、冒险经过或旧承诺的结果。
export function backfill(w:World){
  w.chronicle=createChronicle()
  w.chronicle.since=w.time
  for(const m of w.mind.memories.slice().reverse())keepHero(w,m)
  for(const e of w.society.memory.slice().reverse())append(w.chronicle.merchant,'legacy',-1,e.text,e.time,48)
  for(const h of w.mind.history.slice().reverse())if(h.choice!=='未回应')keepExchange(w,'legacy',h)
  return w.chronicle
}

// 检索至多一条长期事实，挤占原有记忆名额，不把档案正文或历史模型台词装入新请求。
export function recollect(w:World,actor:'hero'|'merchant',short:string[],limit:number){
  if(limit<=0)return []
  const c=w.chronicle,m=w.mind
  let fact:string|undefined
  if(actor==='merchant'){
    const kind=w.society.rescues>w.society.gifts?'rescue':'loss'
    fact=c.merchant.filter(e=>e.kind===kind).sort((a,b)=>b.last-a.last)[0]?.text
      ??c.merchant.find(e=>e.kind==='meet')?.text
  }else{
    const site=m.goal==='relic'||m.goal==='vigil'?2:w.site
    if(site>=0)fact=c.hero.find(e=>e.kind==='fall'&&e.site===site)?.text
      ??c.hero.find(e=>e.kind==='danger'&&e.site===site)?.text
    if(!fact&&w.society.met&&(m.goal==='rescue'||m.goal==='trade'))
      fact=c.hero.find(e=>e.kind==='gift')?.text??c.hero.find(e=>e.kind==='friend')?.text
    if(!fact&&m.advice){
      const goal=goals[m.advice.goal]
      fact=c.hero.find(e=>e.kind==='lesson'&&e.text.includes(goal))?.text
    }
  }
  const list=short.slice(0,limit)
  if(fact&&!list.includes(fact)&&(list.length<limit||limit>1)){
    if(list.length===limit)list.pop()
    list.push('往事 · '+fact)
  }
  return list
}

export function validateChronicle(w:World):boolean{
  const c=w.chronicle
  const keys=(o:object,fields:string[])=>!!o&&typeof o==='object'&&!Array.isArray(o)
    &&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k))
  const time=(n:number)=>Number.isFinite(n)&&n>=0&&n<=w.time
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff
  const text=(t:string)=>typeof t==='string'&&t.length>0&&t.length<100&&!/[<>\x00-\x1f]/.test(t)
  function validEntries(items:Entry<string>[],allowed:readonly string[],max:number){
    if(!Array.isArray(items)||items.length>max)return false
    const ids=new Set<string>()
    for(const e of items){
      if(!keys(e,['kind','site','first','last','count','text'])||!allowed.includes(e.kind)||!text(e.text)||
        !Number.isInteger(e.site)||e.site< -1||e.site>=w.sites.length||!time(e.first)||!time(e.last)||
        e.first>e.last||!count(e.count)||!e.count||e.count===1&&e.last!==e.first||ids.has(identity(e)))return false
      ids.add(identity(e))
    }
    return true
  }
  const validLine=(a:Conversation)=>keys(a,['time','question','choice','reply'])&&time(a.time)&&
    text(a.question)&&text(a.choice)&&text(a.reply)
  if(!keys(c,['since','hero','merchant','guardian'])||!time(c.since)||!validEntries(c.hero,kinds,96)||
    !validEntries(c.merchant,merchantEvents,48)||!Array.isArray(c.guardian)||c.guardian.length>adviceIds.length+24)return false
  if(c.merchant.some(e=>e.kind==='loss'?e.site<0:e.site!==-1)||
    c.merchant.reduce((n,e)=>n+(e.kind==='loss'?e.count:0),0)>w.society.losses)return false
  const ids=new Set<string>()
  let legacy=0
  for(const e of c.guardian){
    if(!keys(e,['id','original','recent','count','helped','hurt'])||
       !(e.id==='legacy'||adviceIds.includes(e.id))||!validLine(e.original)||!validLine(e.recent)||
       e.original.time>e.recent.time||!count(e.count)||!e.count||!count(e.helped)||!count(e.hurt)||e.helped+e.hurt>e.count)return false
    if(e.count===1&&(e.original.time!==e.recent.time||said(e.original)!==said(e.recent)))return false
    if(e.id==='legacy'&&++legacy>24)return false
    const id=e.id==='legacy'?'legacy|'+e.original.choice:e.id
    if(ids.has(id))return false
    ids.add(id)
  }
  return true
}

function stamp(t:number){
  const sec=Math.floor(Math.round(t*30)/30)
  return '第 '+(Math.floor(sec/150)+1)+' 天 '+sec%150+' 秒'
}
function said(line:Conversation){
  return (line.question==='守护者轻声询问'?'':'洛安「'+line.question+'」　')+
    '守护者「'+line.choice+'」　洛安「'+line.reply+'」'
}
export function archiveRows(w:World,actor:'hero'|'merchant'|'guardian'){
  const c=w.chronicle
  const times=(n:number,first:number)=>n>1?'　共 '+n+' 次，首记于'+stamp(first):''
  const rows=actor==='guardian'?c.guardian.map(e=>({
    time:e.recent.time,text:said(e.recent)+times(e.count,e.original.time)+(said(e.recent)!==said(e.original)?'　最初 '+said(e.original):'')+
      (e.helped||e.hurt?'　履约 '+e.helped+' 次，伤退 '+e.hurt+' 次':'')
  })):c[actor].map(e=>({time:e.last,text:e.text+times(e.count,e.first)}))
  return rows.sort((a,b)=>b.time-a.time)
}

// 外部文本按单行纯文字导出，不能插入图片、链接、标题或 HTML。
function plain(t:string){
  return t.replace(/[\x00-\x1f\x7f\u2028\u2029]/g,' ').replace(/[&<>"#*+!\[\]\\_~|:()`]/g,x=>'&#'+x.charCodeAt(0)+';')
}
export function markdown(w:World){
  const m=w.mind,s=w.society,c=w.chronicle,v=w.village,n=v.npc
  const lines=[
    '# 松灯谷 · 人生档案','',
    '种子 '+w.seed+'　·　'+stamp(w.time),'',
    '这是一份阅读副本。恢复世界请导入同批 JSON 存档。相似事件合并，时间标注最近一次。',''
  ]
  if(c.since)lines.push('旧档迁入于'+stamp(c.since)+'。迁入前的时间与次数以旧档尚存的记录为限。','')
  const chapter=(name:string,actor:'hero'|'merchant'|'guardian')=>{
    lines.push('### '+name,'')
    const rows=archiveRows(w,actor)
    for(const row of rows)lines.push('- '+stamp(row.time)+'　'+plain(row.text))
    if(!rows.length)lines.push('尚无记录。')
    lines.push('')
  }
  lines.push('## 洛安的旅途','',
    '等级 '+w.rank+'　·　完成心愿 '+m.completed+' 次　·　倒下 '+w.falls+' 次　·　守夜星灯 '+m.stars+' 次','',
    '勇气 '+m.traits.courage+'　·　好奇心 '+m.traits.curiosity+'　·　善意 '+m.traits.kindness+'　·　独立性 '+m.traits.independence,'',
    '当前心愿「'+goals[m.goal]+'」　'+m.plan.map(plain).join(' → '),'',
    '驿站 '+w.level+' 级　·　桥头灯 '+s.lamps+' 处　·　'+(w.bow?'已取得星枝弓':'旅人剑盾'),'')
  chapter('重要经历','hero')
  lines.push('## 守护者的神谕','','信任 '+m.trust+'。同类建议保留首次、最近回应与结果次数。未回答的询问仅保留在近期往来。','')
  chapter('交谈与承诺','guardian')
  lines.push('## 绮罗的商路','',
    (s.met?'与洛安相识，交情 '+s.bond:'尚未与洛安相识')+'　·　解围 '+s.rescues+' 次　·　谢礼 '+s.gifts+' 次　·　交易 '+s.trades+' 次　·　丢货 '+s.losses+' 次','')
  chapter('行商手记','merchant')
  lines.push('## 禾音的生活','',plain(n.goal)+'　·　'+plain(n.intent),'',
    (n.bond?'与洛安的交情 '+n.bond:'尚未结识洛安')+'　·　收获 '+n.harvests+' 回　·　交换 '+n.exchanges+' 回　·　帮工 '+n.helps+' 回','')
  for(const row of n.memory)lines.push('- '+stamp(row.time)+'　'+plain(row.text))
  lines.push('','## 松灯谷家园','')
  if(v.project)lines.push('计划「'+plain(villageTitle(w))+'」　'+plain(v.reason),'',projectSteps(w).map(plain).join(' → '),'')
  for(const p of v.plots)if(p.level)lines.push('- '+plotName(p)+'　耐久 '+p.hp+'　使用 '+p.uses+' 次')
  if(v.history.length){
    lines.push('','### 世界编年史','')
    for(const row of v.history)lines.push('- '+stamp(row.time)+'　'+plain(row.text))
  }
  lines.push('')
  return lines.join('\n')
}
