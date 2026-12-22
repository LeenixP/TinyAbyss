/** 松灯谷的环境音与事件音：全部用 WebAudio 现场合成，不加载任何外部资源。默认静音，启用时才创建音频上下文。 */
export type Cue='thunder'|'impact'|'hammer'|'chop'|'mine'|'bless'|'bell'|'horn'|'chirp'|'crackle'
export interface SceneInfo { open:number, river:number, forest:number, fire:number, city:number, night:number, rain:number }
type Voice=(ctx:BaseAudioContext,out:AudioNode,t:number)=>void

const buffers=new WeakMap<BaseAudioContext,AudioBuffer>()
function noise(ctx:BaseAudioContext){
  let b=buffers.get(ctx)
  if(!b){
    b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    const d=b.getChannelData(0)
    let s=22222
    for(let i=0;i<d.length;i++){s=(s*16807)%2147483647;d[i]=s/2147483647*2-1}
    buffers.set(ctx,b)
  }
  return b
}
function tone(ctx:BaseAudioContext,out:AudioNode,t:number,freq:number,dur:number,type:OscillatorType,vol:number,slide=0){
  const o=ctx.createOscillator(),g=ctx.createGain()
  o.type=type;o.frequency.setValueAtTime(freq,t)
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq*slide),t+dur)
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur)
  o.connect(g).connect(out);o.start(t);o.stop(t+dur+.02)
}
function burst(ctx:BaseAudioContext,out:AudioNode,t:number,dur:number,freq:number,q:number,vol:number,type:BiquadFilterType='bandpass'){
  const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
  src.buffer=noise(ctx);src.loop=true
  f.type=type;f.frequency.value=freq;f.Q.value=q
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur)
  src.connect(f).connect(g).connect(out);src.start(t,(t*7.3)%.5);src.stop(t+dur+.02)
}
const voices:Record<Cue,Voice>={
  // 落雷：低频轰鸣加一段闷雷，起点就是命中时刻。
  thunder:(c,o,t)=>{burst(c,o,t,1.3,180,.5,.5,'lowpass');tone(c,o,t,62,.9,'sine',.42,.55)},
  // 流星命中：下坠的低音加碎石噪声。
  impact:(c,o,t)=>{tone(c,o,t,95,.7,'sine',.42,.32);burst(c,o,t,.55,420,.6,.34,'lowpass')},
  hammer:(c,o,t)=>{burst(c,o,t,.09,900,2,.5);tone(c,o,t,220,.07,'triangle',.22)},
  chop:(c,o,t)=>{burst(c,o,t,.12,600,1,.6)},
  mine:(c,o,t)=>{burst(c,o,t,.07,2600,3,.4);tone(c,o,t,1900,.06,'triangle',.2)},
  bless:(c,o,t)=>{for(const [i,f] of [660,880,1320].entries())tone(c,o,t+i*.09,f,.55,'sine',.1)},
  bell:(c,o,t)=>{tone(c,o,t,880,1.2,'sine',.09);tone(c,o,t,1320,.9,'sine',.05)},
  horn:(c,o,t)=>{tone(c,o,t,196,.7,'sawtooth',.14,1.19)},
  chirp:(c,o,t)=>{for(let i=0;i<3;i++)tone(c,o,t+i*.11,2500+i*180,.08,'sine',.07,1.3)},
  crackle:(c,o,t)=>{burst(c,o,t,.05,3200,1.5,.18,'highpass')}
}

export class Soundscape {
  enabled=false
  /** 已播放的事件音次数与分项计数，供测试确认事件确实触发了声音。 */
  played=0
  readonly counts:Record<Cue,number>={thunder:0,impact:0,hammer:0,chop:0,mine:0,bless:0,bell:0,horn:0,chirp:0,crackle:0}
  volume=.6
  ambientOn=true
  eventsOn=true
  private ctx:AudioContext|null=null
  private master:GainNode|null=null
  private ambient:GainNode|null=null
  private events:GainNode|null=null
  private layers=new Map<string,GainNode>()
  private last=new Map<string,number>()
  private nextBird=0
  private nextCrackle=0

  setEnabled(on:boolean){
    this.enabled=on
    if(on)this.wake()
    if(this.ctx&&this.master)this.master.gain.setTargetAtTime(on?this.volume:0,this.ctx.currentTime,.05)
    if(!on&&this.ctx)for(const g of this.layers.values())g.gain.setTargetAtTime(0,this.ctx.currentTime,.1)
  }
  setHidden(hidden:boolean){
    if(!this.ctx)return
    if(hidden)void this.ctx.suspend().catch(()=>{})
    else if(this.enabled)void this.ctx.resume().catch(()=>{})
  }
  private wake(){
    try{
      if(!this.ctx){
        if(typeof AudioContext==='undefined'){this.enabled=false;return}
        const ctx=new AudioContext(),master=ctx.createGain(),limiter=ctx.createDynamicsCompressor()
        limiter.threshold.value=-14;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.2
        master.gain.value=this.volume
        master.connect(limiter).connect(ctx.destination)
        this.ctx=ctx;this.master=master
        this.ambient=ctx.createGain();this.ambient.connect(master)
        this.events=ctx.createGain();this.events.connect(master)
        for(const [name,freq,q,type] of [['wind',420,.5,'bandpass'],['river',1400,.8,'bandpass'],['forest',3200,.4,'highpass'],['fire',2500,1.6,'bandpass'],['city',520,.7,'bandpass'],['rain',1100,.3,'highpass']] as const){
          const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain()
          src.buffer=noise(ctx);src.loop=true;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.value=0
          src.connect(f).connect(g).connect(this.ambient);src.start()
          this.layers.set(name,g)
        }
        // 夜虫：高频正弦加快速颤动。
        const osc=ctx.createOscillator(),trem=ctx.createOscillator(),depth=ctx.createGain(),g=ctx.createGain()
        osc.frequency.value=4300;trem.frequency.value=17;depth.gain.value=.5;g.gain.value=0
        trem.connect(depth).connect(g.gain);osc.connect(g).connect(this.ambient);osc.start();trem.start()
        this.layers.set('night',g)
      }
      if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{})
    }catch{this.ctx=null;this.enabled=false}
  }
  /** 每半秒调用一次：按镜头所在位置调整各环境层的音量。 */
  scene(p:SceneInfo){
    if(!this.ctx||!this.enabled)return
    const now=this.ctx.currentTime
    this.ambient!.gain.setTargetAtTime(this.ambientOn?1:0,now,.2)
    this.events!.gain.setTargetAtTime(this.eventsOn?1:0,now,.05)
    const set=(name:string,level:number)=>this.layers.get(name)?.gain.setTargetAtTime(level,now,.5)
    set('wind',.03+.03*p.open)
    set('river',.07*p.river)
    set('forest',.022*p.forest)
    set('fire',.04*p.fire)
    set('city',.04*p.city)
    set('night',.02*p.night)
    set('rain',.085*p.rain)
    if(!this.ambientOn)return
    if(p.forest>.3&&p.night<.5&&now>this.nextBird){this.play('chirp',this.ambient!);this.nextBird=now+1.8+((now*7.1)%3)}
    if(p.fire>.3&&now>this.nextCrackle){this.play('crackle',this.ambient!);this.nextCrackle=now+.4+((now*3.7)%1.2)}
  }
  /** 播放一个事件音；同一音效 70 毫秒内不重复触发，避免叠加。when 传模拟时间，批量推进时也能正确限流。 */
  play(cue:Cue,out?:AudioNode,when?:number){
    if(!this.ctx||!this.enabled||!this.master)return
    const now=this.ctx.currentTime,at=when??now
    if(at-(this.last.get(cue)??-1)<.07)return
    this.last.set(cue,at)
    this.played++;this.counts[cue]++
    try{voices[cue](this.ctx,out??this.events!,now)}catch{/* 无声降级 */}
  }
  /** 离线渲染每个音色与叠加场景，返回峰值、均方根与时长；只证明电平不削波，不代表听感。 */
  async measure(){
    const result:Record<string,{peak:number,rms:number,seconds:number}>={}
    const render=async(name:string,list:Cue[])=>{
      const ctx=new OfflineAudioContext(1,44100*2,44100)
      const out=ctx.createGain(),limiter=ctx.createDynamicsCompressor()
      out.gain.value=this.volume
      limiter.threshold.value=-14;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.2
      out.connect(limiter).connect(ctx.destination)
      for(const cue of list)voices[cue](ctx,out,.05)
      const d=(await ctx.startRendering()).getChannelData(0)
      let peak=0,sum=0,last=0
      for(let i=0;i<d.length;i++){const v=Math.abs(d[i]);if(v>peak)peak=v;sum+=d[i]*d[i];if(v>.001)last=i}
      result[name]={peak:+peak.toFixed(3),rms:+Math.sqrt(sum/d.length).toFixed(4),seconds:+(last/44100).toFixed(2)}
    }
    for(const cue of Object.keys(voices) as Cue[])await render(cue,[cue])
    await render('stack',['thunder','impact','hammer','chop','mine','bless','bell','horn'])
    return result
  }
}
