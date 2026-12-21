import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Mesh, Vector3 } from 'three'
import { lotModel } from '../src/living/scenery-lots'
import { traveller } from '../src/living/cast-travellers'
import type { Pose } from '../src/living/cast'

const pose:Pose={age:0,t:0,phase:0,move:0,wind:0,hit:0,hurt:0,down:0,shoot:0,gather:0,
  rest:0,drink:0,bowEquipped:false,alert:0}

test('木屋逐步出现地基、骨架、墙、屋顶，升级加高；静物只有受光与灯火两批',()=>{
  const stages=[0,1,2,3,4].map(stage=>lotModel('house',1,stage))
  const height=(g:Group)=>new Box3().setFromObject(g).max.y
  const count=(g:Group)=>(g.children[0] as Mesh).geometry.attributes.position.count
  assert.ok(height(stages[2])>height(stages[1])+.8)
  assert.ok(count(stages[3])>count(stages[2]))
  assert.ok(count(stages[4])>count(stages[3]))
  assert.ok(height(lotModel('house',2,4))>height(stages[4]))
  for(const group of stages){
    assert.ok(group.children.length<=2)
    assert.ok(count(group)>0&&count(group)<12000)
    assert.ok(Number.isFinite(height(group)))
  }
})

test('施工时工具跟手落下，搬运时收起刀弓，战斗时卸下货物',()=>{
  const root=new Group(),draw=traveller(root,true,false)
  const part=(name:string)=>root.getObjectByName(name)!
  const top=()=>part('mallet').localToWorld(new Vector3(0,.56,0)).y
  const heights=[]
  for(let i=0;i<30;i++){
    draw({...pose,age:i/30,t:i/30,job:'build'})
    heights.push(top())
  }
  assert.ok(Math.max(...heights)-Math.min(...heights)>.65)
  assert.ok(part('mallet').visible&&!part('blade').visible)
  draw({...pose,cargo:'wood',move:1,bowEquipped:true})
  assert.ok(part('logs').visible&&!part('bow').visible&&!part('mallet').visible)
  draw({...pose,alert:1,wind:1})
  assert.ok(part('blade').visible&&!part('logs').visible)
})
