import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld,step } from '../src/living/adventure'
import { makeLand,KNOWN_CELLS} from '../src/living/map'
import { restore,encode,chart,Session,KEY,MANUAL } from '../src/living/save'

test('旧版 JSON 迁移关系与既有记忆，新版带长期档案和独立世界标识',()=>{
  const land=makeLand(42),w=createWorld(land),known=Array(KNOWN_CELLS).fill(0)
  for(let i=0;i<30*100;i++){step(w,land);chart(known,w.hero)}
  const legacy=JSON.parse(encode({w,known}))
  legacy.version=2
  legacy.known=Array(384).fill(0)
  legacy.w.sites=legacy.w.sites.slice(0,13)
  legacy.w.actors=legacy.w.actors.slice(0,13)
  delete legacy.w.village
  delete legacy.w.chronicle
  delete legacy.w.divine
  const migrated=restore(JSON.stringify(legacy))
  assert.deepEqual(migrated.w.society,w.society)
  assert.deepEqual(migrated.w.mind,w.mind)
  assert.ok(migrated.w.chronicle)
  const id='cbfd1881-d598-4a70-b4c1-aaa1095ae567'
  const data=JSON.parse(encode({...migrated,id}))
  assert.equal(data.version,11)
  const copy=restore(JSON.stringify(data))
  assert.equal(copy.id,id)
  assert.deepEqual(copy.w,migrated.w)
  for(const change of [{id:'<bad>'},{id:7},{version:1},{w:{...data.w,chronicle:null}}])
    assert.throws(()=>restore(JSON.stringify({...data,...change})))
})

test('手动保存点独立于自动存档，读回不重置记忆，冲突窗口不能覆盖',()=>{
  const store=new Map<string,string>()
  const api={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)}
  const a=new Session(api),stale=new Session(api)
  const land=makeLand(42),w=createWorld(land),known=Array(KNOWN_CELLS).fill(0)
  const game={land,w,known}
  for(let n=0;n<3000;n++)step(w,land)
  const saved=structuredClone(w)
  assert.ok(a.savePoint(game))
  for(let n=0;n<900;n++)step(w,land)
  assert.ok(a.save(game))
  assert.equal(stale.savePoint(game),false)
  assert.equal(stale.status,'conflict')
  assert.deepEqual(new Session(api).initial!.w,w)
  assert.deepEqual(new Session(api).point()!.w,saved)
  assert.notEqual(store.get(KEY),store.get(MANUAL))
  store.set(MANUAL,'not JSON')
  assert.throws(()=>a.point())
  assert.deepEqual(new Session(api).initial!.w,w)
})

test('世界与途中的决策完整恢复，继续冒险与原进程一致',()=>{
  const land=makeLand(42),w=createWorld(land),known=Array(KNOWN_CELLS).fill(0)
  let shots=0
  for(let i=0;i<6000;i++){
    step(w,land)
    chart(known,w.hero)
    if(i%310===0||w.arrows.length&&shots<4){
      if(w.arrows.length)shots++
      const other=restore(encode({w,known}))
      assert.deepEqual(other.known,known)
      assert.deepEqual(other.w,w)
      const clone=structuredClone(w)
      for(let k=0;k<120;k++){step(clone,land);step(other.w,other.land)}
      assert.deepEqual(other.w,clone)
    }
  }
  assert.ok(shots)
})
test('拒绝错版、非法角色、非法目标和损坏的探索数据',()=>{
  const w=createWorld(makeLand(38)), known=Array(KNOWN_CELLS).fill(0)
  for(const change of [(v:any)=>v.version--,(v:any)=>v.w.actors.pop(),(v:any)=>v.w.site=123,
    (v:any)=>v.w.hero.x=50,(v:any)=>v.w.hero.target=222,(v:any)=>v.w.hero.route=[null],
    (v:any)=>v.w.weapon='bow',(v:any)=>v.w.stock.wood=-1,(v:any)=>v.known[0]=8]){
    const v=JSON.parse(encode({w,known}))
    change(v)
    assert.throws(()=>restore(JSON.stringify(v)))
  }
  assert.throws(()=>restore('{"v":1}'))
})
test('过期窗口停止写入，坏档原样保留，存储受限可导出',()=>{
  const store=new Map<string,string>([['tiny-abyss','旧档']])
  const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)}
  const a=new Session(storage),b=new Session(storage)
  const data={w:createWorld(makeLand(23)),known:Array(KNOWN_CELLS).fill(0)}
  assert.equal(a.save(data),true)
  assert.equal(b.save(data),false)
  assert.equal(b.status,'conflict')
  store.set(KEY,'错误')
  const c=new Session(storage)
  assert.equal(c.save(data),false)
  assert.equal(store.get(KEY),'错误')
  assert.equal(store.get('tiny-abyss'),'旧档')
  assert.equal(new Session(null).save(data),false)
})
