import * as T from 'three'
import { Stage } from './stage'
import { createActor, type ActorOptions } from './actors'
import { Effects, seal } from './effects'
import { layouts, costumes, outfits, type HeroOutfit } from '../content/landscapes'
import { evolutions, rooms } from '../content/dungeon'
import { groundShade, disposeTree } from './scene/atmosphere'
import { IMPACT } from '../contracts/visual'
import { blastRadius, bossOf, phaseSlot } from '../game/combat'
import type { Run, GameEvent, Actor } from '../game/types'

/** 造成明显硬直的单击伤害：首领重击才击退英雄，暴击才推开小怪。 */
const HEAVY = 18
const SHOVE = 0.3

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

/** 脚下法阵随构筑变化：颜色取主导强化，层数越多越大，进化后加一圈反向内环。 */
function aura(run: Run) {
  const has = (id: string) => run.upgrades.includes(id)
  const evolved = evolutions.some(e => e.requires.every(has))
  const color = evolved ? 0xc39bff : has('ice') ? 0x8cfaff : has('spark') ? 0xff8a3c : has('blood') || has('bloodedge') ? 0xff5d73
    : has('plate') || has('amber') ? 0xa9d4ff : 0xffdf80
  return { color, evolved, scale: 1 + Math.min(.2, run.upgrades.length * .035) }
}

function buildUnit(actor: Actor, parent: HTMLElement, id: string, run: Run, outfit?: HeroOutfit) {
  const base: ActorOptions = { scale: { hero: 1.2, skeleton: 1.11, boss: 1.18, slime: 1.08 }[actor.model], ...costumes[id] }
  const options: ActorOptions = outfit?.colors ? { ...base, colors: { ...base.colors, ...outfit.colors } } : base
  const unit = createActor(actor.model, options)
  const size = actor.model === 'boss' ? 3.95 : actor.model === 'slime' ? 2 : 1.86
  const foot = new T.Group()
  foot.add(groundShade(0, 0, size, size * .91, .9))
  let circle: T.Mesh | undefined, inner: T.Mesh | undefined
  if (actor.id === 0) {
    const look = aura(run)
    circle = seal(look.scale, look.color)
    circle.position.y = .035
    foot.add(circle)
    if (look.evolved) { inner = seal(look.scale * .6, 0xffe9a8); inner.position.y = .045; foot.add(inner) }
    xray(unit)
  }
  const bar = document.createElement('div')
  bar.className = 'vital ' + actor.model
  bar.dataset.actor = String(actor.id)
  bar.innerHTML = '<i></i>'
  parent.append(bar)
  const lit: T.MeshStandardMaterial[] = []
  unit.root.traverse(node => { if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) lit.push(node.material) })
  return { unit, bar, foot, circle, inner, lit, flash: 0, glowing: false, shoveX: 0, shoveZ: 0, shoveAge: 1 }
}

export class World {
  readonly stage: Stage
  readonly fx: Effects
  private views: ReturnType<typeof buildUnit>[] = []
  private labels: { el: HTMLElement; age: number; top: number; x: number; w: number; h: number }[] = []
  private barBoxes: { left: number; top: number; right: number; bottom: number }[] = []
  private layer = document.createElement('div')
  private current?: Actor[]
  private outfit = ''
  private time = 0
  private shake = 0
  low = false
  constructor(parent: HTMLElement) {
    this.stage = new Stage(parent)
    this.fx = new Effects(this.stage.scene)
    this.layer.className = 'labels'
    parent.append(this.layer)
  }
  private reset(run: Run) {
    this.fx.clear()
    this.labels = []; this.layer.replaceChildren()
    for (const { unit, foot } of this.views) { unit.dispose(); disposeTree(foot) }
    this.current = run.actors
    this.outfit = run.outfit
    this.shake = 0
    const room = rooms[run.plan[run.room]]
    this.stage.setRoom(layouts[room.id], run.seed + run.room)
    this.views = run.actors.map(a => {
      const view = buildUnit(a, this.layer, a.id ? room.spawns[a.id - 1].monster : run.classId, run, a.id === 0 ? outfits[run.outfit] : undefined)
      this.stage.scene.add(view.unit.root, view.foot)
      if ((a.action === 'slam' || a.action === 'cone') && a.progress < IMPACT) {
        const boss = bossOf(run, a), slot = phaseSlot(run), cone = a.action === 'cone' && boss?.cone
        this.fx.emit({ type: 'fx', fx: 'warning', from: a, to: a.aim, duration: a.duration * IMPACT,
          radius: cone ? cone.range[slot] : blastRadius(run, a), ...(cone ? { arc: cone.arc[slot], tint: 'frost' as const } : {}) })
        this.fx.advance(a.duration * a.progress)
      }
      return view
    })
    if (run.roomTime === 0 && run.phase === 'battle') {
      const h = run.actors[0]
      this.fx.emit({ type: 'fx', fx: 'spawn', from: h, to: h, radius: 1.48, duration: .79 })
      // 带着新强化进入下一层时，英雄播放一次成长演出。
      if (run.room > 0 || run.cycle > 0) this.fx.emit({ type: 'fx', fx: 'grow', from: h, to: h, radius: 1.2, duration: .95 })
    }
  }
  update(run: Run, dt: number, events: GameEvent[]) {
    if (run.actors !== this.current) this.reset(run)
    this.time += dt
    this.fx.advance(dt)
    this.shake *= Math.exp(-dt * 11)
    for (const v of this.views) { v.flash = Math.max(0, v.flash - dt * 8); v.shoveAge += dt }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const label = this.labels[i]
      label.age += dt
      if (label.age > .91) { label.el.remove(); this.labels.splice(i, 1) }
    }
    const hero = run.actors[0]
    for (const e of events) {
      if (e.type === 'fx') {
        this.fx.emit(e, this.low)
        if (e.fx === 'shock') this.shake = Math.max(this.shake, .3)
        continue
      }
      if (e.kind === 'damage' || e.kind === 'crit') {
        // 受击闪白与击退只改表现：位移是模拟坐标之外的瞬时偏移，不回写逻辑。
        const view = this.views[e.actor], amount = Number(e.text.slice(1))
        view.flash = 1
        const from = e.actor === 0 ? run.actors.find(a => a.model === 'boss' && a.hp > 0) ?? hero : hero
        const dx = e.at.x - from.x, dz = e.at.z - from.z, d = Math.hypot(dx, dz)
        if (e.actor === 0 && amount >= HEAVY) {
          if (d > 0) { view.shoveX = dx / d * .58; view.shoveZ = dz / d * .58; view.shoveAge = 0 }
          this.shake = Math.max(this.shake, .1 + amount * .006)
        } else if (e.actor !== 0 && e.kind === 'crit') {
          if (d > 0) { view.shoveX = dx / d * .2; view.shoveZ = dz / d * .2; view.shoveAge = 0 }
          this.shake = Math.max(this.shake, .05)
        }
      }
      const pos = this.stage.project(e.at.x, this.views[e.actor].unit.height + .24, e.at.z)
      const el = document.createElement('b')
      el.className = 'float ' + e.kind
      el.textContent = e.text
      this.layer.append(el)
      const bw = el.offsetWidth || 48, bh = el.offsetHeight || 20
      const spots: number[][] = []
      for (const dy of [-9, -27, -45, -63, -81]) for (const dx of [0, -24, 24, -48, 48]) spots.push([dx, dy])
      let slot = spots[0]
      for (const [dx, dy] of spots) {
        const x = pos.x + dx, y = pos.y + dy
        const rect = { left: x - bw / 2, top: y, right: x + bw / 2, bottom: y + bh }
        const hit = this.barBoxes.some(b => rect.left < b.right && b.left < rect.right && rect.top < b.bottom && b.top < rect.bottom)
        if (!hit && !this.labels.some(l => l.age < .4 && Math.abs(l.x - x) < (l.w + bw) / 2 + 2 && Math.abs(l.top - y) < (l.h + bh) / 2 + 2)) { slot = [dx, dy]; break }
      }
      el.style.left = (pos.x + slot[0]) + 'px'
      this.labels.push({ el, age: 0, top: pos.y + slot[1], x: pos.x + slot[0], w: bw, h: bh })
    }
  }
  draw(run: Run) {
    if (run.actors !== this.current || run.outfit !== this.outfit) this.reset(run)
    // 入场后缓慢推近，容纳侧翼。只依赖模拟坐标和时钟，读档或跳帧也能复现构图。
    const camera = this.stage.camera, hero = run.actors[0]
    const focus = (1 - Math.cos(Math.PI * Math.min(run.roomTime / 1.55, 1))) * .5
    camera.zoom = 1 + .22 * focus
    camera.position.set(9 + hero.x * .48 * focus, 12.8, 15.75 + hero.z * .48 * focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // 震动施加在场景根节点：模型与场景一起抖，血条和飘字保持稳定。
    this.stage.scene.position.set(Math.sin(this.time * 97) * this.shake, 0, Math.cos(this.time * 83) * this.shake)
    const growing = run.phase === 'battle' && (run.room > 0 || run.cycle > 0) && run.roomTime < .5
    // 先放置血条：按真实宽度寻找最近的不相交槽位，避免密集时相互叠压。
    const anchors: { x: number; y: number; w: number; h: number }[] = []
    for (const a of run.actors) {
      const view = this.views[a.id], { unit, bar, foot, circle, inner } = view, dead = a.hp === 0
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
      if (!dead && view.shoveAge < SHOVE) unit.pose(a.id === 0 ? 'knockback' : 'hit', view.shoveAge / SHOVE, this.time)
      else if (growing && a.id === 0) unit.pose('grow', run.roomTime / .5, this.time)
      else unit.pose(a.motion, a.progress, this.time + a.id * .73)
      if (view.flash > 0 || view.glowing) {
        const k = view.flash
        for (const m of view.lit) { if (a.id === 0) m.emissive.setRGB(.55 * k, .12 * k, .1 * k); else m.emissive.setRGB(.6 * k, .6 * k, .6 * k) }
        view.glowing = k > 0
      }
      foot.position.copy(unit.root.position)
      if (circle) {
        circle.visible = run.phase === 'ready' || a.shield > 0
        circle.rotation.y = this.time * .47
      }
      if (inner) inner.rotation.y = -this.time * .93
      // 满血单位不显示血条：开局与密集混战时减少漂浮物，受伤后才出现。
      bar.hidden = dead || a.model === 'boss' || a.hp === a.maxHp
      if (!bar.hidden) {
        const p = this.stage.project(a.x, unit.height + .31, a.z)
        const w = bar.offsetWidth || (a.id === 0 ? 43 : 33), h = bar.offsetHeight || 6
        let spot = p
        for (const dy of [0, -10, 10, -20, 20, -30, 30, -40, 40, -50, 50, -60, 60]) {
          if (!anchors.some(q => Math.abs(q.x - spot.x) < (q.w + w) / 2 + 2 && Math.abs(q.y - (p.y + dy)) < (q.h + h) / 2 + 2)) {
            spot = { x: p.x, y: p.y + dy }; break
          }
        }
        anchors.push({ x: spot.x, y: spot.y, w, h })
        bar.style.transform = 'translate(' + Math.round(spot.x) + 'px,' + Math.round(spot.y) + 'px) translate(-50%,-50%)'
        bar.style.setProperty('--hp', a.hp / a.maxHp * 100 + '%')
        bar.classList.toggle('frozen', a.chill > 0)
      }
    }
    this.barBoxes = anchors.map(q => ({ left: q.x - q.w / 2 - 1, top: q.y - q.h / 2 - 1, right: q.x + q.w / 2 + 1, bottom: q.y + q.h / 2 + 1 }))
    for (const { el, age, top } of this.labels) {
      el.style.top = top - Math.sqrt(age) * 33 + 'px'
      el.style.opacity = String(Math.min(1, (.91 - age) * 3))
      el.style.transform = 'translateX(-50%) scale(' + (1 + .27 * Math.sin(Math.min(1, age * 4) * Math.PI)) + ')'
    }
    this.stage.draw(this.time)
  }
}
