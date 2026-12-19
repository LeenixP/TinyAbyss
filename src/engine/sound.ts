/** 音效名：界面与战斗事件共用。 */
export type Cue = 'click' | 'hit' | 'crit' | 'hurt' | 'slash' | 'bolt' | 'frost' | 'fire' | 'heal' | 'guard' | 'warning' | 'slam' | 'kill' | 'coin' | 'pick' | 'grow' | 'lose' | 'parry' | 'ward'

/**
 * 本地合成的音效：只用 WebAudio 的振荡器与噪声，不加载任何外部资源。
 * 默认静音；启用时才创建 AudioContext（必须由用户点击触发），失败时静默降级为无声。
 */
export class Sound {
  enabled = false
  /** 已播放的音效次数，供测试确认战斗事件确实触发了音效。 */
  played = 0
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private noise: AudioBuffer | null = null
  private ambient: AudioNode[] = []
  private last = new Map<Cue, number>()

  setEnabled(on: boolean) {
    this.enabled = on
    if (on) this.wake()
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.04)
    if (!this.ctx) return
    if (on && !this.ambient.length) this.startAmbient()
    if (!on) this.stopAmbient()
  }
  /** 页面隐藏时挂起，回来时恢复。 */
  setHidden(hidden: boolean) {
    if (!this.ctx) return
    if (hidden) void this.ctx.suspend().catch(() => {})
    else if (this.enabled) void this.ctx.resume().catch(() => {})
  }
  private wake() {
    try {
      if (!this.ctx) {
        if (typeof AudioContext === 'undefined') { this.enabled = false; return }
        const ctx = new AudioContext(), out = ctx.createGain()
        out.gain.value = 0.5; out.connect(ctx.destination)
        const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buffer.getChannelData(0)
        let seed = 22222
        for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 2147483647 * 2 - 1 }
        this.ctx = ctx; this.out = out; this.noise = buffer
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch { this.ctx = null; this.out = null; this.enabled = false }
  }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
    const ctx = this.ctx!, t = ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = type; osc.frequency.setValueAtTime(freq, t)
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur)
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(vol, t + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain).connect(this.out!); osc.start(t); osc.stop(t + dur + 0.02)
  }
  private burst(dur: number, freq: number, q: number, vol: number) {
    const ctx = this.ctx!, t = ctx.currentTime, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    src.buffer = this.noise; filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q
    gain.gain.setValueAtTime(vol, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter).connect(gain).connect(this.out!); src.start(t, (t * 7.3) % 0.5, dur + 0.02)
  }
  /** 播放一个音效；同一音效 45 毫秒内不重复触发，音频出错不影响游戏。 */
  play(cue: Cue) {
    if (!this.enabled || !this.ctx || !this.out) return
    const now = this.ctx.currentTime
    if (now - (this.last.get(cue) ?? -1) < 0.045) return
    this.last.set(cue, now)
    this.played++
    try { this.voice(cue) } catch { /* 无声降级 */ }
  }
  private voice(cue: Cue) {
    switch (cue) {
      case 'click': this.tone(660, 0.05, 'triangle', 0.08); break
      case 'hit': this.burst(0.07, 1800, 1.2, 0.16); break
      case 'crit': this.burst(0.1, 2600, 1.5, 0.2); this.tone(880, 0.12, 'square', 0.05, 1.5); break
      case 'hurt': this.tone(160, 0.14, 'sawtooth', 0.1, 0.6); break
      case 'slash': this.burst(0.16, 3200, 0.8, 0.14); break
      case 'bolt': this.tone(1200, 0.16, 'sawtooth', 0.07, 0.25); this.burst(0.12, 5000, 2, 0.1); break
      case 'frost': this.tone(1568, 0.22, 'sine', 0.07); this.tone(2093, 0.26, 'sine', 0.05, 1, 0.04); break
      case 'fire': this.burst(0.3, 500, 0.7, 0.2); this.tone(90, 0.3, 'sine', 0.14, 0.5); break
      case 'heal': this.tone(523, 0.2, 'sine', 0.08, 1.5); this.tone(784, 0.24, 'sine', 0.06, 1.5, 0.08); break
      case 'guard': this.tone(330, 0.16, 'triangle', 0.09); this.tone(495, 0.2, 'triangle', 0.06, 1, 0.03); break
      // 接招：明亮的金属碰撞；留招：低沉柔和的护幕，与格挡技能音区分。
      case 'parry': this.tone(1245, 0.2, 'triangle', 0.12, 0.92); this.tone(1865, 0.16, 'sine', 0.08, 0.95, 0.012); this.burst(0.07, 4200, 2.2, 0.14); break
      case 'ward': this.tone(294, 0.34, 'sine', 0.13, 1.5); this.tone(441, 0.3, 'triangle', 0.07, 1.5, 0.05); this.burst(0.22, 900, 0.9, 0.08); break
      case 'warning': this.tone(110, 0.34, 'sawtooth', 0.09, 1.6); break
      case 'slam': this.tone(70, 0.45, 'sine', 0.3, 0.4); this.burst(0.35, 220, 0.6, 0.3); break
      case 'kill': this.tone(440, 0.1, 'triangle', 0.08, 0.5); this.burst(0.1, 900, 1, 0.1); break
      case 'coin': this.tone(1318, 0.08, 'square', 0.05); this.tone(1760, 0.14, 'square', 0.05, 1, 0.07); break
      case 'pick': this.tone(523, 0.18, 'triangle', 0.08); this.tone(659, 0.2, 'triangle', 0.07, 1, 0.06); this.tone(784, 0.28, 'triangle', 0.07, 1, 0.12); break
      case 'grow': this.tone(392, 0.3, 'sine', 0.07, 2); this.tone(587, 0.34, 'sine', 0.06, 2, 0.1); break
      case 'lose': this.tone(220, 0.5, 'sawtooth', 0.08, 0.5); this.tone(165, 0.7, 'sawtooth', 0.07, 0.5, 0.25); break
    }
  }
  /** 地牢环境音：两条低频正弦加低通噪声，音量很低并缓慢起伏。 */
  private startAmbient() {
    const ctx = this.ctx!, out = this.out!, nodes: AudioNode[] = []
    const gain = ctx.createGain(); gain.gain.value = 0.05; gain.connect(out); nodes.push(gain)
    for (const f of [55, 82.4]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(gain); o.start(); nodes.push(o) }
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 0.13; depth.gain.value = 0.02
    lfo.connect(depth).connect(gain.gain); lfo.start(); nodes.push(lfo, depth)
    if (this.noise) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain()
      src.buffer = this.noise; src.loop = true; filter.type = 'lowpass'; filter.frequency.value = 320; g.gain.value = 0.035
      src.connect(filter).connect(g).connect(out); src.start(); nodes.push(src, filter, g)
    }
    this.ambient = nodes
  }
  private stopAmbient() {
    for (const n of this.ambient) {
      try { if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) n.stop(); n.disconnect() } catch { /* 已停止 */ }
    }
    this.ambient = []
  }
}
