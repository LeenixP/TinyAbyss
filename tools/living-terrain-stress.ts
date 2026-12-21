/** 极端地形：大量笔迹、叠加高度、平滑/复原、反复撤销、局部/全量重建一致与读档重演。 */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure'
import {aimStroke,cast,invalidTarget} from '../src/living/divine'
import {ground,makeLand,refreshLand,route,walkable,KNOWN_CELLS,type Land,type Point,type TerrainStroke} from '../src/living/map'
import {encode,restore} from '../src/living/save'

const known=Array(KNOWN_CELLS).fill(0)
const report=[]
const kinds=['ridge','canyon','smooth','erase'] as const
for(const seed of [42,987,123]){
  const l:Land=makeLand(seed),w=createWorld(l)
  assert.ok(cast(w,l,{kind:'creative',enabled:true}))
  let state=(seed^0x51f15e)>>>0
  const next=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296
  const totals:Record<string,any>={seed,accepted:0,rejected:0,undo:0,checks:0,roundTrips:0,steps:0,maxStrokes:0,ridge:0,canyon:0,smooth:0,erase:0,
    maxHeight:0,minHeight:0,startMs:Date.now()}
  const failures:string[]=[]
  const safe=():TerrainStroke=>{
    const kind=kinds[Math.floor(next()*kinds.length)]
    const x=-23+next()*5,z=14+next()*6,n=1+Math.floor(next()*5)
    const points:Point[]=[]
    for(let i=0;i<n;i++)points.push({x:x+(next()-.5)*2.4,z:z+(next()-.5)*1.8})
    return aimStroke(kind,points,next()<.5?1.5:2.5,1+Math.floor(next()*3))
  }
  const verifyRoutes=()=>{
    const people=[w.hero,w.society.merchant,w.village.npc,...w.actors.filter(a=>a.hp)]
    for(const p of people){
      assert.ok(walkable(l,p.x,p.z),'活物落入不可通行地形')
      for(const q of p.route)assert.ok(walkable(l,q.x,q.z),'路线节点不可通行')
    }
    for(const s of l.sites)assert.ok(route(l,l.sites[0],s).length>0,'地标被地形切断: '+s.name)
    for(const p of w.village.plots)if(p)assert.ok(route(l,l.sites[0],p).length>0,'地块被地形切断')
  }
  for(let round=0;round<110;round++){
    if(round%9===8){
      if(w.divine.undo.length){
        assert.ok(cast(w,l,{kind:'undo'}))
        totals.undo++
      }
      continue
    }
    const action=safe()
    const problem=invalidTarget(w,l,action)
    if(problem){totals.rejected++;continue}
    if(!cast(w,l,action)){totals.rejected++;continue}
    totals.accepted++;totals[action.kind]++
    totals.maxStrokes=Math.max(totals.maxStrokes,l.strokes.length)
    if(totals.accepted%12===0){
      const clone=structuredClone(l);refreshLand(clone)
      assert.deepEqual(l.edges,clone.edges,'局部重建与全量边不一致')
      assert.deepEqual(l.costs,clone.costs,'局部重建与全量代价不一致')
      totals.checks++
    }
    if(totals.accepted%15===0){
      const copy=restore(encode({w,known}))
      assert.deepEqual(copy.w,w)
      assert.deepEqual(copy.land.edges,l.edges)
      totals.roundTrips++
      verifyRoutes()
    }
    if(totals.accepted%20===0){
      for(let i=0;i<45;i++){step(w,l);totals.steps++}
      verifyRoutes()
    }
  }
  // 极限叠加：同一点连续抬升，再逐笔撤销回到叠加前。
  const peakPoint={x:-20,z:16}
  const beforePeak=ground(l,peakPoint.x,peakPoint.z),beforeStrokeCount=l.strokes.length,beforeUndo=w.divine.undo.length
  let stacked=0
  for(let i=0;i<10;i++){
    const action=aimStroke('ridge',[peakPoint],1.5,3)
    if(invalidTarget(w,l,action)||!cast(w,l,action))break
    stacked++
  }
  assert.ok(stacked>=6,'极限叠加应至少成功 6 次，实际 '+stacked)
  const top=ground(l,peakPoint.x,peakPoint.z)
  assert.ok(Number.isFinite(top)&&top>beforePeak+stacked*.8)
  const afterPeak=restore(encode({w,known}))
  assert.deepEqual(afterPeak.w,w)
  assert.deepEqual(afterPeak.land.edges,l.edges)
  for(let i=0;i<stacked;i++)assert.ok(cast(w,l,{kind:'undo'}))
  assert.equal(l.strokes.length,beforeStrokeCount)
  assert.ok(w.divine.undo.length<=32&&w.divine.undo.length>=beforeUndo-stacked)
  assert.ok(Math.abs(ground(l,peakPoint.x,peakPoint.z)-beforePeak)<1e-6)
  // 极端失败不会留下地形或扣费。
  const revised=w.divine.revision,strokes=l.strokes.length
  for(const bad of [
    aimStroke('ridge',[{x:-99,z:0}],1.5,1),
    aimStroke('canyon',[{x:-1,z:0},{x:1,z:0}],2.5,1),
    aimStroke('smooth',[{x:-14,z:4}],1.5,1),
    {kind:'erase',points:Array.from({length:49},(_,i)=>({x:-24+(i%24)*.5,z:18+Math.floor(i/24)*.5})),radius:1.5,strength:1} as any
  ])assert.ok(!cast(w,l,bad))
  assert.equal(w.divine.revision,revised);assert.equal(l.strokes.length,strokes)
  for(let i=0;i<240;i++){step(w,l);totals.steps++}
  verifyRoutes()
  let maxH=-Infinity,minH=Infinity
  for(let z=-28;z<=28;z+=2)for(let x=-44;x<=44;x+=2){
    if(!walkable(l,x,z))continue
    const h=ground(l,x,z);maxH=Math.max(maxH,h);minH=Math.min(minH,h)
  }
  totals.maxHeight=maxH;totals.minHeight=minH
  const raw=encode({w,known})
  assert.ok(new TextEncoder().encode(raw).length<400000,'存档超过上限')
  const back=restore(raw)
  assert.deepEqual(back.w,w)
  assert.deepEqual(back.land.edges,l.edges)
  for(const p of w.actors.filter(a=>a.hp))assert.ok(walkable(l,p.x,p.z))
  totals.bytes=new TextEncoder().encode(raw).length
  totals.points=l.strokes.reduce((n,s)=>n+s.points.length,0)
  totals.undoStack=w.divine.undo.length
  totals.ms=Date.now()-totals.startMs
  totals.failures=failures
  console.log(JSON.stringify(totals))
  report.push(totals)
}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/terrain-stress.json',JSON.stringify(report,null,2))
console.log('terrain stress ok',report.map((r:any)=>({seed:r.seed,accepted:r.accepted,undo:r.undo,strokes:r.maxStrokes,points:r.points,bytes:r.bytes,ms:r.ms})))
