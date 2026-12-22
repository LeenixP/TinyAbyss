import { defaults, economyDefaults, endpoint, Provider, reasoningEfforts, type ModelConfig } from './provider'
import { setFrequency } from './oracle'
import { KEY } from './save'
import type { World } from './adventure'
import { el, text } from './hud'

// 与世界进度、导出、决策回放分开。记住信息只是预填，打开新页面仍需明确同意联网。
const intro=KEY+'.welcome'
const pref=KEY+'.wisdom'
const secret=KEY+'.secret'
const modes={offline:'本地',economy:'节约',dialogue:'仅对话',standard:'标准',immersive:'沉浸'}
const efforts={auto:'自动 · 按任务选择',default:'默认',low:'low',medium:'medium',high:'high'}
const states={offline:'本地',ready:'待连接',connected:'已连接',thinking:'思考中',unavailable:'不可用',fallback:'已回退',budget:'额度用尽'}
const initial=():ModelConfig=>({...defaults,...economyDefaults,mode:'economy'})
const input=(id:string)=>el('llm-'+id) as HTMLInputElement
const field=(id:string,label:string,min:number,max:number,step=1)=>
  `<label>${label}<input id="llm-${id}" type="number" min="${min}" max="${max}" step="${step}" required></label>`
const check=(id:string,label:string)=>`<label><input id="llm-${id}" type="checkbox">${label}</label>`
const numberFields={temperature:'temperature',tokens:'maxTokens',timeout:'timeout',interval:'interval',
  hourly:'hourly',budget:'contextBudget',memory:'memoryCount',calls:'dailyCalls','daily-tokens':'dailyTokens',pending:'pendingLimit'} as const
const boxFields={manual:'manual',npc:'allowNPC',modern:'modernLimit',retry:'compatRetry'} as const

const crest=`<svg class="lantern" viewBox="0 0 180 58" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">
  <path d="M2 32h62l7-7m38 0 7 7h62M34 24h24l10-10m44 0 10 10h24" opacity=".43"/>
  <path d="M90 1l19 26-19 29-19-29zM82 17h16l7 7H75zM78 24l3 16 9 4 9-4 3-16z" stroke-width="1.4"/>
  <path d="M86 17v-3a4 4 0 0 1 8 0v3M81 40h18M90 27q1 5 6 6-5 0-6 6-1-6-6-6 5-1 6-6Z" fill="#ffde8d"/>
  <path d="M20 29l3 3-3 3-3-3zm140 0 3 3-3 3-3-3zM53 8v9m-4-4h8m70-5v9m-4-4h8" stroke-width="1.5"/>
</svg>`

function markup(welcome:boolean){
  return `<div data-provider>
    ${welcome?`<div class="welcome">${crest}<h2 id="intro-title">松灯谷 · 守护神</h2>
      <p class="lead">你是这片谷地的守护神。洛安、禾音与绮罗会在这里自主生活。</p>
      <ul class="guide">
        <li><b>观察</b>拖动平移，滚轮缩放，点选生灵跟拍</li>
        <li><b>引导</b>点击洛安，用神谕影响他的抉择</li>
        <li><b>改变</b>用神力重塑山河、呼风唤雨</li>
      </ul>
      <p class="sub">不连接模型也能完整游玩。想听角色用自己的话讲述经历，可在下方连接智慧。</p></div>`:
      '<output id="llm-status" aria-live="polite"></output>'}
    <div class="endpoint">
      <label>API 请求地址 <small>Base URL</small><input id="llm-url" type="url" placeholder="https://…/v1" autocomplete="off" spellcheck="false" maxlength="2048" required></label>
      <small id="llm-preview"></small>
      <label>API Key
        <span class="keybox"><input id="llm-key" type="password" placeholder="免认证服务可留空" autocomplete="new-password" spellcheck="false" maxlength="2048">
        <button id="llm-show" type="button" aria-pressed="false">显示</button></span>
      </label>
      <label>模型名称 <small>Model ID</small><input id="llm-model" type="text" placeholder="服务提供的模型 ID" autocomplete="off" spellcheck="false" required maxlength="160"></label>
    </div>
    <div class="privacy">${check('remember','记住地址与模型')}${check('save-key','本地保存密钥')}</div>
    <small id="llm-risk" hidden>密钥以明文保存在浏览器中。共用设备请勿开启。</small>
    <details id="llm-advanced"><summary>高级设置与用量</summary>
      <label>思考模式<select id="llm-mode">
        <option value="economy">节约 · 本地选项，按需回应</option><option value="dialogue">仅对话</option>
        <option value="standard">标准 · 加入发现</option><option value="immersive">沉浸 · 加入规划</option>
      </select></label>
      <label>思考强度<select id="llm-effort" aria-describedby="llm-effort-help">
        ${reasoningEfforts.map(k=>`<option value="${k}">${efforts[k]}</option>`).join('')}
      </select></label>
      <small id="llm-effort-help">自动时重大取舍用 high。节约模式下的普通任务用 low 或关闭思考。「默认」交给服务决定。</small>
      <label>节约模式 · 自动档普通任务<select id="llm-fast">
        <option value="auto">直连 DeepSeek 时关闭思考</option>
        <option value="enabled">兼容网关也关闭思考</option>
        <option value="never">始终保留 low</option>
      </select></label>
      <small>网关需支持 thinking.type。连接测试也会使用此设置。游戏内手动档位和紧急任务不受影响。</small>
      <div class="numbers">
        ${field('temperature','温度',0,2,.01)}${field('tokens','最大输出 Token',64,8192)}
        ${field('timeout','超时秒数',1,120)}${field('interval','自动间隔秒数',1,3600)}
        ${field('hourly','每小时自动上限',1,360)}${field('budget','上下文字节上限',1024,32768)}
        ${field('memory','记忆检索条数',0,12)}${field('calls','每日调用预算',0,10000)}
        ${field('daily-tokens','每日 Token 预算',0,10000000)}
        ${field('pending','并发任务上限',1,4)}
      </div>
      <small>每日预算填 0 表示不限。发送前按字节与输出上限预留，未报告用量时保留估算。并发含排队。节约模式点选后才请求回应，每 10 秒至多一次。</small>
      <label>调用失败时<select id="llm-fallback"><option value="backoff">本地决策，退避后接受新事件</option>
        <option value="suspend">本地决策，暂停联网至重新应用</option></select></label>
      ${check('manual','将上方地址作为完整请求地址')}
      ${check('modern','使用 max_completion_tokens')}
      ${check('retry','不支持可选参数时，保留输出上限重试一次')}
      ${check('npc','允许重要人物共用额度')}
      ${check('active','允许洛安主动询问')}
      <div id="llm-stats"></div>
      <p>浏览器直连需要服务允许跨域。可选用本机网关保管密钥。用法见 LIVING_API.md。</p>
    </details>
    <p class="consent">测试只发送简短问候。保存即同意向上方服务发送角色状态、见闻、记忆摘要与对话，可能产生费用。</p>
    <small id="llm-storage" hidden>无法保存浏览器偏好。配置仅本页有效，下次可能再次显示引导。</small>
    ${welcome?'':'<small>重新打开游戏后，请确认地址并重新启用。</small>'}
    <output id="llm-result" aria-live="polite" hidden></output>
    <div class="actions"><button id="llm-test">测试连接</button><button id="llm-apply">${welcome?'保存并进入世界':'保存并启用'}</button>
    ${welcome?'':'<button id="llm-offline">切换为本地</button><button id="llm-clear">清除配置</button>'}</div>
  </div>`
}

export class Wisdom {
  readonly first:boolean
  private config=initial()
  private key=''
  private keyTarget=''
  private remember=true
  private saveKey=false
  private serial=0
  private testing=false
  private welcome=false
  private canStore=false
  private active=false
  constructor(private provider:Provider,private store:Storage|null,private enter:(message:string)=>void){
    this.first=true
    if(!store)return
    try{
      this.first=store.getItem(intro)!=='done'
      this.canStore=true
      const saved=JSON.parse(store.getItem(pref)??'null')
      if(!saved)return
      const cfg=initial()
      for(const k of Object.keys(cfg) as (keyof ModelConfig)[]){
        if(typeof saved[k]===typeof cfg[k])Object.assign(cfg,{[k]:saved[k]})
      }
      // 仅迁移完整匹配旧节约预设的配置。保留已自定义的限额和显式不限量选择。
      if(!saved.costRevision&&cfg.mode==='economy'&&cfg.interval===120&&cfg.hourly===30&&
        cfg.memoryCount===4&&cfg.dailyCalls===0&&cfg.dailyTokens===0)
        Object.assign(cfg,economyDefaults,{dailyCalls:defaults.dailyCalls,dailyTokens:defaults.dailyTokens})
      if(!reasoningEfforts.includes(cfg.reasoningEffort))cfg.reasoningEffort=defaults.reasoningEffort
      if(!['auto','enabled','never'].includes(cfg.fastTasks))cfg.fastTasks=defaults.fastTasks
      const url=endpoint(cfg.baseURL,cfg.manual)
      this.config=cfg
      const lock=JSON.parse(store.getItem(secret)??'null')
      if(lock?.url===url&&typeof lock.key==='string'){
        this.key=lock.key
        this.saveKey=true
      }
    }catch{/* 旧的或无效的配置不能自动开启联网。 */}
  }
  show(w:World,welcome:boolean){
    this.welcome=welcome
    const body=document.querySelector('article')!
    body.innerHTML=markup(welcome)
    const root=body.querySelector<HTMLElement>('[data-provider]')!
    const c=this.config
    input('url').value=c.baseURL
    input('model').value=c.model
    input('key').value=this.key
    this.keyTarget=this.key?endpoint(c.baseURL,c.manual):''
    input('mode').value=c.mode
    input('effort').value=c.reasoningEffort
    input('fast').value=c.fastTasks
    input('fallback').value=c.fallback
    input('remember').checked=this.remember
    input('save-key').checked=this.saveKey
    this.active=!['silent','auto'].includes(w.mind.frequency)
    input('active').checked=this.active
    for(const [id,key] of Object.entries(numberFields))input(id).value=String(c[key])
    for(const [id,key] of Object.entries(boxFields))input(id).checked=c[key]
    let economy=c.mode==='economy'
    input('mode').addEventListener('change',()=>{
      const next=input('mode').value==='economy'
      if(next===economy)return
      const before=economy?economyDefaults:defaults,after=next?economyDefaults:defaults
      for(const id of ['interval','hourly','memory'] as const){
        const k=numberFields[id]
        if(input(id).valueAsNumber===before[k])input(id).value=String(after[k])
      }
      economy=next
    })
    el('llm-storage').hidden=this.canStore
    this.preview()
    this.tick()
    root.addEventListener('input',e=>{
      const id=(e.target as HTMLElement).id
      this.cancelTest()
      el('llm-result').hidden=true
      if(id==='llm-url'||id==='llm-manual'){
        const hadKey=!!input('key').value
        this.keyTarget=''
        input('key').value=''
        input('save-key').checked=false
        if(hadKey)this.result('请求地址已更改，请为新地址重新填写密钥。')
      }
      if(id==='llm-key'){
        try{this.keyTarget=endpoint(input('url').value,input('manual').checked)}
        catch{this.keyTarget=''}
      }
      if(id==='llm-remember'&&!input('remember').checked)input('save-key').checked=false
      if(id==='llm-save-key'&&input('save-key').checked){
        if(confirm('浏览器会以明文保存此密钥。同一用户下能读取此页面本地数据的程序也能读取它。确定只在自己的设备上保存？'))input('remember').checked=true
        else input('save-key').checked=false
      }
      this.preview()
    })
    root.addEventListener('click',e=>{
      const button=(e.target as Element).closest('button')
      switch(button?.id){
        case 'llm-show':{
          const key=input('key'),show=key.type==='password'
          key.type=show?'text':'password'
          text('llm-show',show?'隐藏':'显示')
          button.setAttribute('aria-pressed',String(show))
          break
        }
        case 'llm-test':void this.apply(w,true);break
        case 'llm-apply':void this.apply(w,false);break
        case 'llm-offline':
          this.cancelTest()
          this.provider.configure({mode:'offline'})
          this.enter('已切换为本地决策')
          break
        case 'llm-clear':
          if(confirm('清除本机模型设置和已保存的密钥？游戏进度和用量记录将保留。')){
            this.cancelTest()
            this.provider.configure({mode:'offline'})
            this.config=initial();this.key='';this.remember=false;this.saveKey=false
            this.enter(this.save()?'已清除模型配置':'无法清除浏览器记录，请检查本地存储')
          }
          break
      }
    })
  }
  tick(){
    const p=this.provider
    text('intelligence-label',states[p.state])
    const mark=el('intelligence')
    if(mark.dataset.state!==p.state){
      mark.dataset.state=p.state
      mark.title='智慧与认知 · '+states[p.state]
    }
    if(!el('llm-stats'))return
    if(!this.welcome)text('llm-status',p.status)
    const a=p.stats
    text('llm-stats',`${modes[p.config.mode]} · 本小时自动额度剩余 ${a.remaining} 次\n本次 ${a.calls} 次 · 今日 ${a.today} 次\n今日 Token · 已报告 ${a.todayReported} / 预算占用 ${a.todayTokens}\n成功 ${a.success} 次 · 失败 ${a.failed} 次 · 上次 ${a.ms} ms\n本次 Token · 输入 ${a.input} / 输出 ${a.output} / 总计 ${a.total}`+
      (p.effortStatus?'\n'+p.effortStatus:'')+
      (a.missing?'\n有 '+a.missing+' 次用量不可用，统计不完整。':''))
  }
  private preview(){
    el('llm-risk').hidden=!input('save-key').checked
    const url=input('url').value
    try{text('llm-preview',url?'请求至 '+endpoint(url,input('manual').checked):'')}
    catch{text('llm-preview','请用完整 HTTPS 地址或本机 HTTP 地址。')}
  }
  private result(message:string,ok=false){
    const node=el('llm-result')
    node.hidden=false
    node.dataset.ok=String(ok)
    text('llm-result',message)
  }
  private save(){
    try{
      const storage=this.store!
      // 先移除旧凭据。只在主动选择且绑定到本次最终端点时才允许落盘。
      storage.removeItem(secret)
      if(this.remember)storage.setItem(pref,JSON.stringify({...this.config,costRevision:1}))
      else storage.removeItem(pref)
      if(this.saveKey&&this.key&&this.remember)
        storage.setItem(secret,JSON.stringify({url:endpoint(this.config.baseURL,this.config.manual),key:this.key}))
      return true
    }catch{return false}
  }
  finishIntro(){
    if(!this.welcome)return true
    try{
      this.store!.setItem(intro,'done')
      return this.store!.getItem(intro)==='done'
    }catch{return false}
  }
  private async apply(w:World,test:boolean){
    if(this.testing)return
    const seq=++this.serial
    const cfg=initial(),key=input('key').value.trim()
    cfg.baseURL=input('url').value.trim()
    cfg.model=input('model').value.trim()
    cfg.mode=input('mode').value as ModelConfig['mode']
    cfg.reasoningEffort=input('effort').value as ModelConfig['reasoningEffort']
    cfg.fastTasks=input('fast').value as ModelConfig['fastTasks']
    cfg.fallback=input('fallback').value as ModelConfig['fallback']
    for(const [id,k] of Object.entries(numberFields))cfg[k]=input(id).valueAsNumber
    for(const [id,k] of Object.entries(boxFields))cfg[k]=input(id).checked
    try{
      if(!cfg.baseURL)throw Error('请填写 API 请求地址。')
      const destination=endpoint(cfg.baseURL,cfg.manual)
      if(key&&(!this.keyTarget||destination!==this.keyTarget)){
        input('key').value=''
        input('save-key').checked=false
        this.preview()
        throw Error('请核对新地址并重新填写密钥。')
      }
      if(!cfg.model)throw Error('请填写模型名称。')
      if(test){
        this.testing=true
        input('test').disabled=input('apply').disabled=true
        this.result('正在测试，仅发送简短问候…')
        const result=await this.provider.test({...cfg,key})
        if(seq!==this.serial)return
        this.result(result.message,result.ok)
        this.tick()
        return
      }
      this.provider.configure({...cfg,key})
      this.config=cfg;this.key=key
      this.remember=input('remember').checked
      this.saveKey=input('save-key').checked&&!!key
      if(this.active!==input('active').checked)setFrequency(w,this.active?'auto':'normal')
      const first=this.finishIntro()
      const saved=this.save()
      this.enter(!first?'本次有效，下次可能再次显示引导':!saved?'本次有效，未能更新本地配置':'已启用智慧增强 · 等待回应')
    }catch(e){
      if(seq===this.serial)this.result(e instanceof Error?e.message:'配置无效，请核对。')
    }finally{
      if(seq===this.serial&&this.testing){this.testing=false;input('test').disabled=input('apply').disabled=false}
    }
  }
  cancelTest(){
    if(!this.testing)return
    this.serial++
    this.provider.cancel()
    this.testing=false
    input('test').disabled=input('apply').disabled=false
  }
  close(){
    this.cancelTest()
    input('key').value=''
    document.querySelector('article')!.replaceChildren()
  }
}
