import type {World} from './adventure'
import {encode,restore,MAX_SAVE_BYTES,type Loaded} from './save'

// 只有在玩家选择的专属目录内操作这三个固定文件。Markdown 永不作为可信输入。
const folder='TinyAbyss-松灯谷'
const json='世界.json',previous='上次备份.json',memo='人生档案.md'
const permission={mode:'readwrite'} as const
type Directory=FileSystemDirectoryHandle & {
  queryPermission(p:typeof permission):Promise<PermissionState>
  requestPermission(p:typeof permission):Promise<PermissionState>
}
type Picker=(options:{mode:'readwrite',id:string})=>Promise<Directory>
export type Binding={dir:Directory,id:string,stamp:string}
export type VaultIO={
  pick:Picker,load:()=>Promise<Binding|null>,store:(b:Binding|null)=>Promise<void>,
  now:()=>number,confirm:(msg:string)=>boolean,lock:(fn:()=>Promise<void>)=>Promise<void>
}
type Files={world:string|null,backup:string|null,markdown:string|null}
type Pending={dir:Directory,files:Files,game:Loaded,writable:boolean}
const same=(a:Files,b:Files)=>a.world===b.world&&a.backup===b.backup&&a.markdown===b.markdown

// 只持久化目录句柄、世界 ID 与最近一次完整写入的摘要，不在启动时弹出权限请求。
function association(binding?:Binding|null){
  return new Promise<Binding|null>((resolve,reject)=>{
    const open=indexedDB.open('TinyAbyss.Living.Vault',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('bindings')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      try{
        const tx=db.transaction('bindings',binding===undefined?'readonly':'readwrite')
        const store=tx.objectStore('bindings'),key=location.pathname
        const req=binding===undefined?store.get(key):binding?store.put(binding,key):store.delete(key)
        tx.oncomplete=()=>resolve(binding===undefined?req.result??null:null)
        tx.onabort=()=>reject(tx.error)
      }catch(e){reject(e)}
      finally{db.close()}
    }
  })
}
function browser():VaultIO|null{
  if(typeof window==='undefined')return null
  const picker=(window as Window&{showDirectoryPicker?:Picker}).showDirectoryPicker
  if(!picker||!window.isSecureContext)return null
  return {
    pick:picker.bind(window),load:()=>association(),store:async b=>{await association(b)},
    now:()=>performance.now(),confirm:msg=>window.confirm(msg),
    lock:async fn=>{await navigator.locks.request('tiny-abyss.living.vault',fn)}
  }
}
async function stamp(files:Files){
  const data=new TextEncoder().encode(JSON.stringify(files))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).join('.')
}
async function read(dir:Directory,name:string){
  try{
    const file=await (await dir.getFileHandle(name)).getFile()
    if(file.size>(name===memo?4:1)*MAX_SAVE_BYTES)return '' // 视为损坏，禁止覆盖
    return await file.text()
  }catch(e){
    if(e instanceof DOMException&&e.name==='NotFoundError')return null
    throw e
  }
}
async function inspect(dir:Directory):Promise<Files>{
  const [world,backup,markdown]=await Promise.all([json,previous,memo].map(name=>read(dir,name)))
  return {world,backup,markdown}
}
function valid(raw:string|null){
  try{return raw?restore(raw):null}catch{return null}
}
class VaultError extends Error {}
function reason(e:unknown){
  if(e instanceof VaultError)return e.message
  if(e instanceof DOMException){
    if(e.name==='AbortError')return '已取消选择'
    if(e.name==='NotAllowedError'||e.name==='SecurityError')return '目录未授权，请重新连接'
    if(e.name==='QuotaExceededError')return '写入失败，请检查磁盘空间'
  }
  return '目录操作失败，请检查文件或重新授权'
}
const conflict='备份已被改动，已停写。请先恢复或另选空目录'
export class Vault{
  private link:Binding|null=null
  private expected:Files|null=null
  private pending:Pending|null=null
  private opening:{time:number,raw:string}|null=null
  private last=-Infinity
  private epoch=0
  private stopped=false
  private transient=false
  private message=''
  busy=false
  get supported(){return !!this.io}
  get bound(){return !!this.link}
  get active(){return !!this.link&&!!this.expected&&!this.stopped}
  get status(){
    if(!this.io)return '浏览器不支持目录备份，可手动导出 JSON'
    if(this.stopped)return '多窗口冲突，目录已停写'
    if(this.busy)return '正在处理目录备份…'
    return (this.message||'未关联目录')+(this.transient?' · 关联仅本页有效':'')
  }
  constructor(private markdown:(w:World)=>string,private notify:()=>void,private io:VaultIO|null=browser()){}

  private async perform<T>(fallback:T,action:(io:VaultIO,epoch:number)=>Promise<T>){
    if(!this.io||this.busy||this.stopped)return fallback
    const epoch=this.epoch
    this.busy=true
    this.notify()
    try{
      const value=await action(this.io,epoch)
      return epoch===this.epoch?value:fallback
    }catch(e){
      if(epoch===this.epoch&&!(e instanceof DOMException&&e.name==='AbortError'&&this.active))this.message=reason(e)
      return fallback
    }finally{
      this.busy=false
      this.notify()
    }
  }
  private async remember(link:Binding|null){
    try{await this.io!.store(link);this.transient=false}
    catch{this.transient=true}
  }
  private ready(dir:Directory,files:Files,id:string,digest:string,seconds:number){
    this.link={dir,id,stamp:digest}
    this.expected=files
    this.opening=null
    this.last=this.io!.now()
    this.message=folder+' · 已保存至第 '+(Math.floor(seconds/150)+1)+' 天 · 每 30 秒备份'
  }
  private async verify(game:Loaded,epoch:number,ask:boolean){
    const link=this.link
    if(!link)return
    const {dir,id}=link
    const start=this.opening??{time:game.w.time,raw:encode(game)}
    this.expected=null
    if(id!==game.id){this.message='目录属于其他世界，请手动恢复或另选目录';return}
    const granted=ask?await dir.requestPermission(permission):await dir.queryPermission(permission)
    if(granted!=='granted'){this.message='目录待授权，请点击重新连接';return}
    const files=await inspect(dir)
    const latest=valid(files.world)
    if(!latest||latest.id!==id||await stamp(files)!==link.stamp||latest.w.time>start.time||
      (latest.w.time===start.time&&encode(latest)!==start.raw)){
      this.message=conflict
      return
    }
    if(epoch===this.epoch)this.ready(dir,files,id,link.stamp,latest.w.time)
  }
  resume(game:Loaded){
    return this.perform(undefined,async(io,epoch)=>{
      // 等待数据库和授权期间世界仍会前进，须按最初载入的进度检查旧窗口。
      const start={time:game.w.time,raw:encode(game)}
      const link=await io.load()
      if(!link||epoch!==this.epoch)return
      this.opening=start
      this.link=link
      await this.verify(game,epoch,false)
    })
  }
  reconnect(game:Loaded){
    return this.perform(undefined,async(_,epoch)=>this.verify(game,epoch,true))
  }
  private async offer(dir:Directory,files:Files,epoch:number){
    const current=valid(files.world),prior=valid(files.backup)
    // 文件复制会改变系统修改时间。同一世界以模拟进度判断新旧，不跨世界比较。
    const reversed=current?.id&&prior?.id===current.id&&prior.w.time>current.w.time
    const game=reversed?prior:current??prior
    if(!game)throw new VaultError('没有可恢复的有效快照，已保护原件。请另选空目录')
    // 如果另一文件损坏、跨世界，或玩家手改了 Markdown，只允许读取。
    const writable=!reversed&&!!current&&!!game.id&&(files.backup===null||!!prior&&prior.id===game.id)&&
      (files.markdown===null||files.markdown===this.markdown(game.w))
    const detail='种子 '+game.w.seed+' · 第 '+(Math.floor(game.w.time/150)+1)+' 天 · '+game.w.trips+' 趟入库'
    const source=reversed?'上次备份较新，将恢复该版本。':current?'目录已有世界。':'主档不可用，将使用上次备份。'
    const prompt=source+'\n'+detail+
      '\n恢复会替换当前进度。'+(writable?'之后自动备份至此目录。':'档案有差异，原目录只读，请另选空目录备份。')+'\n确认恢复吗？'
    if(epoch!==this.epoch||!this.io!.confirm(prompt))return null
    this.expected=null
    this.pending={dir,files,game,writable}
    this.message='等待恢复进度'
    return game
  }
  bind(game:Loaded){
    return this.perform<Loaded|null>(null,async(io,epoch)=>{
      const selected=await io.pick({mode:'readwrite',id:'tiny-abyss-valley'})
      if(epoch!==this.epoch)return null
      const dir=selected.name===folder?selected:await selected.getDirectoryHandle(folder,{create:true}) as Directory
      const files=await inspect(dir)
      if(Object.values(files).some(value=>value!==null))return this.offer(dir,files,epoch)
      await this.commit(game,dir,files,epoch)
      return null
    })
  }
  load(){
    return this.perform<Loaded|null>(null,async(_,epoch)=>{
      const dir=this.link?.dir
      if(!dir)return null
      if(await dir.requestPermission(permission)!=='granted')throw new VaultError('未授权读取备份目录')
      return this.offer(dir,await inspect(dir),epoch)
    })
  }
  async accept(game:Loaded){
    const p=this.pending
    if(!p||p.game!==game||this.stopped)return
    this.pending=null
    if(!p.writable||!game.id){
      await this.detach()
      this.message='已从备份恢复，保留原件。请另选空目录'
      this.notify()
      return
    }
    await this.perform(undefined,async(_,epoch)=>{
      const digest=await stamp(p.files)
      if(epoch!==this.epoch)return
      this.ready(p.dir,p.files,game.id!,digest,game.w.time)
      await this.remember(this.link)
    })
  }
  private async commit(game:Loaded,dir:Directory,old:Files,epoch:number){
    const io=this.io!,id=game.id
    if(!id)throw new VaultError('缺少世界标识，已停写')
    // 在同一同步边界取快照，确保写盘期间世界继续运行不会造成双层档案错位。
    const seconds=game.w.time
    const world=encode(game),markdown=this.markdown(game.w)
    if(new Blob([world]).size>MAX_SAVE_BYTES||new Blob([markdown]).size>MAX_SAVE_BYTES*4)throw new VaultError('备份超出容量，已停写')
    const files={world,backup:old.world,markdown}
    const digest=await stamp(files)
    await io.lock(async()=>{
      const check=()=>{if(epoch!==this.epoch)throw new VaultError('已取消备份')}
      check()
      if(await dir.queryPermission(permission)!=='granted')throw new VaultError('目录待授权，请点击重新连接')
      if(!same(await inspect(dir),old))throw new VaultError(conflict)
      check()
      if(old.world===world&&old.markdown===markdown){
        this.last=io.now()
        return
      }
      async function put(name:string,text:string){
        check()
        const file=await dir.getFileHandle(name,{create:true})
        const stream=await file.createWritable({mode:'exclusive'} as FileSystemCreateWritableOptions)
        try{
          check()
          await stream.write(text)
          check()
          await stream.close()
        }catch(e){
          await stream.abort().catch(()=>{})
          throw e
        }
      }
      if(old.world!==null)await put(previous,old.world)
      await put(json,world)
      if(old.markdown!==markdown)await put(memo,markdown)
      check()
      this.ready(dir,files,id,digest,seconds)
      await this.remember(this.link)
    })
  }
  save(game:Loaded,force=false){
    if(!this.active||!force&&this.io!.now()-this.last<30000)return Promise.resolve(false)
    return this.perform(false,async(_,epoch)=>{
      const current=this.link!,old=this.expected!
      try{
        if(current.id!==game.id)throw new VaultError('世界已切换，目录已停写')
        await this.commit(game,current.dir,old,epoch)
        return true
      }catch(e){
        this.expected=null
        throw e
      }
    })
  }
  stop(){
    if(this.stopped)return
    this.epoch++
    this.stopped=true
    this.expected=this.pending=null
    this.notify()
  }
  async detach(){
    this.epoch++
    this.opening=null
    this.link=this.expected=this.pending=null
    this.message='已解除目录关联，文件仍保留'
    if(this.io)await this.remember(null)
    this.notify()
  }
}
