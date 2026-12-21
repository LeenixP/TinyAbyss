import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {makeLand,KNOWN_CELLS} from '../src/living/map'
import {encode,restore,type Loaded} from '../src/living/save'
import {Vault,type VaultIO,type Binding} from '../src/living/vault'

const land=makeLand(42)
const fresh=():Loaded=>({land,id:crypto.randomUUID(),w:createWorld(land),known:Array(KNOWN_CELLS).fill(0)})
const world='世界.json',backup='上次备份.json',journal='人生档案.md'
const missing=()=>new DOMException('','NotFoundError')
class Folder {
  name='备份目录'
  data=new Map<string,string>()
  child?:Folder
  access:PermissionState='granted'
  fail=''
  requests=0
  async requestPermission(){this.requests++;return this.access}
  async queryPermission(){return this.access}
  async getDirectoryHandle(name:string,{create=false}={}){
    assert.equal(name,'TinyAbyss-松灯谷')
    if(!this.child&&!create)throw missing()
    this.child??=new Folder()
    this.child.name=name
    return this.child
  }
  async getFileHandle(name:string,{create=false}={}){
    assert.ok([world,backup,journal].includes(name))
    if(!this.data.has(name)&&!create)throw missing()
    return {
      getFile:async()=>new File([this.data.get(name)!],name),
      createWritable:async()=>{
        let next=''
        return {
          write:async(text:string)=>{next=text},
          close:async()=>{
            if(name===this.fail)throw new DOMException('','QuotaExceededError')
            this.data.set(name,next)
          },
          abort:async()=>{}
        }
      }
    }
  }
}
function setup(){
  const state={picked:new Folder(),linked:null as Binding|null,consent:true,now:0,confirmed:[] as string[]}
  const io:VaultIO={
    pick:async()=>state.picked as unknown as Binding['dir'],
    load:async()=>state.linked,
    store:async link=>{state.linked=link},
    confirm:msg=>{state.confirmed.push(msg);return state.consent},
    now:()=>state.now,
    lock:fn=>fn()
  }
  const open=()=>new Vault(w=>'# 见闻 '+w.time,()=>{},io)
  return {state,io,open}
}

test('首次授权只写专属目录，自动限频、手动保存与前一版恢复均有效',async()=>{
  const {state,open}=setup(),game=fresh(),v=open()
  state.picked.data.set(world,'私人文件')
  assert.equal(await v.bind(game),null)
  assert.ok(v.bound&&v.active)
  assert.equal(state.picked.data.get(world),'私人文件')
  const files=state.picked.child!.data
  const raw=encode(game)
  assert.equal(files.get(world),raw)
  assert.equal(files.get(journal),'# 见闻 0')
  step(game.w,land)
  state.now=29000
  await v.save(game)
  assert.equal(files.get(world),raw)
  assert.equal(await v.save(game,true),true)
  assert.equal(files.get(backup),raw)
  assert.deepEqual(restore(files.get(world)!).w,game.w)
  assert.equal(files.get(journal),'# 见闻 '+game.w.time)
  const last=encode(game)
  step(game.w,land);state.now+=30000
  assert.equal(await v.save(game),true)
  assert.equal(files.get(backup),last)
  assert.equal(files.get(world),encode(game))
  // 手动保存同一时刻不应把上一版也覆盖成当前进度。
  assert.equal(await v.save(game,true),true)
  assert.equal(files.get(backup),last)
  await v.detach()
  assert.ok(!v.bound&&!v.active&&!state.linked)
  assert.equal(files.get(world),encode(game))
})

test('跨浏览器选择原目录，拒绝恢复时保留原关联，确认后才能接续',async()=>{
  const a=setup(),b=setup()
  const original=fresh(),other=fresh(),v=b.open()
  step(original.w,land)
  await a.open().bind(original)
  await v.bind(other)
  const linked=b.state.linked
  b.state.picked=a.state.picked.child!
  b.state.consent=false
  assert.equal(await v.bind(other),null)
  assert.equal(b.state.linked,linked)
  assert.ok(v.active)
  assert.equal(b.state.picked.data.get(world),encode(original))
  b.state.consent=true
  const loaded=await v.bind(other)
  assert.ok(loaded&&!v.active)
  assert.equal(b.state.confirmed.length,2)
  assert.equal(encode(loaded),encode(original))
  await v.accept(loaded)
  assert.ok(v.active)
  step(loaded.w,loaded.land)
  assert.ok(await v.save(loaded,true))
  assert.equal(b.state.picked.data.get(world),encode(loaded))
})

test('恢复关联不自动申请权限，拒绝后可重连；不同世界和回退的旧浏览器不得覆盖',async()=>{
  const {open,state}=setup(),game=fresh(),v=open()
  const old=restore(encode(game))
  step(game.w,land)
  await v.bind(game)
  const folder=state.picked.child!
  folder.access='prompt'
  const next=open()
  await next.resume(game)
  assert.ok(next.bound&&!next.active)
  assert.equal(folder.requests,0)
  await next.reconnect(game)
  assert.equal(folder.requests,1)
  assert.ok(!next.active)
  folder.access='granted'
  await next.reconnect(game)
  assert.ok(next.active)
  const stale=open()
  await stale.resume(old)
  assert.ok(!stale.active)
  assert.equal(await stale.save(old,true),false)
  const alien=open()
  await alien.resume(fresh())
  assert.ok(!alien.active)
  assert.equal(await next.save(fresh(),true),false)
  assert.equal(folder.data.get(world),encode(game))
})

test('外部改动、双窗写入或停写后不覆盖磁盘文件',async()=>{
  for(const file of [world,backup,journal]){
    const {state,open}=setup(),game=fresh(),v=open()
    await v.bind(game)
    const files=state.picked.child!.data
    step(game.w,land);await v.save(game,true)
    files.set(file,'外部编辑')
    const copy=new Map(files)
    step(game.w,land)
    assert.equal(await v.save(game,true),false)
    assert.ok(!v.active)
    assert.deepEqual(files,copy)
  }
  const {open}=setup(),v=open(),next=open(),game=fresh()
  await v.bind(game)
  await next.resume(game)
  step(game.w,land)
  assert.ok(await v.save(game,true))
  step(game.w,land)
  assert.equal(await next.save(game,true),false)
  v.stop()
  assert.equal(await v.save(game,true),false)
})

test('坏主档回退至上次完整进度，损坏原件及既有非游戏文件不回写',async()=>{
  const {state,open}=setup(),game=fresh(),v=open()
  const old=encode(game)
  await v.bind(game)
  step(game.w,land);await v.save(game,true)
  const files=state.picked.child!.data
  files.set(world,'损坏')
  const loaded=await v.load()
  assert.ok(loaded)
  assert.equal(encode(loaded),old)
  await v.accept(loaded)
  assert.ok(!v.active)
  assert.equal(await v.save(loaded,true),false)
  assert.equal(files.get(world),'损坏')
  files.set(backup,'坏备份')
  const before=new Map(files)
  assert.equal(await open().bind(fresh()),null)
  assert.deepEqual(files,before)
})

test('同世界两份快照被倒置时，优先恢复较新的存档且不覆盖原目录',async()=>{
  const {state,open}=setup(),game=fresh(),v=open()
  await v.bind(game)
  const files=state.picked.child!.data
  step(game.w,land)
  files.set(backup,encode(game))
  const original=new Map(files)
  const candidate=await v.load()
  assert.ok(candidate)
  assert.equal(encode(candidate),encode(game))
  assert.match(state.confirmed.at(-1)!,/较新/)
  await v.accept(candidate)
  assert.ok(!v.active)
  assert.deepEqual(files,original)
})

test('写入中断时有可读快照，IndexedDB 不可用时仍能在当前页面操作',async()=>{
  const {io,state,open}=setup(),game=fresh(),v=open()
  io.store=async()=>{throw Error()}
  await v.bind(game)
  assert.ok(v.active)
  assert.match(v.status,/本次|本页/)
  const f=state.picked.child!,raw=encode(game)
  f.fail=world
  step(game.w,land)
  assert.equal(await v.save(game,true),false)
  assert.ok(!v.active)
  assert.equal(f.data.get(world),raw)
  assert.equal(f.data.get(backup),raw)
})

test('相同世界 ID 但磁盘被修改，重开后不可自动写回；取消选择不影响现有备份',async()=>{
  const {io,state,open}=setup(),game=fresh(),v=open()
  await v.bind(game)
  const original=v.status
  io.pick=async()=>{throw new DOMException('','AbortError')}
  await v.bind(game)
  assert.ok(v.active)
  assert.equal(v.status,original)
  const files=state.picked.child!.data
  files.set(journal,'玩家添加的私人备忘')
  const next=open()
  await next.resume(game)
  assert.ok(!next.active)
  await next.save(game,true)
  assert.equal(files.get(journal),'玩家添加的私人备忘')
})

test('同一时刻只有一个目录事务，断开后迟到的自动保存作废',async()=>{
  const {io,state,open}=setup(),game=fresh(),v=open()
  await v.bind(game)
  const original=encode(game)
  let again!:()=>void
  io.lock=fn=>new Promise<void>((yes,no)=>{again=()=>fn().then(yes,no)})
  step(game.w,land)
  const write=v.save(game,true)
  assert.equal(await v.save(game,true),false)
  await v.detach()
  while(!again)await new Promise(r=>setImmediate(r))
  again()
  assert.equal(await write,false)
  assert.equal(state.picked.child!.data.get(world),original)
  assert.ok(!state.linked&&!v.active)
})

test('重开时在读取关联期间推进模拟也不会盖过磁盘上的更晚进度，权限撤销后停止写入',async()=>{
  const {state,open}=setup(),browser=fresh(),disk=restore(encode(browser)),v=open(),stale=open()
  step(disk.w,land)
  await v.bind(disk)
  const resumed=stale.resume(browser)
  step(browser.w,land)
  step(browser.w,land)
  await resumed
  assert.ok(!stale.active)
  const folder=state.picked.child!
  folder.access='denied'
  step(disk.w,land)
  assert.equal(await v.save(disk,true),false)
  assert.ok(!v.active)
  assert.equal(folder.requests,0)
  assert.equal(folder.data.has(backup),false)
})
