import * as T from 'three'
import { Stage } from './stage'
import { createActor, type ActorOptions } from './actors'
import { Effects, seal } from './effects'
import { layouts, costumes, outfits, type HeroOutfit } from '../content/landscapes'
import { rooms } from '../content/dungeon'
import { evolutionsFor, lanternActor, skillsFor } from '../game/run'
import { groundShade, disposeTree } from './scene/atmosphere'
import { IMPACT } from '../contracts/visual'
import { attackSlot, blastRadius, bossOf } from '../game/combat'
import { responseCues, hitFeedback, type Glow } from './feedback'
import type { Run, GameEvent, Actor } from '../game/types'

const SHOVE = 0.3
/** 接招格挡姿态的展示时长（秒）。 */
const BLOCK = 0.55
/** 预警锁定后举盾待命的起势时间（秒）。 */
const BRACE = 0.16
/** 短标签按文字着色：接招金、留招青、落空灰、转阶段橙。 */
const TAGS: Record<string, string> = { '接首招': 'parry', '留招截下': 'reserve', '接招落空': 'miss', '留招落空': 'miss', '熔心暴怒': 'enrage', '寒核觉醒': 'enrage' }
type Box = { left: number; top: number; right: number; bottom: number }
/** 普通伤害同目标合并窗口（模拟秒）：只合并显示，原始 hit-result 与模拟数值不变。 */
const MERGE_WINDOW = 0.15
/** 同时存在的飘字/短标签上限：满载时先舍低优先项。 */
const MAX_LABELS = 12
const boxOf = (x: number, y: number, hw: number, hh: number): Box => ({ left: x - hw, top: y - hh, right: x + hw, bottom: y + hh })
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

interface PendingText {
  kind: Extract<GameEvent, { type: 'text' }>['kind']
  actor: number
  at: { x: number; z: number }
  text: string
  born: number
  order: number
  tag: string | undefined
  priority: number
  mergeKey: number | null
  amount: number
  merged: boolean
  side: number
  counter: boolean
  amber: boolean
  blocked: boolean
}

interface FloatLabel {
  el: HTMLElement
  age: number
  top: number
  x: number
  w: number
  h: number
  rise: number
  priority: number
  text: string
  charW: number
  mergeKey: number | null
  lastMerge: number
  amount: number
  side: number
  sideShifted: boolean
}

/** 被遮挡时透出的英雄剪影：只在英雄位于其他物体之后、且该像素不属于英雄本体时绘制。 */
function xray(unit: ReturnType<typeof createActor>) {
  const ghost = new T.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .36, depthWrite: false,
    depthFunc: T.GreaterDepth, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc })
  // 先收集再挂载：遍历过程中给节点加子节点会让遍历器无限递归。
  const meshes: T.Mesh[] = []
  unit.root.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
  for (const node of meshes) {
    const mat = node.material as T.Material
    mat.stencilWrite = true
    mat.stencilRef = 1
    mat.stencilFunc = T.AlwaysStencilFunc
    mat.stencilZPass = T.ReplaceStencilOp
    const echo = new T.Mesh(node.geometry, ghost)
    echo.renderOrder = 6
    node.add(echo)
  }
}

/** 当前职业已激活的进化挂件 ID（供模型差异同步与测试核对，不参与结算）。 */
function heroParts(run: Run) {
  return evolutionsFor(run.classId, run.upgrades).map(e => e.id)
}

/** 比较前后强化列表（支持无尽可重复增益）：只有新增项返回 true，失去配方不算获得。 */
function addedUpgrades(before: string[], now: string[]) {
  const counts = new Map<string, number>()
  for (const id of before) counts.set(id, (counts.get(id) ?? 0) + 1)
  for (const id of now) {
    const n = counts.get(id) ?? 0
    if (n > 0) counts.set(id, n - 1)
    else return true
  }
  return false
}

/** 脚下法阵随构筑变化：颜色取主导强化，层数越多越大；进化后加一圈同色系辅色反向内环。 */
function aura(run: Run) {
  const has = (id: string) => run.upgrades.includes(id)
  const evo = evolutionsFor(run.classId, run.upgrades)[0]
  const evolved = !!evo
  const color = evolved ? 0xc39bff : has('ice') ? 0x8cfaff : has('spark') ? 0xff8a3c : has('blood') || has('bloodedge') ? 0xff5d73
    : has('plate') || has('amber') ? 0xa9d4ff : 0xffdf80
  const accent = evo?.id === 'frostnova' ? 0xbdf5ff : evo?.id === 'judgment' ? 0xffe08a : 0xffe9a8
  return { color, evolved, accent, scale: 1 + Math.min(.2, run.upgrades.length * .035) }
}

function lanternMesh() {
  const lamp = new T.Group()
  lamp.position.set(0,.61,0)
  lamp.scale.setScalar(1.04)
  const frame = new T.MeshStandardMaterial({ color: 0x482a19, metalness: .35, roughness: .55 })
  const flame = new T.MeshStandardMaterial({ color: 0xffdc83, emissive: 0xff751b, emissiveIntensity: 1.7 })
  const glass = new T.Mesh(new T.BoxGeometry(.23,.33,.23),flame)
  lamp.add(glass)
  const post = new T.BoxGeometry(.044,.40,.044)
  // 托灯短柄穿过握拳，灯体高于挤在一起的剑盾。
  const grip=new T.Mesh(post,frame)
  grip.scale.set(1.4,1.4,1.4)
  grip.position.y=-.47
  lamp.add(grip)
  for (const x of [-.132,.132]) for (const z of [-.132,.132]) {
    const rail = new T.Mesh(post,frame)
    rail.position.set(x,0,z)
    lamp.add(rail)
  }
  const cap = new T.BoxGeometry(.31,.06,.31)
  for (const y of [-.2,.2]) {
    const lid = new T.Mesh(cap,frame)
    lid.position.y=y
    lamp.add(lid)
  }
  const handle = new T.Mesh(new T.TorusGeometry(.08,.019,5,10),frame)
  handle.position.y=.28
  lamp.add(handle)
  return {lamp,flame,lift:0}
}

function buildUnit(actor: Actor, parent: HTMLElement, id: string, run: Run, outfit?: HeroOutfit, parts: string[] = []) {
  const base: ActorOptions = { scale: { hero: 1.2, skeleton: 1.11, boss: 1.18, slime: 1.08 }[actor.model], ...costumes[id] }
  const options: ActorOptions = outfit?.colors ? { ...base, colors: { ...base.colors, ...outfit.colors } } : base
  const unit = createActor(actor.model, options)
  if (actor.id === 0 && parts.length) unit.syncEvolution(parts)
  const size = actor.model === 'boss' ? 3.95 : actor.model === 'slime' ? 2 : 1.86
  const foot = new T.Group()
  foot.add(groundShade(0, 0, size, size * .91, .9))
  let circle: T.Mesh | undefined, inner: T.Mesh | undefined
  if (actor.id === 0) {
    const look = aura(run)
    circle = seal(look.scale, look.color)
    circle.position.y = .035
    foot.add(circle)
    if (look.evolved) { inner = seal(look.scale * .6, look.accent); inner.position.y = .045; foot.add(inner) }
    xray(unit)
  } else if (run.condition === 'escort' && actor.shield > 0) {
    circle = seal(size * .47, 0x97d8ff)
    circle.position.y = .035
    foot.add(circle)
  }
  const bar = document.createElement('div')
  bar.className = 'vital ' + actor.model
  bar.dataset.actor = String(actor.id)
  bar.innerHTML = '<i></i>'
  parent.append(bar)
  const lit: T.MeshStandardMaterial[] = []
  unit.root.traverse(node => { if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) lit.push(node.material) })
  const lantern = actor === lanternActor(run) ? lanternMesh() : undefined
  if (lantern) unit.sockets.offHand.add(lantern.lamp)
  return { unit, bar, foot, circle, inner, lit, lantern, flash: 0, glow: 'warm' as Glow, glowing: false, shoveX: 0, shoveZ: 0, shoveAge: 1, blockAge: 1, riposteAge: 1, braceAge: 1, lastPose: 'idle' as string }
}

export class World {
  readonly stage: Stage
  readonly fx: Effects
  private views: ReturnType<typeof buildUnit>[] = []
  private labels: FloatLabel[] = []
  private pending: PendingText[] = []
  private lampResult?: string
  private wasLocked = false
  /** 量过的飘字尺寸（按样式与文字）：稳态下插入标签不再触发强制布局。 */
  private metrics = new Map<string, [number, number]>()
  private lastWidth = 0
  private barBoxes: Box[] = []
  /** 本帧先投影出的保护框：英雄头/手/武器、首领头与当前危险招边缘。 */
  private protect: Box[] = []
  private danger: Box[] = []
  private hud: Box[] = []
  private hudKey = ''
  private tmp = new T.Vector3()
  private seq = 0
  private layer = document.createElement('div')
  private current?: Actor[]
  private outfit = ''
  /** 同一局引用：新局/读档/导入只重建外观，不重播获得；强化差异仅在局内比较。 */
  private runRef?: Run
  private seenUpgrades: string[] = []
  private pendingGrow = false
  private entranceGrow = false
  private appliedParts = ''
  private time = 0
  private accent = { thrust:false, recoil:0, riposte:1 }
  private shake = 0
  low = false
  viewpoint?: {x:number;z:number}
  constructor(parent: HTMLElement) {
    this.stage = new Stage(parent)
    this.fx = new Effects(this.stage.scene)
    this.layer.className = 'labels'
    parent.append(this.layer)
  }
  /** 仅 capture 预览使用：返回本帧 480×540 坐标系下的保护框、危险边、血条与飘字，供自动核对可读性。 */
  layout() {
    return {
      bars: this.barBoxes.map(b => ({ ...b })),
      protect: this.protect.map(b => ({ ...b })),
      danger: this.danger.map(b => ({ ...b })),
      hud: this.hud.map(b => ({ ...b })),
      labels: this.labels.map(l => ({ text: l.text, x: l.x, top: l.top, w: l.w, h: l.h, priority: l.priority, mergeKey: l.mergeKey })),
    }
  }
  /** 仅 capture 预览使用：返回英雄当前挂件、挂件组数量、上一帧姿态与入场成长状态。 */
  look() {
    const hero = this.views[0], unit = hero?.unit
    let attachments = 0
    if (unit) unit.root.traverse(o => { if (o.name.startsWith('evolution-')) attachments++ })
    return { parts: unit ? [...unit.parts()] : [], attachments, pose: hero?.lastPose ?? '', grow: this.entranceGrow }
  }
  /** 在每帧渲染/推进前同步同一局的强化与进化差异：新增触发一次成长，失去只卸载挂件。 */
  private sync(run: Run) {
    const changed = run !== this.runRef || run.upgrades.length !== this.seenUpgrades.length ||
      run.upgrades.some((id, i) => id !== this.seenUpgrades[i])
    if (!changed && run.actors === this.current && run.outfit === this.outfit) return
    if (run !== this.runRef) {
      this.runRef = run
      this.seenUpgrades = [...run.upgrades]
      this.pendingGrow = false
      this.entranceGrow = false
    } else if (changed) {
      if (addedUpgrades(this.seenUpgrades, run.upgrades)) this.pendingGrow = true
      this.seenUpgrades = [...run.upgrades]
    }
    const parts = heroParts(run)
    if (run.actors !== this.current || run.outfit !== this.outfit) this.reset(run, parts)
    else {
      const key = parts.join(',')
      if (key !== this.appliedParts) {
        const hero = this.views[0]
        if (hero) hero.unit.syncEvolution(parts)
        this.appliedParts = key
      }
    }
  }
  private reset(run: Run, parts: string[]) {
    this.fx.clear()
    this.lampResult = run.lantern?.result
    this.labels = []; this.pending = []; this.wasLocked = false; this.seq = 0
    this.protect = []; this.danger = []; this.hud = []; this.hudKey = ''
    this.barBoxes = []
    this.layer.replaceChildren()
    for (const { unit, foot } of this.views) { unit.dispose(); disposeTree(foot) }
    this.current = run.actors
    this.outfit = run.outfit
    this.appliedParts = parts.join(',')
    this.shake = 0
    const room = rooms[run.plan[run.room]]
    this.stage.setRoom(layouts[room.id], run.seed + run.room)
    this.views = run.actors.map(a => {
      const view = buildUnit(a, this.layer, a.id ? room.spawns[a.id - 1].monster : run.classId, run, a.id === 0 ? outfits[run.outfit] : undefined, a.id === 0 ? parts : [])
      this.stage.scene.add(view.unit.root, view.foot)
      if ((a.action === 'slam' || a.action === 'cone') && a.progress < IMPACT) {
        const boss = bossOf(run, a), slot = attackSlot(run, a), cone = a.action === 'cone' && boss?.cone
        this.emitCue(run, { type: 'fx', fx: 'warning', from: a, to: a.aim, duration: a.duration * IMPACT,
          radius: cone ? cone.range[slot] : blastRadius(run, a), ...(cone ? { arc: cone.arc[slot], tint: 'frost' as const } : {}) })
        this.fx.advance(a.duration * a.progress)
      }
      return view
    })
    // 只在同局真的获得强化或进化后进入战斗时播放成长；新局、读档与导入只重建外观。
    const playGrow = this.pendingGrow && run.phase === 'battle' && (run.room > 0 || run.cycle > 0) && run.roomTime < .5
    this.entranceGrow = playGrow
    this.pendingGrow = false
    if (run.roomTime === 0 && run.phase === 'battle') {
      const h = run.actors[0]
      this.fx.emit({ type: 'fx', fx: 'spawn', from: h, to: h, radius: 1.48, duration: .79 })
      if (playGrow) this.fx.emit({ type: 'fx', fx: 'grow', from: h, to: h, radius: 1.2, duration: .95 })
    }
  }
  update(run: Run, dt: number, events: GameEvent[]) {
    this.sync(run)
    this.time += dt
    this.fx.advance(dt)
    this.shake *= Math.exp(-dt * 11)
    for (const v of this.views) { v.flash = Math.max(0, v.flash - dt * 8); v.shoveAge += dt; v.blockAge += dt; v.riposteAge += dt }
    // 预警锁定期间英雄举盾待命；锁定出现的那一帧从头起势。
    const locked = run.guard?.lock != null, hero = this.views[0]
    hero.braceAge = locked ? (this.wasLocked ? hero.braceAge + dt : 0) : 1
    this.wasLocked = locked
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const label = this.labels[i]
      label.age += dt
      if (label.age > .91) { label.el.remove(); this.labels.splice(i, 1) }
    }
    const lamp = lanternActor(run), result = run.lantern?.result
    const light=lamp && this.views[lamp.id].lantern
    if(light) light.lift=result==='lit'?Math.max(0,Math.min(1,run.roomTime-5)):Math.max(0,light.lift-3.5*dt)
    if (lamp && this.lampResult === 'lit' && result !== 'lit') {
      const from = {x:lamp.x,z:lamp.z}
      // 截住的火芯飞向英雄。超时则由灯手向实际得盾同伴传火。
      const receivers = result === 'quenched' ? [run.actors[0]] : run.actors.filter(a=>a.id && a!==lamp && a.hp && a.shield)
      for (const {x,z} of receivers) this.fx.emit({type:'fx',fx:'shot',from,to:{x,z},radius:.4,
        duration:.36,tint:result === 'quenched' ? 'heal' : 'ward'},this.low,.09)
    }
    this.lampResult = result
    if (!events.length) return
    const responses = events.some(e=>e.type==='hit-result' && e.move==='retaliate') ? responseCues(events) : null
    // 同一模拟步内按顺序配对飘字与命中结果（只读）：暴击/致命/破盾/反击单列，普通伤害可合并。
    const meta = new Map<number, { move: string; outcome: string }>()
    {
      const open = new Map<number, number[]>()
      events.forEach((e, i) => {
        if (e.type === 'text') {
          if (e.kind === 'damage' || e.kind === 'crit' || (e.kind === 'status' && e.text === '格挡')) {
            const list = open.get(e.actor)
            if (list) list.push(i); else open.set(e.actor, [i])
          }
        } else if (e.type === 'hit-result') {
          const list = open.get(e.target), idx = list?.pop()
          if (idx !== undefined) meta.set(idx, { move: e.move, outcome: e.outcome })
        }
      })
    }
    events.forEach((e, index) => {
      if (e.type === 'fx') {
        const cue = responses?.get(index)
        if (cue) this.fx.emit(cue.tint ? {...e,tint:cue.tint} : e, this.low, cue.delay)
        else if (lamp && result === 'quenched' && e.fx === 'loot' && e.from.x === lamp.x && e.from.z === lamp.z)
          this.fx.emit(e, this.low, .28)
        else this.emitCue(run, e)
        return
      }
      if (e.type === 'hit-result') {
        // 震屏、击退与受击闪白统一读取命中结果；位移仅改表现偏移，不回写模拟坐标。
        if (e.move === 'counter') hero.riposteAge = 0
        if (e.target === 0 && (e.tactic === 'parry' || e.tactic === 'reserve')) hero.blockAge = 0
        const fb = hitFeedback(e, run.actors[e.source]?.model === 'boss')
        const targetView = this.views[e.target]
        if (fb.flash && targetView) { targetView.flash = Math.max(targetView.flash, fb.flash); targetView.glow = fb.glow }
        if (fb.shove || fb.shake) {
          const source = run.actors[e.source], target = run.actors[e.target]
          const dx = target.x - source.x, dz = target.z - source.z, d = Math.hypot(dx, dz)
          if (fb.shove && d && targetView) {
            targetView.shoveX = dx / d * fb.shove; targetView.shoveZ = dz / d * fb.shove; targetView.shoveAge = 0
          }
          // 同帧多次命中取最强的一档，并封顶，避免密集战斗里画面持续抖动。
          if (fb.shake) this.shake = Math.max(this.shake, Math.min(fb.shake, .24))
        }
        return
      }
      const tag = TAGS[e.text]
      const hit = meta.get(index)
      let priority = 2, mergeKey: number | null = null, amount = 0, side = 0
      let counter = false, blocked = false
      if (tag) priority = 5
      else if (e.kind === 'crit') priority = 4
      else if (e.kind === 'status') { priority = 4; blocked = e.text === '格挡' }
      else if (e.kind === 'heal') priority = 3
      else if (e.kind === 'damage') {
        if (hit && (hit.move === 'counter' || hit.move === 'retaliate')) { priority = 4; counter = true }
        else if (hit?.outcome === 'lethal') priority = 4
        else {
          const n = Number(e.text.replace(/[^0-9]/g, ''))
          if (n > 0) { priority = 1; mergeKey = e.actor; amount = n }
        }
      }
      if (mergeKey !== null) {
        const target = run.actors[e.actor], heroActor = run.actors[0]
        side = e.actor === 0
          ? (heroActor.x <= (run.actors[1]?.x ?? heroActor.x) ? -1 : 1)
          : (target.x >= heroActor.x ? 1 : -1)
      }
      // 文字等血条落位后再创建：这样避让用的是本帧血条，而不是上一帧的。
      this.pushText({
        kind: e.kind, actor: e.actor, at: { x: e.at.x, z: e.at.z }, text: e.text, born: this.time,
        order: this.seq++, tag, priority, mergeKey, amount, merged: false, side, counter, amber: hit?.move==='retaliate', blocked,
      })
    })
  }
  /** 普通伤害同目标约 150ms 内合并；暴击、破盾、致命、反击等单列且优先级更高。只合并显示。 */
  private pushText(p: PendingText) {
    if (p.mergeKey !== null) {
      for (const l of this.labels) {
        if (l.mergeKey === p.mergeKey && l.age <= .91 && this.time - l.lastMerge <= MERGE_WINDOW + 1e-9) {
          this.mergeLabel(l, p.amount)
          return
        }
      }
      for (const q of this.pending) {
        if (q.mergeKey === p.mergeKey && this.time - q.born <= MERGE_WINDOW + 1e-9) {
          q.amount += p.amount
          q.text = '-' + q.amount
          q.born = this.time
          q.merged = true
          return
        }
      }
    }
    this.pending.push(p)
  }
  /** 合并到已显示飘字：更新文字与估算宽度，不读取 offsetWidth，避免强制布局；首次合并时侧移。 */
  private mergeLabel(label: FloatLabel, add: number) {
    const oldLen = label.text.length
    label.amount += add
    label.text = '-' + label.amount
    label.el.textContent = label.text
    label.el.classList.add('merged')
    label.w = Math.max(14, label.w + (label.text.length - oldLen) * label.charW)
    label.lastMerge = this.time
    label.age = Math.min(label.age, .18)
    if (!label.sideShifted) {
      label.sideShifted = true
      const nx = Math.max(label.w / 2 + 4, Math.min(476 - label.w / 2, label.x + label.side * 14))
      label.x = nx
      label.el.style.left = nx + 'px'
    }
  }
  private removeLabel(index: number) {
    const [label] = this.labels.splice(index, 1)
    label?.el.remove()
  }
  /** 预警圈与扇形都按本招锁定的接招方式着色（未锁定红/冰、接首招金、留给狂暴青）；进化后的雷击改金色外焰。 */
  private emitCue(run: Run, e: Extract<GameEvent, { type: 'fx' }>) {
    const lock = run.guard?.lock
    if (e.fx === 'warning' && lock) this.fx.emit({ ...e, tint: lock === 'parry' ? 'ward' : 'guard' }, this.low)
    else if (e.fx === 'bolt' && evolutionsFor(run.classId, run.upgrades).some(v => skillsFor(run.classId, run.ruleset).find(s => s.id === v.skill)?.fx === 'bolt')) this.fx.emit({ ...e, tint: 'grow' }, this.low)
    else this.fx.emit(e, this.low)
  }
  /** HUD 面板外接框只在尺寸或显隐变化时重读，避免每帧读取布局。 */
  private refreshHud() {
    const root = this.layer.parentElement
    if (!root) { this.hud = []; return }
    let key = innerWidth + '|'
    for (const sel of ['.hero-info', '.boss-info', '.tactic-bar']) {
      const el = root.querySelector(sel)
      key += el && !(el as HTMLElement).hidden ? '1' : '0'
    }
    if (key === this.hudKey) return
    this.hudKey = key
    this.hud = this.hudBoxes()
  }
  /** HUD 面板在根坐标里的外接框：飘字不钻到血条与接招条下面。 */
  private hudBoxes(): Box[] {
    const root = this.layer.parentElement
    if (!root) return []
    const base = root.getBoundingClientRect(), scale = base.width / 480 || 1, out: Box[] = []
    for (const sel of ['.hero-info', '.boss-info', '.tactic-bar']) {
      const el = root.querySelector(sel)
      if (!el || (el as HTMLElement).hidden) continue
      const r = el.getBoundingClientRect()
      if (r.width) out.push({ left: (r.left - base.left) / scale, top: (r.top - base.top) / scale, right: (r.right - base.left) / scale, bottom: (r.bottom - base.top) / scale })
    }
    return out
  }
  /**
   * 飘字与短标签：按优先级填上限（满载先舍低优先项），避开本帧血条、HUD、英雄头手/首领头与危险边。
   * 整帧先全部插入再统一量尺寸；合并伤害沿用尺寸缓存与字宽估算，不在合并时强制布局。
   */
  private flush(run: Run) {
    if (!this.pending.length) return
    const pending = this.pending
    this.pending = []
    pending.sort((a, b) => b.priority - a.priority || a.order - b.order)
    const accepted: PendingText[] = []
    for (const p of pending) {
      if (this.time - p.born > .91) continue
      if (this.labels.length + accepted.length >= MAX_LABELS) {
        let low = -1, lowP = Infinity, lowAge = -1
        for (let i = 0; i < this.labels.length; i++) {
          const l = this.labels[i]
          if (l.priority < lowP || (l.priority === lowP && l.age > lowAge)) { lowP = l.priority; lowAge = l.age; low = i }
        }
        if (low >= 0 && lowP < p.priority) this.removeLabel(low)
        else continue
      }
      accepted.push(p)
    }
    if (!accepted.length) return
    const fresh: { p: PendingText; el: HTMLElement; bw: number; bh: number; x: number; y: number }[] = []
    for (const p of accepted) {
      const view = this.views[p.actor]
      const pos = this.stage.project(p.at.x, view.unit.height + .24, p.at.z)
      const el = document.createElement(p.tag ? 'span' : 'b')
      el.className = 'float ' + p.kind + (p.actor === 0 && p.kind === 'damage' ? ' hurt' : '') +
        (p.tag ? ' tag ' + p.tag : '') + (p.merged ? ' merged' : '') + (p.amber ? ' counter amber' : p.counter ? ' counter' : '') + (p.blocked ? ' blocked' : '')
      el.textContent = p.text
      this.layer.append(el)
      fresh.push({ p, el, bw: 48, bh: 20, x: pos.x, y: pos.y })
    }
    // 尺寸按「样式 + 文字」缓存；没量过的先插入，整帧统一量一次并记下。
    const measure: { key: string; f: (typeof fresh)[number] }[] = []
    for (const f of fresh) {
      const key = f.el.className + '|' + f.p.text, known = this.metrics.get(key)
      if (known) { f.bw = known[0]; f.bh = known[1] } else measure.push({ key, f })
    }
    for (const { key, f } of measure) {
      f.bw = f.el.offsetWidth || 48; f.bh = f.el.offsetHeight || 20
      this.metrics.set(key, [f.bw, f.bh])
    }
    for (const f of fresh) if (!this.settle(run, f)) f.el.remove()
  }
  private settle(run: Run, f: { p: PendingText; el: HTMLElement; bw: number; bh: number; x: number; y: number }): boolean {
    const { p, el, bw, bh } = f, pos = { x: f.x, y: f.y }, tag = p.tag !== undefined
    // 硬避让：血条、HUD、英雄头手/首领头与危险边；软避让：其他角色的头部与刚出现的标签。
    const solid: Box[] = [...this.barBoxes, ...this.hud, ...this.protect, ...this.danger], heads: Box[] = []
    for (const a of run.actors) {
      if (a.id === p.actor || !a.hp) continue
      const head = this.stage.project(a.x, this.views[a.id].unit.height * .82, a.z), w = a.model === 'boss' ? 34 : 20
      heads.push(boxOf(head.x, head.y, w, w))
    }
    const hero = run.actors[0], boss = run.actors.find(a => a.model === 'boss')
    const heroSide = hero && boss ? (this.stage.project(hero.x, 0, hero.z).x <= this.stage.project(boss.x, 0, boss.z).x ? -1 : 1) : 1
    let spots: number[][]
    if (tag && p.actor === 0 && boss) {
      const side = heroSide
      spots = [[side * 58, -8], [side * 58, -30], [side * 58, 20], [0, -34], [-side * 58, -8]]
    } else if (p.mergeKey !== null) {
      // 普通伤害向目标外侧偏移；合并后的数字再外移一档，避免叠在脸或武器上。
      const side = p.side || heroSide
      const d = p.merged ? 32 : 22
      spots = [[side * d, -9], [side * d, -27], [side * (d + 20), -9], [side * (d + 20), -27], [-side * d, -9], [-side * d, -27], [side * d, 12], [-side * d, 12]]
      for (const dy of [-45, -63, 28, 44]) for (const dx of [side * d, -side * d, 0]) spots.push([dx, dy])
    } else if (run.actors[p.actor]?.model === 'boss') {
      spots = [[-58, -6], [-58, -30], [-100, -6], [-150, -6], [-100, 40], [-150, 40], [-190, 40], [-58, 62], [-100, 62], [-190, -6], [-150, 30], [0, 44], [58, -6], [0, -9], [58, 20], [-100, -30], [-58, 40]]
    } else {
      spots = []
      for (const dy of [-9, -27, -45, -63, -81, 10, 26]) for (const dx of [0, -24, 24, -48, 48, -72, 72]) spots.push([dx, dy])
    }
    const inScreen = (x: number, y: number) => x - bw / 2 >= 4 && x + bw / 2 <= 476 && y - bh / 2 >= 48 && y + bh / 2 <= 466
    const hits = (list: Box[], x: number, y: number) => list.some(b => x - bw / 2 < b.right && b.left < x + bw / 2 && y - bh / 2 < b.bottom && b.top < y + bh / 2)
    const fits = (x: number, y: number) => inScreen(x, y) && !hits(solid, x, y) && !hits(heads, x, y) &&
      !this.labels.some(l => Math.abs(l.x - x) < (l.w + bw) / 2 + 2 && Math.abs(l.top - y) < (l.h + bh) / 2 + 2)
    // 低优先普通伤害找不到不遮挡位置时直接舍弃；高优先项才退一步选不压硬障碍的位置。
    let slot = spots.find(s => fits(pos.x + s[0], pos.y + s[1]))
    if (!slot) {
      if (p.priority <= 1) return false
      slot = spots.find(s => inScreen(pos.x + s[0], pos.y + s[1]) && !hits(solid, pos.x + s[0], pos.y + s[1])) ??
        spots.find(s => inScreen(pos.x + s[0], pos.y + s[1])) ?? spots[0]
    }
    const x = Math.max(bw / 2 + 4, Math.min(476 - bw / 2, pos.x + slot[0])), top = pos.y + slot[1]
    // 标签会向上飘：上升距离止于上方最近的 HUD 面板底边，不会飘进接招条或血条下面。
    let rise = 33
    for (const b of this.hud) if (x + bw / 2 > b.left && x - bw / 2 < b.right && b.bottom <= top) rise = Math.min(rise, Math.max(0, top - b.bottom - 3))
    el.style.left = x + 'px'
    const charW = Math.max(6, bw / Math.max(1, p.text.length))
    this.labels.push({ el, age: this.time - p.born, top, x, w: bw, h: bh, rise, priority: p.priority, text: p.text, charW,
      mergeKey: p.mergeKey, lastMerge: p.born, amount: p.amount, side: p.side || heroSide, sideShifted: !!p.merged })
    return true
  }
  /** 仅在独立预览的全新 Run 开始前重置表现时钟。 */
  rewind(){
    this.time=0
    this.metrics.clear()
  }
  dispose(){
    this.fx.clear()
    for(const {unit,foot} of this.views){ unit.dispose(); disposeTree(foot) }
    this.views=[]
    this.layer.remove()
    this.stage.dispose()
  }
  draw(run: Run, victoryDisplay = false, decorate?: (actor: Actor, unit: ReturnType<typeof createActor>)=>void) {
    this.sync(run)
    // 小窗口规则会改飘字字号：视口宽度变化时丢掉量过的尺寸。
    if (innerWidth !== this.lastWidth) { this.lastWidth = innerWidth; this.metrics.clear() }
    // 入场后缓慢推近，容纳侧翼。只依赖模拟坐标和时钟，读档或跳帧也能复现构图。
    const camera = this.stage.camera, hero = run.actors[0]
    const focus = (1 - Math.cos(Math.PI * Math.min(run.roomTime / 1.55, 1))) * .5
    camera.zoom = 1 + .22 * focus
    if(this.viewpoint){
      camera.position.set(this.viewpoint.x,14.6,this.viewpoint.z)
      camera.lookAt(0,1.12,0)
      camera.position.x+=hero.x*.48*focus
      camera.position.z+=hero.z*.48*focus
    }else camera.position.set(9 + hero.x * .48 * focus, 12.8, 15.75 + hero.z * .48 * focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // 震动施加在场景根节点：模型与场景一起抖，血条和飘字保持稳定。
    this.stage.scene.position.set(Math.sin(this.time * 97) * this.shake, 0, Math.cos(this.time * 83) * this.shake)
    const growing = this.entranceGrow && run.phase === 'battle' && (run.room > 0 || run.cycle > 0) && run.roomTime < .5
    // 第一遍：更新所有角色姿态与显隐（只改表现，不回写模拟），随后按本帧投影重排条和字。
    for (const a of run.actors) {
      const view = this.views[a.id], { unit, foot, circle, inner } = view, dead = a.hp === 0
      unit.root.visible = foot.visible = !dead || a.progress < 1
      const ease = Math.max(0, 1 - view.shoveAge / SHOVE)
      unit.root.position.set(a.x + view.shoveX * ease * ease, 0, a.z + view.shoveZ * ease * ease)
      unit.root.rotation.y = a.facing
      const pose = layouts[rooms[run.plan[run.room]].id].intro?.[a.id]
      if (pose && run.roomTime < .27) {
        const [x, z, yaw] = pose
        const intro = 1 - run.roomTime / .27
        unit.root.position.set(a.x + (x - a.x) * intro, 0, a.z + (z - a.z) * intro)
        unit.root.rotation.y += (yaw - a.facing) * intro
      }
      // 命中帧格挡姿态直接满强度再衰减；预警锁定期间提前举盾：空闲时满强度，出招时副手举到六成。
      const guard = a.id === 0 && !dead && run.guard?.lock != null ? Math.min(1, view.braceAge / BRACE) * (a.action ? .6 : 1) : 0
      // 施法/攻击起手优先于入场成长：开始动作后不再让成长姿态盖住招式。
      const acting = a.id === 0 && (a.action !== '' || a.motion === 'cast' || a.motion === 'attack' || a.motion === 'block')
      if (a.id === 0 && growing && acting) this.entranceGrow = false
      if (victoryDisplay && a.id === 0) { unit.pose('idle', 0, this.time); view.lastPose = 'idle' }
      else if (!dead && a.action) {
        // 防御和受击仅叠加局部姿势，主手沿真实前摇与命中进度走完。
        const brace = Math.max(guard, 1-view.blockAge/BLOCK)
        this.accent.thrust = a.action==='basic' && (a.model==='skeleton' || a.turns%2===0)
        this.accent.recoil = ease
        this.accent.riposte = view.riposteAge
        unit.pose(a.motion, a.progress, this.time + a.id*.73, brace, this.accent)
        view.lastPose = a.motion
      }
      else if (!dead && a.id === 0 && view.blockAge < BLOCK) { unit.pose('block', .5 + .5 * view.blockAge / BLOCK, this.time, 0, {riposte:view.riposteAge}); view.lastPose = 'block' }
      else if (!dead && view.shoveAge < SHOVE) { unit.pose(a.id === 0 ? 'knockback' : 'hit', view.shoveAge / SHOVE, this.time); view.lastPose = a.id === 0 ? 'knockback' : 'hit' }
      else if (growing && a.id === 0 && !acting) { unit.pose('grow', run.roomTime / .5, this.time, guard); view.lastPose = 'grow' }
      else { unit.pose(a.motion, a.progress, this.time + a.id * .73, guard); view.lastPose = a.motion }
      decorate?.(a,unit)
      if (view.lantern) {
        const lit = run.lantern?.result === 'lit'
        const lift = view.lantern.lift
        // 抬肩时回正手腕，灯提梁跟着副手，灯芯熄灭后顺势放下。
        const amount=lift*lift*(3-2*lift)
        unit.sockets.offHand.parent!.rotation.x-=1.35*amount
        unit.sockets.offHand.rotation.x+=1.35*amount
        const {lamp}=view.lantern
        unit.sockets.offHand.getWorldQuaternion(lamp.quaternion).invert()
        // 立灯始终握在手心，阵亡时连柄一起朝外放倒。
        lamp.rotateZ(dead?-a.progress*1.4:-.12*amount)
        lamp.position.set(0,.61,0).applyQuaternion(lamp.quaternion)
        view.lantern.flame.color.setHex(lit ? 0xffdc83 : dead ? 0x423839 : 0x957151)
        view.lantern.flame.emissiveIntensity = lit ? 1.4 + lift*1.7 + .2*Math.sin(this.time*10) : 0
      }
      if (view.flash > 0 || view.glowing) {
        // 闪白按招式分层并带色调；首领体型大，整体再压低，避免大面积纯白盖住轮廓。
        const k = view.flash * (a.model === 'boss' ? .62 : 1), g = view.glow
        for (const m of view.lit) {
          if (g === 'hurt') m.emissive.setRGB(.55 * k, .12 * k, .1 * k)
          else if (g === 'gold') m.emissive.setRGB(.66 * k, .46 * k, .13 * k)
          else if (g === 'ward') m.emissive.setRGB(.2 * k, .42 * k, .6 * k)
          else m.emissive.setRGB(.46 * k, .42 * k, .37 * k)
        }
        view.glowing = k > 0
      }
      foot.position.copy(unit.root.position)
      if (circle) {
        circle.visible = run.phase === 'ready' || a.shield > 0
        circle.rotation.y = this.time * .47
      }
      if (inner) inner.rotation.y = -this.time * .93
    }
    // 先投影本帧保护目标：英雄头、双手与武器前段，首领头，以及危险招的圆/扇边缘。
    this.refreshHud()
    this.protect = []; this.danger = []
    const heroView = this.views[0], heroActor = run.actors[0]
    if (heroView && heroActor.hp > 0) {
      const head = this.stage.project(heroActor.x, heroView.unit.height * .81, heroActor.z)
      this.protect.push(boxOf(head.x, head.y, 20, 22))
      heroView.unit.root.updateWorldMatrix(true, true)
      for (const key of ['mainHand', 'offHand'] as const) {
        heroView.unit.sockets[key].getWorldPosition(this.tmp)
        const p = this.stage.project(this.tmp.x, this.tmp.y, this.tmp.z)
        this.protect.push(boxOf(p.x, p.y, 13, 14))
      }
      const fx = Math.sin(heroActor.facing), fz = Math.cos(heroActor.facing)
      const tip = this.stage.project(heroActor.x + fx * .95, 1.15, heroActor.z + fz * .95)
      this.protect.push(boxOf(tip.x, tip.y, 16, 14))
    }
    for (const a of run.actors) {
      if (a.id === 0 || a.hp <= 0 || a.model !== 'boss') continue
      const head = this.stage.project(a.x, this.views[a.id].unit.height * .82, a.z)
      this.protect.push(boxOf(head.x, head.y, 30, 32))
      break
    }
    const warningBoss = run.actors.find(a => a.model === 'boss' && a.hp > 0 && (a.action === 'slam' || a.action === 'cone') && a.progress < IMPACT)
    if (warningBoss) {
      const spec = bossOf(run, warningBoss), slot = attackSlot(run, warningBoss)
      if (warningBoss.action === 'slam' && spec) {
        const radius = spec.slam.radius[slot], c = warningBoss.aim
        for (let i = 0; i < 12; i++) {
          const ang = i * Math.PI / 6
          const p = this.stage.project(c.x + Math.cos(ang) * radius, .06, c.z + Math.sin(ang) * radius)
          this.danger.push(boxOf(p.x, p.y, 5, 5))
        }
      } else if (warningBoss.action === 'cone' && spec?.cone) {
        const range = spec.cone.range[slot], arc = spec.cone.arc[slot]
        const base = Math.atan2(warningBoss.aim.x - warningBoss.x, warningBoss.aim.z - warningBoss.z), half = arc / 2
        for (const k of [0, .25, .5, .75, 1]) {
          const ang = base - half + arc * k
          const p = this.stage.project(warningBoss.x + Math.sin(ang) * range, .06, warningBoss.z + Math.cos(ang) * range)
          this.danger.push(boxOf(p.x, p.y, 6, 6))
        }
        for (const ang of [base - half, base + half]) {
          for (const t of [.45, .8]) {
            const p = this.stage.project(warningBoss.x + Math.sin(ang) * range * t, .06, warningBoss.z + Math.cos(ang) * range * t)
            this.danger.push(boxOf(p.x, p.y, 5, 5))
          }
        }
      }
    }
    // 再放置血条：按宽度避开已有血条、HUD、英雄头手与危险边；拥挤时先隐去重复的英雄漂浮条。
    const anchors: { x: number; y: number; w: number; h: number }[] = []
    const aliveEnemies = run.actors.filter(a => a.id > 0 && a.hp > 0).length
    const offsets: [number, number][] = [[0, 0], [0, -10], [0, 10], [0, -20], [0, 20], [0, -30], [0, 30], [0, -40], [0, 40], [0, -50], [0, 50], [0, -60], [0, 60],
      [0, -70], [0, 70], [0, -80], [0, 80], [0, -90], [0, 90], [-38, 0], [38, 0], [-38, -10], [38, -10], [-38, 10], [38, 10],
      [-38, -20], [38, -20], [-38, 20], [38, 20], [-76, 0], [76, 0], [-76, -10], [76, -10], [-76, 10], [76, 10],
      [-38, -30], [38, -30], [-38, 30], [38, 30], [-76, -20], [76, -20], [-76, 20], [76, 20]]
    const blocked = [...this.hud, ...this.protect, ...this.danger]
    for (const a of run.actors) {
      const view = this.views[a.id], { unit, bar } = view, dead = a.hp === 0
      const visible = !dead && a.model !== 'boss' && a.hp < a.maxHp
      bar.hidden = !visible
      if (!visible) continue
      if (a.id === 0 && aliveEnemies >= 5) { bar.hidden = true; continue }
      const p = this.stage.project(a.x, unit.height + .31, a.z)
      const w = a.id === 0 ? 43 : 33, h = 6
      let spot: { x: number; y: number } | null = null
      for (const [dx, dy] of offsets) {
        const x = p.x + dx, y = p.y + dy
        if (x - w / 2 < 4 || x + w / 2 > 476 || y - h / 2 < 48 || y + h / 2 > 464) continue
        if (anchors.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && Math.abs(q.y - y) < (q.h + h) / 2 + 2)) continue
        const barBox = { left: x - w / 2 - 1, top: y - h / 2 - 1, right: x + w / 2 + 1, bottom: y + h / 2 + 1 }
        if (blocked.some(b => overlap(barBox, b))) continue
        spot = { x, y }; break
      }
      // 英雄漂浮条与顶栏重复：找不到不遮挡位置就隐藏；小怪血条宁可隐藏也不互压。
      if (!spot) { bar.hidden = true; continue }
      anchors.push({ x: spot.x, y: spot.y, w, h })
      bar.style.transform = 'translate(' + Math.round(spot.x) + 'px,' + Math.round(spot.y) + 'px) translate(-50%,-50%)'
      bar.style.setProperty('--hp', a.hp / a.maxHp * 100 + '%')
      bar.classList.toggle('frozen', a.chill > 0)
    }
    this.barBoxes = anchors.map(q => ({ left: q.x - q.w / 2 - 1, top: q.y - q.h / 2 - 1, right: q.x + q.w / 2 + 1, bottom: q.y + q.h / 2 + 1 }))
    if (this.pending.length) this.flush(run)
    for (const { el, age, top, rise } of this.labels) {
      el.style.top = top - Math.sqrt(age) * rise + 'px'
      el.style.opacity = String(Math.min(1, (.91 - age) * 3))
      el.style.transform = 'translateX(-50%) scale(' + (1 + .27 * Math.sin(Math.min(1, age * 4) * Math.PI)) + ')'
    }
    this.stage.draw(this.time)
  }
}
