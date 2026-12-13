import { Base } from './Base'
import { CAMP_BOUNDARY_X_RATIO } from './CampEnvironment'
import {
  ARCHER_TOWER_PRICE,
  ArcherTower,
} from './ArcherTower'
import { DrawingRecognizer } from './DrawingRecognizer'
import { Enemy } from './Enemy'
import { Soldier } from './Soldier'
import { SOLDIER_CONFIG } from './soldierConfig'
import { ENEMY_REWARD } from './economyConfig'
import { BOSS_WAVE, WAVE_CONFIG } from './waveConfig'
import type {
  BattlefieldSize,
  Point,
  DrawingFeedback,
  SoldierType,
  Stroke,
  Tool,
  WarSnapshot,
  GameState,
  CoinReward,
  InkReward,
} from './types'

type Projectile = {
  x: number
  y: number
  target: Enemy | Soldier | ArcherTower
  damage: number
  team: 'friendly' | 'enemy'
  stuckTimer: number
  kind?: 'arrow' | 'fire-arrow' | 'base-arrow'
}

export type Fence = {
  kind: 'fence' | 'defense-line'
  isBoundary?: boolean
  x: number
  y: number
  health: number
  maxHealth: number
  animationTime: number
  repairTimer: number
  fadeTimer: number
  destructionTimer: number
}

const BASE_HEALTH = 500
const MAX_SOLDIERS = 24
const INITIAL_INK = 100
const INITIAL_COINS = 0
const MAX_INK = 200
const MAX_INK_FARMERS = 5
const INK_PRODUCTION_INTERVAL = 3.5
const INK_PRODUCTION_AMOUNT = 5
const FENCE_HEALTH = 360
const MAX_ACTIVE_DEFENSES = 7
const GATE_HEIGHT = 132
const GATE_ANIMATION_SECONDS = 0.4
const ENEMY_FENCE_CONTACT_TOLERANCE = 3
const MEDIC_FOLLOW_RADIUS = 58
const MEDIC_HEAL_RADIUS = 68
const MEDIC_HEAL_INTERVAL = 0.6
const MEDIC_HEAL_AMOUNT = 7
const ENGINEER_SUPPORT_RADIUS = 150
const ENGINEER_SUPPORT_INTERVAL = 0.8
const ENGINEER_BOOST_DURATION = 2.5
const BASE_REGENERATION_DELAY = 5
const BASE_REGENERATION_PER_SECOND = 8
const BASE_DEFENSE_RANGE = 420
const BASE_DEFENSE_INTERVAL = 1.25
const BASE_DEFENSE_DAMAGE = 18
export class GameEngine {
  private readonly base = new Base()
  private readonly drawingLayer = document.createElement('canvas')
  private readonly strokes: Stroke[] = []
  private readonly enemies: Enemy[] = []
  private readonly soldiers: Soldier[] = []
  private readonly projectiles: Projectile[] = []
  private readonly fences: Fence[] = []
  private readonly gatePassers = new Set<Soldier>()
  private readonly gateLaneOffsets = new Map<Soldier, number>()
  private gateOpenProgress = 0
  private readonly recognizedSketches = new Map<Stroke, number>()
  private preview: {
    soldier: Soldier
    remaining: number
  } | null = null
  private readonly recognizer = new DrawingRecognizer()
  private readonly lastSpawnAt = new Map<SoldierType, number>()
  private readonly unlockedSoldiers = new Set<SoldierType>(['swordsman'])
  private selectedSoldier: SoldierType = 'swordsman'
  private activeStroke: Stroke | null = null
  private pixelRatio = 1
  private lastSize: BattlefieldSize | null = null
  private readonly canvas: HTMLCanvasElement
  private animationFrame: number | null = null
  private previousFrameTime = 0
  private enemySpawnTimer = 0
  private inkTimer = 0
  private preparationTimer = 0
  private waveCompletedTimer = 0
  private waveIndex = 0
  private spawnedInWave = 0
  private spawnedSoldiers = 0
  private enemiesDefeated = 0
  private baseHealth = BASE_HEALTH
  private baseDamageCooldown = BASE_REGENERATION_DELAY
  private baseDefenseTimer = BASE_DEFENSE_INTERVAL
  private coins = INITIAL_COINS
  private coinsEarned = 0
  private ink = INITIAL_INK
  private status: GameState = 'menu'
  private pausedFrom: Exclude<GameState, 'paused'> = 'preparation'
  private bossHealth = 0
  private bossMaxHealth = 0
  private readonly onWarUpdate: (snapshot: WarSnapshot) => void
  private readonly onDrawingFeedback: (feedback: DrawingFeedback) => void
  private readonly onCoinReward: (reward: CoinReward) => void
  private readonly onInkReward: (reward: InkReward) => void
  private readonly enemyTargets = new Map<Enemy, import('./types').EnemyTarget>()
  private readonly archerTower = new ArcherTower()
  private archerTowerStatus: import('./ArcherTower').ArcherTowerStatus =
    'not-purchased'

  constructor(
    canvas: HTMLCanvasElement,
    onWarUpdate: (snapshot: WarSnapshot) => void,
    onDrawingFeedback: (feedback: DrawingFeedback) => void,
    onCoinReward: (reward: CoinReward) => void,
    onInkReward: (reward: InkReward) => void,
  ) {
    this.canvas = canvas
    this.onWarUpdate = onWarUpdate
    this.onDrawingFeedback = onDrawingFeedback
    this.onCoinReward = onCoinReward
    this.onInkReward = onInkReward
  }

  get canUndo(): boolean {
    return this.strokes.length > 0
  }

  setSelectedSoldier(type: SoldierType): void {
    if (!this.unlockedSoldiers.has(type)) return
    this.selectedSoldier = type
  }

  purchaseSoldier(type: SoldierType): boolean {
    if (this.unlockedSoldiers.has(type)) return false
    const price = SOLDIER_CONFIG[type].purchasePrice
    if (this.coins < price) {
      this.onDrawingFeedback({
        status: 'unaffordable',
        message: `${type.replace('-', ' ')} needs ${price} coins.`,
      })
      return false
    }

    this.coins -= price
    this.unlockedSoldiers.add(type)
    this.selectedSoldier = type
    this.onDrawingFeedback({
      status: 'recognized',
      drawing: {
        kind: 'soldier',
        type,
        confidence: 1,
      },
    })
    this.emitWarUpdate()
    return true
  }

  purchaseArcherTower(): boolean {
    if (this.archerTowerStatus === 'active') return false
    if (this.coins < ARCHER_TOWER_PRICE) {
      this.onDrawingFeedback({
        status: 'unaffordable',
        message: `The Archer Tower needs ${ARCHER_TOWER_PRICE} coins.`,
      })
      return false
    }

    this.coins -= ARCHER_TOWER_PRICE
    this.archerTowerStatus = 'active'
    this.archerTower.health = this.archerTower.maxHealth
    this.archerTower.alive = true
    this.archerTower.shotTimer = 0
    this.archerTower.animationTime = 0
    this.archerTower.destructionTimer = 0
    this.emitWarUpdate()
    return true
  }

  startWar(): void {
    if (this.status !== 'menu') return

    this.status = 'preparation'
    this.preparationTimer = WAVE_CONFIG[0].preparationSeconds
    this.base.update(0, this.getSize(), true)
    this.emitWarUpdate()
    this.previousFrameTime = performance.now()
    this.scheduleUpdate()
  }

  setPaused(paused: boolean): void {
    if (paused && this.status !== 'paused') {
      this.pausedFrom = this.status
      this.status = 'paused'
      this.emitWarUpdate()
      return
    }
    if (!paused && this.status === 'paused') {
      this.status = this.pausedFrom
      this.emitWarUpdate()
      this.previousFrameTime = performance.now()
      this.scheduleUpdate()
    }
  }

  restart(): void {
    this.dispose()
    this.resetGame()
    this.startWar()
  }

  mainMenu(): void {
    this.dispose()
    this.resetGame()
    this.render()
    this.scheduleUpdate()
  }

  get cooldownSeconds(): number {
    const lastSpawn = this.lastSpawnAt.get(this.selectedSoldier) ?? -Infinity
    return Math.max(
      0,
      SOLDIER_CONFIG[this.selectedSoldier].cooldown -
        (performance.now() - lastSpawn) / 1000,
    )
  }

  dispose(): void {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame)
      this.animationFrame = null
    }
  }

  private scheduleUpdate(): void {
    if (this.status === 'paused' || this.animationFrame !== null) return
    this.animationFrame = requestAnimationFrame(this.update)
  }

  resize(): BattlefieldSize {
    const bounds = this.canvas.getBoundingClientRect()
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.max(1, Math.round(bounds.width))
    const height = Math.max(1, Math.round(bounds.height))
    const size = { width, height }
    if (
      this.lastSize &&
      (this.lastSize.width !== width || this.lastSize.height !== height)
    ) {
      this.rescaleWorld(this.lastSize, size)
    }
    this.lastSize = size

    const bitmapWidth = Math.round(width * this.pixelRatio)
    const bitmapHeight = Math.round(height * this.pixelRatio)
    if (
      this.canvas.width === bitmapWidth &&
      this.canvas.height === bitmapHeight &&
      this.drawingLayer.width === bitmapWidth &&
      this.drawingLayer.height === bitmapHeight
    ) {
      return size
    }

    this.canvas.width = bitmapWidth
    this.canvas.height = bitmapHeight
    this.drawingLayer.width = this.canvas.width
    this.drawingLayer.height = this.canvas.height

    const context = this.canvas.getContext('2d')
    context?.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0)
    this.drawingLayer
      .getContext('2d')
      ?.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0)
    this.render()
    this.scheduleUpdate()

    return size
  }

  private rescaleWorld(
    previousSize: BattlefieldSize,
    nextSize: BattlefieldSize,
  ): void {
    const scaleX = nextSize.width / previousSize.width
    const scaleY = nextSize.height / previousSize.height
    const scalePosition = (position: Point) => {
      position.x *= scaleX
      position.y *= scaleY
    }

    for (const soldier of this.soldiers) {
      soldier.x *= scaleX
      soldier.y *= scaleY
      soldier.formationX *= scaleX
      soldier.formationY *= scaleY
    }
    for (const enemy of this.enemies) {
      enemy.x *= scaleX
      enemy.y *= scaleY
    }
    for (const projectile of this.projectiles) {
      projectile.x *= scaleX
      projectile.y *= scaleY
    }
    for (const fence of this.fences) {
      if (fence.isBoundary) continue
      fence.x *= scaleX
      fence.y *= scaleY
    }
    for (const stroke of this.strokes) {
      stroke.points.forEach(scalePosition)
    }
    this.activeStroke?.points.forEach(scalePosition)
    if (this.preview) {
      const { soldier } = this.preview
      soldier.x *= scaleX
      soldier.y *= scaleY
      soldier.formationX *= scaleX
      soldier.formationY *= scaleY
    }
    for (const [soldier, offset] of this.gateLaneOffsets) {
      this.gateLaneOffsets.set(soldier, offset * scaleY)
    }
  }

  startStroke(point: Point, tool: Tool): void {
    this.activeStroke = { tool, points: [point] }
  }

  extendStroke(point: Point): void {
    if (!this.activeStroke) return

    const previous = this.activeStroke.points.at(-1)
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 1) {
      return
    }

    this.activeStroke.points.push(point)
    this.render()
  }

  finishStroke(): boolean {
    if (!this.activeStroke) return false

    const stroke = this.activeStroke
    this.strokes.push(stroke)
    const size = this.getSize()
    const drawing =
      stroke.tool === 'pencil'
        ? this.recognizer.recognize(
            stroke,
            this.selectedSoldier,
            Math.min(size.width / 900, size.height / 560),
          )
        : null
    this.activeStroke = null
    if (
      this.status !== 'preparation' &&
      this.status !== 'wave-active' &&
      this.status !== 'boss-battle' &&
      this.status !== 'wave-completed'
    ) {
      this.onDrawingFeedback({
        status: 'invalid',
        message: 'Start the war before summoning soldiers.',
      })
      this.render()
      return true
    }
    if (stroke.tool === 'eraser') {
      this.render()
      return true
    }
    if (drawing) {
      if (
        drawing.kind === 'soldier' &&
        !this.unlockedSoldiers.has(drawing.type)
      ) {
        this.onDrawingFeedback({
          status: 'invalid',
          message: 'Purchase this soldier before drawing it.',
        })
        this.render()
        return true
      }
      if (
        drawing.kind === 'soldier' &&
        this.ink < SOLDIER_CONFIG[drawing.type].inkCost
      ) {
        this.onDrawingFeedback({
          status: 'unaffordable',
          message: `This soldier needs ${SOLDIER_CONFIG[drawing.type].inkCost} ink.`,
        })
        this.render()
        return true
      }
      const feedback = this.applyDrawing(drawing)
      if (feedback.status === 'recognized') {
        this.recognizedSketches.set(stroke, 0.55)
      }
      this.onDrawingFeedback(feedback)
    } else {
      this.onDrawingFeedback({
        status: 'invalid',
        message: 'Unknown Shape',
      })
    }
    this.render()
    return true
  }

  undo(): boolean {
    if (!this.strokes.length) return false
    this.strokes.pop()
    this.render()
    return true
  }

  clear(): boolean {
    if (!this.strokes.length) return false
    this.strokes.length = 0
    this.recognizedSketches.clear()
    this.render()
    return true
  }

  render(): void {
    const context = this.canvas.getContext('2d')
    if (!context) return

    const size = this.getSize()
    context.clearRect(0, 0, size.width, size.height)
    this.ensureBoundaryFence(size)
    this.drawTerrain(context, size)
    this.base.drawEnvironment(context, size)
    this.base.draw(context, size, this.baseHealth, BASE_HEALTH)
    this.base.drawPeople(context, size)
    if (this.archerTowerStatus !== 'not-purchased') {
      this.archerTower.draw(context, size)
    }
    this.drawStrokes(size)
    context.drawImage(this.drawingLayer, 0, 0, size.width, size.height)
    this.drawWar(context, size)
  }

  private readonly update = (time: number): void => {
    this.animationFrame = null
    if (this.status === 'paused') return

    const deltaSeconds = Math.min((time - this.previousFrameTime) / 1000, 0.05)
    this.previousFrameTime = time
    const size = this.getSize()
    const warActive = this.isWarActive()

    this.ensureBoundaryFence(size)
    this.updateGateAnimation(deltaSeconds)
    if (!warActive) {
      this.base.update(deltaSeconds, size, false)
      this.updateBaseRegeneration(deltaSeconds)
      if (this.archerTowerStatus === 'destroyed') {
        this.archerTower.update(deltaSeconds)
      }
      this.render()
      this.scheduleUpdate()
      return
    }

    this.enemySpawnTimer += deltaSeconds
    this.inkTimer += deltaSeconds
    this.updateFences(deltaSeconds)
    this.updateArcherTower(deltaSeconds)
    if (this.inkTimer >= INK_PRODUCTION_INTERVAL) {
      this.produceInk()
      this.inkTimer = 0
    }
    if (this.status === 'preparation') {
      const displayedSeconds = Math.ceil(this.preparationTimer)
      this.preparationTimer -= deltaSeconds
      if (this.preparationTimer <= 0) {
        this.startCurrentWave()
      } else if (Math.ceil(this.preparationTimer) !== displayedSeconds) {
        this.emitWarUpdate()
      }
    } else if (this.status === 'wave-completed') {
      this.waveCompletedTimer -= deltaSeconds
      if (this.waveCompletedTimer <= 0) {
        this.status = 'preparation'
        this.preparationTimer =
          WAVE_CONFIG[this.waveIndex]?.preparationSeconds ??
          BOSS_WAVE.preparationSeconds
        this.emitWarUpdate()
      }
    } else {
      const wave = this.status === 'boss-battle' ? BOSS_WAVE : WAVE_CONFIG[this.waveIndex]
      if (
        this.spawnedInWave < wave.enemyCount &&
        this.enemySpawnTimer >= wave.spawnInterval
      ) {
        this.spawnEnemy(size)
        this.enemySpawnTimer = 0
      }
    }

    if (this.status !== 'wave-completed') {
      this.updateSoldiers(deltaSeconds, size)
      this.updateGatePassers(size)
      this.updateEnemies(deltaSeconds, size)
      this.updateProjectiles(deltaSeconds)
      this.updateBaseDefense(deltaSeconds, size)
      this.updateBaseRegeneration(deltaSeconds)
    }
    this.removeDefeated()
    this.checkWaveProgress()
    this.updateSketches(deltaSeconds)
    this.updatePreview(deltaSeconds)
    this.base.update(deltaSeconds, size, warActive)
    this.render()
    this.scheduleUpdate()
  }

  private isWarActive(): boolean {
    return (
      this.status === 'preparation' ||
      this.status === 'wave-active' ||
      this.status === 'boss-battle' ||
      this.status === 'wave-completed'
    )
  }

  private ensureBoundaryFence(size: BattlefieldSize): void {
    let boundary = this.fences.find((fence) => fence.isBoundary)
    if (!boundary) {
      boundary = {
        kind: 'defense-line',
        isBoundary: true,
        x: size.width * CAMP_BOUNDARY_X_RATIO,
        y: 0,
        health: FENCE_HEALTH,
        maxHealth: FENCE_HEALTH,
        animationTime: 0,
        repairTimer: 0,
        fadeTimer: 0,
        destructionTimer: 0,
      }
      this.fences.push(boundary)
    } else {
      boundary.x = size.width * CAMP_BOUNDARY_X_RATIO
    }
  }

  private updateGateAnimation(deltaSeconds: number): void {
    for (const soldier of this.gatePassers) {
      if (!soldier.alive) {
        this.gatePassers.delete(soldier)
        this.gateLaneOffsets.delete(soldier)
      }
    }

    const target = this.gatePassers.size > 0 ? 1 : 0
    const amount = deltaSeconds / GATE_ANIMATION_SECONDS
    this.gateOpenProgress =
      target > this.gateOpenProgress
        ? Math.min(target, this.gateOpenProgress + amount)
        : Math.max(target, this.gateOpenProgress - amount)
  }

  private updateGatePassers(size: BattlefieldSize): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    const wallX = size.width * CAMP_BOUNDARY_X_RATIO
    for (const soldier of this.gatePassers) {
      if (
        !soldier.alive ||
        soldier.x >= wallX + soldier.radius * scale + 4 * scale
      ) {
        this.gatePassers.delete(soldier)
        this.gateLaneOffsets.delete(soldier)
      }
    }
  }

  private getSize(): BattlefieldSize {
    return {
      width: this.canvas.clientWidth,
      height: this.canvas.clientHeight,
    }
  }

  private startCurrentWave(): void {
    this.spawnedInWave = 0
    this.enemySpawnTimer = 0
    this.status =
      this.waveIndex === WAVE_CONFIG.length ? 'boss-battle' : 'wave-active'
    this.emitWarUpdate()
  }

  private resetGame(): void {
    this.status = 'menu'
    this.waveIndex = 0
    this.spawnedInWave = 0
    this.spawnedSoldiers = 0
    this.enemiesDefeated = 0
    this.baseHealth = BASE_HEALTH
    this.baseDamageCooldown = BASE_REGENERATION_DELAY
    this.baseDefenseTimer = BASE_DEFENSE_INTERVAL
    this.coins = INITIAL_COINS
    this.coinsEarned = 0
    this.ink = INITIAL_INK
    this.enemySpawnTimer = 0
    this.preparationTimer = 0
    this.waveCompletedTimer = 0
    this.bossHealth = 0
    this.bossMaxHealth = 0
    this.archerTowerStatus = 'not-purchased'
    this.archerTower.health = this.archerTower.maxHealth
    this.archerTower.alive = true
    this.archerTower.shotTimer = 0
    this.archerTower.animationTime = 0
    this.archerTower.destructionTimer = 0
    this.enemies.length = 0
    this.soldiers.length = 0
    this.projectiles.length = 0
    this.fences.length = 0
    this.gatePassers.clear()
    this.gateLaneOffsets.clear()
    this.gateOpenProgress = 0
    this.base.resetCamp(this.getSize())
    this.enemyTargets.clear()
    this.strokes.length = 0
    this.recognizedSketches.clear()
    this.lastSpawnAt.clear()
    this.unlockedSoldiers.clear()
    this.unlockedSoldiers.add('swordsman')
    this.selectedSoldier = 'swordsman'
    this.preview = null
    this.emitWarUpdate()
  }


private spawnEnemy(size: BattlefieldSize): void {
  const wave =
    this.status === 'boss-battle'
      ? BOSS_WAVE
      : WAVE_CONFIG[this.waveIndex]

  const type = wave.enemyTypes[
    (this.spawnedInWave + this.waveIndex) %
      wave.enemyTypes.length
  ]

  // Vertical enemy formation
  const laneCount = 3
  const laneIndex = this.spawnedInWave % laneCount

  const topY = size.height * 0.25
  const bottomY = size.height * 0.70

  const spacing = (bottomY - topY) / (laneCount - 1)

  const spawnY = topY + laneIndex * spacing

  const scale = Math.min(size.width / 900, size.height / 560)
  const radius = 18 * (type === 'boss' ? 2.1 : 1) * scale

  const enemy = new Enemy(
    type,
    size.width - radius * 1.2,
    spawnY,
    this.waveIndex,
    wave.healthMultiplier,
    wave.damageMultiplier,
    wave.speedMultiplier,
  )

  this.enemies.push(enemy)

  if (type === 'boss') {
    this.bossHealth = enemy.health
    this.bossMaxHealth = enemy.stats.health
  }

  this.spawnedInWave += 1
}


  private spawnSoldier(
    size: BattlefieldSize,
    type: SoldierType,
  ): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    const groundY = size.height * 0.77
    const laneOffset = (((this.spawnedSoldiers * 47) % 76) - 38) * scale

    const soldier = new Soldier(
      type,
      Math.max(88 * scale, size.width * 0.14),
      groundY + laneOffset,
    )
    this.soldiers.push(soldier)
    this.assignFormation(soldier, size)
    if (soldier.formationX > size.width * CAMP_BOUNDARY_X_RATIO) {
      this.gatePassers.add(soldier)
      this.gateLaneOffsets.set(
        soldier,
        ((this.spawnedSoldiers % 3) - 1) * 40 * scale,
      )
    }
    this.spawnedSoldiers += 1
    this.emitWarUpdate()
  }

private applyDrawing(
  drawing:
    | { kind: 'soldier'; type: SoldierType; confidence: number }
    | { kind: 'fence' },
): DrawingFeedback {
  const size = this.getSize()

  // Handle fence drawing
  if (drawing.kind === 'fence') {
  const latestStroke = this.strokes.at(-1)

  if (!latestStroke || latestStroke.points.length < 8) {
    return {
      status: 'invalid',
      message: 'Invalid fence drawing.',
    }
  }

  const bounds = this.getStrokeBounds(latestStroke.points)

  const scale = Math.min(size.width / 900, size.height / 560)

  const fenceWidth = Math.max(50 * scale, bounds.maxX - bounds.minX)
  const fenceHeight = Math.max(60 * scale, bounds.maxY - bounds.minY)

  // Prevent fences from being placed outside the battlefield.
  const fenceX = Math.max(
    fenceWidth / 2,
    Math.min(size.width - fenceWidth / 2, bounds.centerX),
  )

  const fenceY = Math.max(
    fenceHeight,
    Math.min(size.height * 0.77, bounds.maxY),
  )

  const overlappingFence = this.fences
    .filter((fence) => !fence.isBoundary && fence.kind === 'fence')
    .find(
      (fence) =>
        Math.hypot(fence.x - fenceX, fence.y - fenceY) <
        55 * scale,
    )
  if (overlappingFence) {
    if (overlappingFence.health > 0 && overlappingFence.health >= overlappingFence.maxHealth) {
      return {
        status: 'limit',
        message: 'A fence already occupies this position.',
      }
    }
    if (overlappingFence.health > 0) {
      overlappingFence.health = FENCE_HEALTH
      overlappingFence.animationTime = 0
      overlappingFence.repairTimer = 0.35
      overlappingFence.fadeTimer = 0
      overlappingFence.destructionTimer = 0
      return {
        status: 'recognized',
        drawing,
      }
    }
    const index = this.fences.indexOf(overlappingFence)
    if (index >= 0) this.fences.splice(index, 1)
  }

  if (
    this.fences.filter(
      (fence) => !fence.isBoundary && fence.health > 0,
    ).length >= MAX_ACTIVE_DEFENSES
  ) {
    return {
      status: 'limit',
      message: `You can only have ${MAX_ACTIVE_DEFENSES} active defenses.`,
    }
  }

  this.fences.push({
    kind: 'fence',
    x: fenceX,
    y: fenceY,
    health: FENCE_HEALTH,
    maxHealth: FENCE_HEALTH,
    animationTime: 0,
    repairTimer: 0,
    fadeTimer: 0,
    destructionTimer: 0,
  })

  return {
    status: 'recognized',
    drawing,
  }
}

  // Handle soldier drawing
  const livingSoldiers = this.soldiers.filter(
    (soldier) => soldier.alive,
  ).length

  if (livingSoldiers >= MAX_SOLDIERS) {
    return {
      status: 'limit',
      message: 'The army is at its soldier limit.',
    }
  }

  const config = SOLDIER_CONFIG[drawing.type]

  if (
    drawing.type === 'ink-farmer' &&
    this.soldiers.filter(
      (soldier) => soldier.alive && soldier.type === 'ink-farmer',
    ).length >= MAX_INK_FARMERS
  ) {
    return {
      status: 'limit',
      message: 'The ink-farmer limit is five.',
    }
  }

  const now = performance.now()
  const previousSpawn = this.lastSpawnAt.get(drawing.type) ?? -Infinity

  if (now - previousSpawn < config.cooldown * 1000) {
    return {
      status: 'cooldown',
      message: `${drawing.type.replace('-', ' ')} is still gathering ink.`,
    }
  }

  if (drawing.type !== 'ink-farmer' && this.ink < config.inkCost) {
    return {
      status: 'unaffordable',
      message: `This soldier needs ${config.inkCost} ink.`,
    }
  }

  if (drawing.type !== 'ink-farmer') {
    this.ink -= config.inkCost
  }

  this.lastSpawnAt.set(drawing.type, now)
  this.spawnSoldier(size, drawing.type)

  const bounds = this.getStrokeBounds(
    this.strokes.at(-1)?.points ?? [],
  )

  this.preview = {
    soldier: new Soldier(
      drawing.type,
      bounds.centerX || size.width * 0.5,
      bounds.maxY || size.height * 0.6,
    ),
    remaining: 0.28,
  }

  this.preview.soldier.spawnProgress = 1

  return {
    status: 'recognized',
    drawing,
  }
}
  private getStrokeBounds(points: Point[]): {
    minX: number
    maxX: number
    minY: number
    maxY: number
    centerX: number
  } {
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    return { minX, maxX, minY, maxY, centerX: (minX + maxX) / 2 }
  }

  private updateSoldiers(
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    for (const soldier of this.soldiers) {
      soldier.update(deltaSeconds)
      if (!soldier.alive) continue

      if (soldier.type === 'ink-farmer') {
        soldier.moveTowardFormation(deltaSeconds * scale)
        continue
      }

      if (soldier.type === 'medic') {
        if (
          soldier.medicTarget &&
          (!soldier.medicTarget.alive ||
            soldier.medicTarget.health >= soldier.medicTarget.stats.health)
        ) {
          soldier.medicTarget = null
        }
        if (!soldier.medicTarget) {
          soldier.medicTarget = this.soldiers
            .filter(
              (ally) =>
                ally.alive &&
                ally !== soldier &&
                ally.health < ally.stats.health,
            )
            .sort(
              (left, right) =>
                Math.hypot(left.x - soldier.x, left.y - soldier.y) -
                Math.hypot(right.x - soldier.x, right.y - soldier.y),
            )[0] ?? null
        }

        if (soldier.medicTarget) {
          const target = soldier.medicTarget
          const distance = Math.hypot(
            target.x - soldier.x,
            target.y - soldier.y,
          )
          if (distance > MEDIC_FOLLOW_RADIUS * scale) {
            this.moveSoldierToward(
              soldier,
              target.x,
              target.y,
              deltaSeconds,
              size,
            )
          } else if (
            distance <= MEDIC_HEAL_RADIUS * scale &&
            soldier.healingTimer <= 0
          ) {
            target.heal(MEDIC_HEAL_AMOUNT)
            soldier.healingPulse = 0.42
            soldier.healingTimer = MEDIC_HEAL_INTERVAL
          }
        } else {
          const frontline = this.soldiers
          .filter(
            (ally) =>
              ally.alive &&
              ally !== soldier &&
              ally.type !== 'medic' &&
              ally.type !== 'ink-farmer',
          )
          .sort((left, right) => right.x - left.x)[0]
          if (frontline) {
            this.moveSoldierToward(
              soldier,
              frontline.x - 82 * scale,
              frontline.y,
              deltaSeconds,
              size,
            )
          } else {
          this.moveSoldierToward(
            soldier,
            soldier.formationX,
            soldier.formationY,
            deltaSeconds,
            size,
          )
          }
        }
        continue
      }

      if (soldier.type === 'engineer') {
        if (soldier.supportTimer >= ENGINEER_SUPPORT_INTERVAL) {
          const damagedFence = this.fences
            .filter(
              (fence) =>
                !fence.isBoundary &&
                fence.health > 0 &&
                fence.health < fence.maxHealth,
            )
            .sort(
              (left, right) =>
                Math.hypot(left.x - soldier.x, left.y - soldier.y) -
                Math.hypot(right.x - soldier.x, right.y - soldier.y),
            )[0]
          if (
            damagedFence &&
            Math.hypot(damagedFence.x - soldier.x, damagedFence.y - soldier.y) <
              ENGINEER_SUPPORT_RADIUS * scale
          ) {
            damagedFence.health = Math.min(
              damagedFence.maxHealth,
              damagedFence.health + 18,
            )
            damagedFence.repairTimer = 0.35
            soldier.boost(ENGINEER_BOOST_DURATION)
          }

          const nearbySoldiers = this.soldiers.filter(
            (ally) =>
              ally.alive &&
              ally !== soldier &&
              Math.hypot(ally.x - soldier.x, ally.y - soldier.y) <
                ENGINEER_SUPPORT_RADIUS * scale,
          )
          const supportedSoldier =
            nearbySoldiers
              .filter((ally) => ally.state === 'attacking')
              .sort(
                (left, right) =>
                  Math.hypot(left.x - soldier.x, left.y - soldier.y) -
                  Math.hypot(right.x - soldier.x, right.y - soldier.y),
              )[0] ??
            nearbySoldiers
              .sort(
                (left, right) =>
                  Math.hypot(left.x - soldier.x, left.y - soldier.y) -
                  Math.hypot(right.x - soldier.x, right.y - soldier.y),
              )[0]
          if (supportedSoldier) {
            supportedSoldier.boost(ENGINEER_BOOST_DURATION)
            soldier.boost(ENGINEER_BOOST_DURATION)
          }
          soldier.supportTimer = 0
        }

        const nearbyAttacker = this.soldiers
          .filter(
            (ally) =>
              ally.alive &&
              ally !== soldier &&
              ally.state === 'attacking' &&
              Math.hypot(ally.x - soldier.x, ally.y - soldier.y) <
                ENGINEER_SUPPORT_RADIUS * scale,
          )
          .sort(
            (left, right) =>
              Math.hypot(left.x - soldier.x, left.y - soldier.y) -
              Math.hypot(right.x - soldier.x, right.y - soldier.y),
          )[0]
        if (nearbyAttacker) {
          const supportX = Math.min(
            nearbyAttacker.formationX - 54 * scale,
            nearbyAttacker.x - 54 * scale,
          )
          const supportY = nearbyAttacker.y
          this.moveSoldierToward(
            soldier,
            supportX,
            supportY,
            deltaSeconds,
            size,
          )
        } else {
          const frontline = this.soldiers
            .filter(
              (ally) =>
                ally.alive &&
                (ally.type === 'swordsman' ||
                  ally.type === 'shield-guard' ||
                  ally.type === 'spearman'),
            )
            .sort(
              (left, right) =>
                right.x - left.x,
            )[0]
          if (frontline) {
            this.moveSoldierToward(
              soldier,
              Math.min(frontline.x - 54 * scale, soldier.formationX),
              frontline.y,
              deltaSeconds,
              size,
            )
          } else {
            this.moveSoldierToward(
              soldier,
              soldier.formationX,
              soldier.formationY,
              deltaSeconds,
              size,
            )
          }
        }
        continue
      }

      const target = this.enemies
        .filter((enemy) => enemy.alive)
        .sort(
          (left, right) =>
            Math.hypot(left.x - soldier.x, left.y - soldier.y) -
            Math.hypot(right.x - soldier.x, right.y - soldier.y),
        )[0]

      if (!target) {
        this.moveSoldierToward(
          soldier,
          soldier.formationX,
          soldier.formationY,
          deltaSeconds,
          size,
        )
        continue
      }

      const distance = Math.hypot(target.x - soldier.x, target.y - soldier.y)
      const defenseActive = this.fences.some((fence) => fence.health > 0)
      if (distance > soldier.stats.range * scale) {
        const archerCount = this.soldiers.filter(
          (ally) => ally.alive && ally.type === 'archer',
        ).length
        const archerIndex = this.soldiers
          .filter((ally) => ally.alive && ally.type === 'archer')
          .indexOf(soldier)
        if (
          defenseActive &&
          soldier.type === 'archer' &&
          archerCount <= 5 &&
          archerIndex < 5
        ) {
          this.moveSoldierToward(
            soldier,
            soldier.formationX,
            soldier.formationY,
            deltaSeconds,
            size,
          )
        } else {
          this.moveSoldierToward(
            soldier,
            target.x,
            target.y,
            deltaSeconds,
            size,
          )
        }
      } else if (soldier.attackTimer >= soldier.stats.attackInterval) {
        this.attack(soldier, target)
      }
    }
  }

  private moveSoldierToward(
    soldier: Soldier,
    targetX: number,
    targetY: number,
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    const wallX = size.width * CAMP_BOUNDARY_X_RATIO
    const radius = soldier.radius * scale

    if (soldier.x < wallX + radius && targetX > wallX + radius) {
      this.gatePassers.add(soldier)
      const gateY =
        size.height / 2 + (this.gateLaneOffsets.get(soldier) ?? 0)
      const openingHalfHeight = Math.max(
        0,
        GATE_HEIGHT * scale / 2 - radius,
      )
      if (
        this.gateOpenProgress < 0.98 ||
        Math.abs(soldier.y - gateY) > openingHalfHeight
      ) {
        soldier.moveToward(
          wallX - radius - 4 * scale,
          gateY,
          deltaSeconds * scale,
        )
      } else {
          soldier.moveToward(
            wallX + radius + 4 * scale,
            gateY,
            deltaSeconds * scale,
          )
      }
      return
    }

    soldier.moveToward(targetX, targetY, deltaSeconds * scale)
  }

  private updateEnemies(deltaSeconds: number, size: BattlefieldSize): void {
    for (const enemy of this.enemies) {
      enemy.update(deltaSeconds)
      if (!enemy.alive) continue
      this.clampEnemyToBattlefield(enemy, size)

      const decision = this.getEnemyTarget(enemy)
      if (decision.kind === 'soldier') {
        this.updateEnemySoldierTarget(
          enemy,
          decision.target,
          deltaSeconds,
          size,
        )
      } else if (decision.kind === 'tower') {
        this.updateEnemyTowerTarget(enemy, size, deltaSeconds)
      } else if (decision.kind === 'fence') {
        this.updateEnemyFenceTarget(enemy, decision.target, deltaSeconds, size)
      } else {
        this.updateEnemyBaseTarget(enemy, size, deltaSeconds)
      }
      this.clampEnemyToBattlefield(enemy, size)
    }
    this.separateEnemies(size)
  }

  private getEnemyTarget(enemy: Enemy): import('./types').EnemyTarget {
    const current = this.enemyTargets.get(enemy)
    const size = this.getSize()
    if (
      current?.kind === 'soldier' &&
      this.isSoldierNearby(enemy, current.target, size)
    ) {
      return current
    }
    if (current?.kind === 'tower' && this.isTowerNearby(enemy, size)) {
      return current
    }

    const soldier = this.soldiers
      .filter(
        (candidate) =>
          this.isSoldierNearby(enemy, candidate, size),
      )
      .sort(
        (left, right) =>
          Math.hypot(left.x - enemy.x, left.y - enemy.y) -
          Math.hypot(right.x - enemy.x, right.y - enemy.y),
      )[0]
    const towerPosition =
      this.archerTowerStatus === 'active' && this.archerTower.alive
        ? this.archerTower.getPosition(size)
        : null
    const towerDistance =
      towerPosition && this.isTowerNearby(enemy, size)
        ? Math.hypot(
            towerPosition.x - enemy.x,
            towerPosition.y - enemy.y,
          )
        : Infinity
    const soldierDistance = soldier
      ? Math.hypot(soldier.x - enemy.x, soldier.y - enemy.y)
      : Infinity

    if (soldier && soldierDistance <= towerDistance) {
      const target: import('./types').EnemyTarget = {
        kind: 'soldier',
        target: soldier,
      }
      this.enemyTargets.set(enemy, target)
      return target
    }
    if (towerDistance < Infinity) {
      const target: import('./types').EnemyTarget = {
        kind: 'tower',
        target: this.archerTower,
      }
      this.enemyTargets.set(enemy, target)
      return target
    }

    if (
      current?.kind === 'fence' &&
      current.target.health > 0 &&
      (this.isFenceBlockingPath(enemy, current.target, size) ||
        this.isFenceFaceToFace(enemy, current.target, size))
    ) {
      return current
    }

    const encounteredFence = this.fences
      .filter(
        (candidate) =>
          candidate.health > 0 &&
          !candidate.isBoundary &&
          this.isFenceFaceToFace(enemy, candidate, size),
      )
      .sort(
        (left, right) =>
          this.getFenceDistance(enemy, left, size) -
          this.getFenceDistance(enemy, right, size),
      )[0]
    if (encounteredFence) {
      const target: import('./types').EnemyTarget = {
        kind: 'fence',
        target: encounteredFence,
      }
      this.enemyTargets.set(enemy, target)
      return target
    }

    this.enemyTargets.delete(enemy)

    const fence = this.fences
      .filter(
        (candidate) =>
          candidate.health > 0 &&
          this.isFenceBlockingPath(enemy, candidate, size),
      )
      .sort(
        (left, right) =>
          this.getFenceDistance(enemy, left, size) -
          this.getFenceDistance(enemy, right, size),
      )[0]

    if (fence) {
      const target: import('./types').EnemyTarget = {
        kind: 'fence',
        target: fence,
      }
      this.enemyTargets.set(enemy, target)
      return target
    }

    const target: import('./types').EnemyTarget = {
      kind: 'base',
      target: null,
    }
    this.enemyTargets.set(enemy, target)
    return target
  }

  private isSoldierNearby(
    enemy: Enemy,
    soldier: Soldier,
    size: BattlefieldSize,
  ): boolean {
    const distance = Math.hypot(soldier.x - enemy.x, soldier.y - enemy.y)
    return (
      soldier.alive &&
      distance <= this.getNearbyTargetRange(enemy, size) &&
      !this.isTargetBlockedByFence(
        enemy,
        soldier.x,
        soldier.y,
        size,
      )
    )
  }

  private isTowerNearby(enemy: Enemy, size: BattlefieldSize): boolean {
    if (
      this.archerTowerStatus !== 'active' ||
      !this.archerTower.alive
    ) {
      return false
    }
    const position = this.archerTower.getPosition(size)
    return (
      Math.hypot(position.x - enemy.x, position.y - enemy.y) <=
        this.getNearbyTargetRange(enemy, size) &&
      !this.isTargetBlockedByFence(
        enemy,
        position.x,
        position.y,
        size,
      )
    )
  }

  private getNearbyTargetRange(
    enemy: Enemy,
    size: BattlefieldSize,
  ): number {
    const scale = Math.min(size.width / 900, size.height / 560)
    return (enemy.type === 'archer' ? enemy.stats.range : 112) * scale
  }

  private getEnemyCollisionRadius(
    enemy: Enemy,
    size: BattlefieldSize,
  ): number {
    const scale = Math.min(size.width / 900, size.height / 560)
    return enemy.radius * (enemy.type === 'boss' ? 2.1 : 1) * scale
  }

  private clampEnemyToBattlefield(
    enemy: Enemy,
    size: BattlefieldSize,
  ): void {
    const radius = this.getEnemyCollisionRadius(enemy, size)
    const minX = Math.min(size.width / 2, radius * 1.2)
    const maxX = Math.max(minX, size.width - radius * 1.2)
    const minY = Math.min(size.height / 2, radius * 1.9)
    const maxY = Math.max(minY, size.height - radius * 1.6)

    enemy.x = Math.max(minX, Math.min(maxX, enemy.x))
    enemy.y = Math.max(minY, Math.min(maxY, enemy.y))
  }

  private moveEnemyToward(
    enemy: Enemy,
    targetX: number,
    targetY: number,
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    enemy.moveToward(targetX, targetY, deltaSeconds * scale)
  }

  private getBaseAttackPosition(
    enemy: Enemy,
    size: BattlefieldSize,
  ): Point {
    const scale = Math.min(size.width / 900, size.height / 560)
    const radius = this.getEnemyCollisionRadius(enemy, size)
    const horizontalMargin = Math.min(size.width / 2, radius * 1.2)
    const left = Math.max(18 * scale, size.width * 0.035)
    const groundY = size.height * 0.77
    const top = groundY - 190 * scale
    return {
      x: Math.min(left + 172 * scale, size.width - horizontalMargin),
      y: Math.max(top + 58 * scale, Math.min(groundY - 13 * scale, enemy.y)),
    }
  }

  private isFenceBlockingPath(
    enemy: Enemy,
    fence: Fence,
    size: BattlefieldSize,
  ): boolean {
    const target = this.getBaseAttackPosition(enemy, size)
    if (fence.isBoundary) {
      return (enemy.x - fence.x) * (target.x - fence.x) < 0
    }

    return this.isFenceBlockingSegment(
      enemy,
      target.x,
      target.y,
      fence,
      size,
    )
  }

  private isTargetBlockedByFence(
    enemy: Enemy,
    targetX: number,
    targetY: number,
    size: BattlefieldSize,
  ): boolean {
    return this.fences.some(
      (fence) =>
        fence.health > 0 &&
        this.isFenceBlockingSegment(enemy, targetX, targetY, fence, size),
    )
  }

  private isFenceBlockingSegment(
    enemy: Enemy,
    targetX: number,
    targetY: number,
    fence: Fence,
    size: BattlefieldSize,
  ): boolean {
    const pathX = targetX - enemy.x
    const pathY = targetY - enemy.y
    const scale = Math.min(size.width / 900, size.height / 560)
    const radius = this.getEnemyCollisionRadius(enemy, size)
    const bounds = {
      left:
        fence.kind === 'defense-line'
          ? fence.x - 4 * scale - radius
          : fence.x - 34 * scale - radius,
      right:
        fence.kind === 'defense-line'
          ? fence.x + 4 * scale + radius
          : fence.x + 34 * scale + radius,
      top:
        fence.kind === 'defense-line'
          ? -radius
          : fence.y - 82 * scale - radius,
      bottom:
        fence.kind === 'defense-line'
          ? size.height + radius
          : fence.y + radius,
    }

    const axisInterval = (
      start: number,
      delta: number,
      min: number,
      max: number,
    ): [number, number] | null => {
      if (Math.abs(delta) < 1e-8) {
        return start >= min && start <= max ? [-Infinity, Infinity] : null
      }
      const first = (min - start) / delta
      const second = (max - start) / delta
      return [Math.min(first, second), Math.max(first, second)]
    }

    const xInterval = axisInterval(enemy.x, pathX, bounds.left, bounds.right)
    const yInterval = axisInterval(enemy.y, pathY, bounds.top, bounds.bottom)
    if (!xInterval || !yInterval) return false

    return (
      Math.max(0, xInterval[0], yInterval[0]) <=
      Math.min(1, xInterval[1], yInterval[1])
    )
  }

  private getFenceDistance(
    enemy: Enemy,
    fence: Fence,
    size: BattlefieldSize,
  ): number {
    const scale = Math.min(size.width / 900, size.height / 560)
    if (fence.kind === 'defense-line') {
      return Math.max(Math.abs(fence.x - enemy.x) - 4 * scale, 0)
    }

    const halfWidth = 34 * scale
    const top = fence.y - 82 * scale
    const dx = Math.max(
      fence.x - halfWidth - enemy.x,
      0,
      enemy.x - (fence.x + halfWidth),
    )
    const dy = Math.max(top - enemy.y, 0, enemy.y - fence.y)
    return Math.hypot(dx, dy)
  }

  private isFenceFaceToFace(
    enemy: Enemy,
    fence: Fence,
    size: BattlefieldSize,
  ): boolean {
    if (fence.isBoundary) return false

    const scale = Math.min(size.width / 900, size.height / 560)
    const faceToFaceRange =
      enemy.stats.range * scale +
      this.getEnemyCollisionRadius(enemy, size) +
      10 * scale
    if (
      this.getFenceDistance(enemy, fence, size) >
      faceToFaceRange
    ) {
      return false
    }

    const halfWidth =
      fence.kind === 'defense-line' ? 4 * scale : 34 * scale
    const horizontalOffset = fence.x - enemy.x
    return (
      Math.abs(horizontalOffset) <= halfWidth ||
      Math.sign(horizontalOffset) === enemy.facingX
    )
  }

  private updateEnemySoldierTarget(
    enemy: Enemy,
    target: Soldier,
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y)
    const scale = Math.min(size.width / 900, size.height / 560)
    enemy.faceToward(target.x)

    if (enemy.type === 'archer') {
      if (distance > enemy.stats.range * scale * 0.72) {
        this.moveEnemyToward(enemy, target.x, target.y, deltaSeconds, size)
      } else if (
        distance < enemy.stats.range * scale * 0.42 &&
        distance > 0
      ) {
        const retreatDistance = enemy.stats.speed * deltaSeconds * scale
        enemy.x += ((enemy.x - target.x) / distance) * retreatDistance
        enemy.y += ((enemy.y - target.y) / distance) * retreatDistance
      } else if (enemy.attackTimer >= enemy.stats.attackInterval) {
        this.attack(enemy, target)
      }
      return
    }

    if (distance > enemy.stats.range * scale) {
      this.moveEnemyToward(enemy, target.x, target.y, deltaSeconds, size)
    } else if (enemy.attackTimer >= enemy.stats.attackInterval) {
      if (!this.performEnemyAttack(enemy)) return
      this.attack(enemy, target)
    }
  }

  private updateEnemyFenceTarget(
    enemy: Enemy,
    fence: Fence,
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    const attackPosition = this.getFenceAttackPosition(enemy, fence, size)
    const distance = this.getFenceDistance(enemy, fence, size)
    const scale = Math.min(size.width / 900, size.height / 560)

    enemy.faceToward(fence.x)
    if (
      distance >
      enemy.stats.range * scale + ENEMY_FENCE_CONTACT_TOLERANCE
    ) {
      this.moveEnemyToward(
        enemy,
        attackPosition.x,
        attackPosition.y,
        deltaSeconds,
        size,
      )
      return
    }
    if (enemy.attackTimer < enemy.stats.attackInterval) return
    if (!this.performEnemyAttack(enemy)) return

    fence.health -= enemy.stats.damage * 1.5
    if (fence.health <= 0) {
      fence.health = 0
      this.enemyTargets.delete(enemy)
    }
  }

  private getFenceAttackPosition(
    enemy: Enemy,
    fence: Fence,
    size: BattlefieldSize,
  ): Point {
    const scale = Math.min(size.width / 900, size.height / 560)
    if (fence.kind === 'defense-line') {
      const side = enemy.x < fence.x ? -1 : 1
      return {
        x: fence.x + side * (4 * scale + enemy.stats.range * scale),
        y: enemy.y,
      }
    }

    const left = fence.x - 34 * scale
    const right = fence.x + 34 * scale
    const top = fence.y - 82 * scale
    const bottom = fence.y
    const closestX = Math.max(left, Math.min(right, enemy.x))
    const closestY = Math.max(top, Math.min(bottom, enemy.y))
    let directionX = enemy.x - closestX
    let directionY = enemy.y - closestY
    let distance = Math.hypot(directionX, directionY)
    if (distance === 0) {
      directionX = enemy.x < fence.x ? -1 : 1
      directionY = 0
      distance = 1
    }

    return {
      x: closestX + (directionX / distance) * enemy.stats.range * scale,
      y: closestY + (directionY / distance) * enemy.stats.range * scale,
    }
  }

  private updateEnemyTowerTarget(
    enemy: Enemy,
    size: BattlefieldSize,
    deltaSeconds: number,
  ): void {
    const position = this.archerTower.getPosition(size)
    const distance = Math.hypot(position.x - enemy.x, position.y - enemy.y)
    const scale = Math.min(size.width / 900, size.height / 560)
    enemy.faceToward(position.x)

    if (distance > enemy.stats.range * scale) {
      this.moveEnemyToward(enemy, position.x, position.y, deltaSeconds, size)
      return
    }
    if (enemy.attackTimer < enemy.stats.attackInterval) return

    if (enemy.type === 'archer') {
      enemy.attack()
      this.projectiles.push({
        x: enemy.x,
        y: enemy.y - enemy.radius,
        target: this.archerTower,
        damage: enemy.stats.damage,
        team: 'enemy',
        stuckTimer: 0,
      })
      return
    }
    if (!this.performEnemyAttack(enemy)) return

    this.archerTower.hit(enemy.stats.damage)
    if (!this.archerTower.alive) {
      this.archerTowerStatus = 'destroyed'
      this.archerTower.destructionTimer = 0
      this.emitWarUpdate()
    }
  }

  private updateEnemyBaseTarget(
    enemy: Enemy,
    size: BattlefieldSize,
    deltaSeconds: number,
  ): void {
    const target = this.getBaseAttackPosition(enemy, size)
    const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y)
    const scale = Math.min(size.width / 900, size.height / 560)
    enemy.faceToward(target.x)

    if (distance > enemy.stats.range * scale) {
      this.moveEnemyToward(enemy, target.x, target.y, deltaSeconds, size)
      return
    }
    if (enemy.attackTimer < enemy.stats.attackInterval) return

    if (!this.performEnemyAttack(enemy)) return
    this.baseHealth = Math.max(0, this.baseHealth - enemy.stats.damage)
    this.baseDamageCooldown = 0
    this.base.hit()
    this.emitWarUpdate()
    if (this.baseHealth === 0) this.finishWar('defeat')
  }

  private separateEnemies(size: BattlefieldSize): void {
    const activeEnemies = this.enemies.filter((enemy) => enemy.alive)
    for (let leftIndex = 0; leftIndex < activeEnemies.length; leftIndex += 1) {
      const left = activeEnemies[leftIndex]
      if (!left) continue
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < activeEnemies.length;
        rightIndex += 1
      ) {
        const right = activeEnemies[rightIndex]
        if (!right) continue
        const leftRadius = this.getEnemyCollisionRadius(left, size)
        const rightRadius = this.getEnemyCollisionRadius(right, size)
        const minDistance = (leftRadius + rightRadius) * 0.85
        const dx = right.x - left.x
        const dy = right.y - left.y
        const distance = Math.hypot(dx, dy)
        if (distance >= minDistance) continue

        const angle =
          distance > 0
            ? Math.atan2(dy, dx)
            : ((leftIndex + rightIndex) % 8) * (Math.PI / 4)
        const overlap = (minDistance - distance) / 2
        const offsetX = Math.cos(angle) * overlap
        const offsetY = Math.sin(angle) * overlap
        left.x -= offsetX
        left.y -= offsetY
        right.x += offsetX
        right.y += offsetY
        this.clampEnemyToBattlefield(left, size)
        this.clampEnemyToBattlefield(right, size)
      }
    }
  }

  private performEnemyAttack(enemy: Enemy): boolean {
    if (enemy.type !== 'boss') {
      enemy.attack()
      return true
    }
    if (!enemy.bossAttackPending && !enemy.bossAttackReady) {
      enemy.beginBossAttack()
      return false
    }
    return enemy.resolveBossAttack()
  }

  private attack(attacker: Enemy | Soldier, target: Enemy | Soldier): void {
    attacker.attack()
    const size = this.getSize()
    const scale = Math.min(size.width / 900, size.height / 560)

    if (
      (attacker instanceof Enemy && attacker.type === 'archer') ||
      (attacker instanceof Soldier && attacker.type === 'archer')
    ) {
      const enhanced =
        attacker instanceof Soldier &&
        attacker.isEngineerBoosted &&
        attacker.type === 'archer'
      this.projectiles.push({
        x: attacker.x,
        y: attacker.y - attacker.radius * scale * 1.1,
        target,
        damage:
          attacker instanceof Soldier && enhanced
            ? attacker.stats.damage * 1.35
            : attacker.stats.damage,
        team: attacker instanceof Soldier ? 'friendly' : 'enemy',
        stuckTimer: 0,
        kind: enhanced ? 'fire-arrow' : 'arrow',
      })
      return
    }

    let damage = attacker.stats.damage
    if (attacker instanceof Soldier && attacker.isEngineerBoosted) {
      if (
        attacker.type === 'swordsman' ||
        attacker.type === 'commander'
      ) {
        damage *= 1.25
      } else if (attacker.type === 'spearman') {
        damage *= 1.3
      } else if (attacker.type === 'shield-guard') {
        damage *= 1.2
      } else if (attacker.type === 'berserker') {
        damage *= 1.35
      } else if (attacker.type === 'engineer') {
        damage *= 1.15
      }
    }
    if (attacker instanceof Soldier && attacker.type === 'berserker') {
      damage *= 1.35
    }
    if (attacker instanceof Soldier) {
      const commanderNearby = this.soldiers.some(
        (soldier) =>
          soldier.alive &&
          soldier.type === 'commander' &&
          Math.hypot(soldier.x - attacker.x, soldier.y - attacker.y) <
            150 * scale,
      )
      if (commanderNearby) damage *= 1.25
    }
    if (attacker instanceof Enemy && target instanceof Soldier) {
      damage *= target.stats.defense
      const shieldNearby = this.soldiers.some(
        (soldier) =>
          soldier.alive &&
          soldier.type === 'shield-guard' &&
          Math.hypot(soldier.x - target.x, soldier.y - target.y) <
            110 * scale,
      )
      if (shieldNearby) {
        const shield = this.soldiers.find(
          (soldier) =>
            soldier.alive &&
            soldier.type === 'shield-guard' &&
            Math.hypot(soldier.x - target.x, soldier.y - target.y) <
              110 * scale,
        )
        damage *= shield?.isEngineerBoosted ? 0.45 : 0.62
      }
    }

    target.hit(damage)
    if (target instanceof Enemy && target.type === 'boss') {
      this.bossHealth = target.health
    }
    if (!target.alive) {
      if (target instanceof Enemy) {
        this.awardEnemyReward(target)
        this.enemiesDefeated += 1
        if (target.type === 'boss') {
          this.bossHealth = 0
        }
        this.emitWarUpdate()
      } else {
        this.emitWarUpdate()
      }
    }
  }

  private updateProjectiles(deltaSeconds: number): void {
    const size = this.getSize()
    const scale = Math.min(size.width / 900, size.height / 560)
    for (const projectile of this.projectiles) {
      if (!projectile.target.alive) {
        projectile.stuckTimer += deltaSeconds
        continue
      }

      if (projectile.stuckTimer > 0) {
        projectile.stuckTimer += deltaSeconds
        continue
      }

      const targetPosition = this.getProjectileTargetPosition(projectile.target)
      const deltaX = targetPosition.x - projectile.x
      const deltaY = targetPosition.y - projectile.y
      const distance = Math.hypot(deltaX, deltaY)
      const speed = 460 * scale

      const targetRadius =
        projectile.target instanceof ArcherTower
          ? 34 * scale
          : projectile.target.radius * scale
      if (distance <= speed * deltaSeconds + targetRadius) {
        projectile.target.hit(projectile.damage)
        if (
          projectile.target instanceof ArcherTower &&
          !projectile.target.alive
        ) {
          this.archerTowerStatus = 'destroyed'
          this.archerTower.destructionTimer = 0
          this.emitWarUpdate()
        }
        if (
          projectile.target instanceof Enemy &&
          projectile.target.type === 'boss'
        ) {
          this.bossHealth = projectile.target.health
        }
        projectile.x = targetPosition.x
        projectile.y = targetPosition.y
        projectile.stuckTimer = deltaSeconds
        if (!projectile.target.alive) {
          if (projectile.target instanceof Enemy) {
            this.awardEnemyReward(projectile.target)
            this.enemiesDefeated += 1
            if (projectile.target.type === 'boss') {
              this.bossHealth = 0
            }
          }
          this.emitWarUpdate()
        }
      } else {
        projectile.x += (deltaX / distance) * speed * deltaSeconds
        projectile.y += (deltaY / distance) * speed * deltaSeconds
      }
    }

    this.projectiles.splice(
      0,
      this.projectiles.length,
      ...this.projectiles.filter(
        (projectile) =>
          projectile.stuckTimer < 0.32 &&
          !(
            projectile.target instanceof ArcherTower &&
            !projectile.target.alive
          ) &&
          projectile.x >= 0 &&
          projectile.x <= this.canvas.clientWidth,
      ),
    )
  }

  private removeDefeated(): void {
    this.enemies.splice(
      0,
      this.enemies.length,
      ...this.enemies.filter(
        (enemy) => enemy.alive || enemy.defeatTimer < 0.45,
      ),
    )
    this.soldiers.splice(
      0,
      this.soldiers.length,
      ...this.soldiers.filter(
        (soldier) => soldier.alive || soldier.defeatTimer < 0.45,
      ),
    )
    const activeEnemies = new Set(this.enemies)
    for (const enemy of this.enemyTargets.keys()) {
      if (!activeEnemies.has(enemy)) this.enemyTargets.delete(enemy)
    }
  }

  private getProjectileTargetPosition(
    target: Enemy | Soldier | ArcherTower,
  ): { x: number; y: number } {
    if (target instanceof ArcherTower) {
      return target.getPosition(this.getSize())
    }
    return { x: target.x, y: target.y }
  }

  private updateArcherTower(deltaSeconds: number): void {
    this.archerTower.update(deltaSeconds)
    if (
      this.archerTowerStatus !== 'active' ||
      !this.archerTower.alive
    ) {
      return
    }

    const size = this.getSize()
    const scale = Math.min(size.width / 900, size.height / 560)
    const towerPosition = this.archerTower.getPosition(size)
    const target = this.enemies
      .filter(
        (enemy) =>
          enemy.alive &&
          Math.hypot(enemy.x - towerPosition.x, enemy.y - towerPosition.y) <=
            this.archerTower.range * scale,
      )
      .sort(
        (left, right) =>
          Math.hypot(left.x - towerPosition.x, left.y - towerPosition.y) -
          Math.hypot(right.x - towerPosition.x, right.y - towerPosition.y),
      )[0]

    if (
      target &&
      this.archerTower.shotTimer >= this.archerTower.attackInterval
    ) {
      this.archerTower.shoot()
      const shotOrigin = this.archerTower.getShotOrigin(size)
      this.projectiles.push({
        x: shotOrigin.x,
        y: shotOrigin.y,
        target,
        damage: this.archerTower.damage,
        team: 'friendly',
        stuckTimer: 0,
      })
    }
  }

  private updateBaseRegeneration(deltaSeconds: number): void {
    this.baseDamageCooldown = Math.min(
      BASE_REGENERATION_DELAY,
      this.baseDamageCooldown + deltaSeconds,
    )
    if (
      this.baseDamageCooldown >= BASE_REGENERATION_DELAY &&
      this.baseHealth < BASE_HEALTH
    ) {
      const nextHealth =
        this.baseHealth + BASE_REGENERATION_PER_SECOND * deltaSeconds
      if (nextHealth > this.baseHealth) {
        this.baseHealth = Math.min(BASE_HEALTH, nextHealth)
        this.base.regenerate()
        this.emitWarUpdate()
      }
    }
  }

  private updateBaseDefense(
    deltaSeconds: number,
    size: BattlefieldSize,
  ): void {
    this.baseDefenseTimer += deltaSeconds
    const scale = Math.min(size.width / 900, size.height / 560)
    const origin = this.base.getDefenseOrigin(size)
    const target = this.enemies
      .filter(
        (enemy) =>
          enemy.alive &&
          Math.hypot(enemy.x - origin.x, enemy.y - origin.y) <
            BASE_DEFENSE_RANGE * scale,
      )
      .sort(
        (left, right) =>
          Math.hypot(left.x - origin.x, left.y - origin.y) -
          Math.hypot(right.x - origin.x, right.y - origin.y),
      )[0]
    if (!target || this.baseDefenseTimer < BASE_DEFENSE_INTERVAL) return

    this.base.shoot()
    this.projectiles.push({
      x: origin.x,
      y: origin.y,
      target,
      damage: BASE_DEFENSE_DAMAGE,
      team: 'friendly',
      stuckTimer: 0,
      kind: 'base-arrow',
    })
    this.baseDefenseTimer = 0
  }


private assignFormation(
  soldier: Soldier,
  size: BattlefieldSize,
): void {
  const scale = Math.min(size.width / 900, size.height / 560)
  const sameTypeSoldiers = this.soldiers.filter(
    (s) => s.type === soldier.type
  )

  const index = sameTypeSoldiers.indexOf(soldier)

  const centerY = size.height * 0.50

  let x = 0
  let y = centerY

  switch (soldier.type) {

    // FRONTLINE: Vertical defensive line
    case 'swordsman':
    case 'shield-guard':
    case 'spearman':
    case 'berserker': {
      const frontlineX =
        soldier.type === 'berserker'
          ? size.width * 0.74
          : size.width * 0.77
      const spacingY = 42 * scale

      x = frontlineX
      y = centerY +
        (index - (sameTypeSoldiers.length - 1) / 2) * spacingY

      break
    }

    // COMMANDER: Leads from the front with the main line
    case 'commander': {
      const spacingY = 48 * scale
      x = size.width * 0.72
      y =
        centerY +
        (index - (sameTypeSoldiers.length - 1) / 2) * spacingY
      break
    }

    // ENGINEER: Stays behind the active frontline unit
    case 'engineer': {
      const columns = 2
      const row = Math.floor(index / columns)
      const column = index % columns
      x = size.width * 0.56 + column * 44 * scale
      y = centerY + 115 * scale + row * 42 * scale
      break
    }

    // ARCHERS: Behind frontline
    case 'archer': {
      const columns = 2
      const row = Math.floor(index / columns)
      const column = index % columns

      x = size.width * 0.55 + column * 40 * scale
      y = centerY - 85 * scale + row * 40 * scale

      break
    }

    // MEDICS: Protected support area
    case 'medic': {
      const columns = 2
      const row = Math.floor(index / columns)
      const column = index % columns

      x = size.width * 0.55 + column * 40 * scale
      y = centerY + 85 * scale + row * 40 * scale

      break
    }

    // INK FARMERS: Protected rear area
    case 'ink-farmer': {
      const columns = 3
      const row = Math.floor(index / columns)
      const column = index % columns

      x = size.width * 0.24 + column * 40 * scale
      y = centerY - 35 * scale + row * 40 * scale

      break
    }
  }

  soldier.setFormation(
    Math.max(25 * scale, Math.min(size.width - 25 * scale, x)),
    Math.max(25 * scale, Math.min(size.height - 25 * scale, y)),
  )
}


  private updateSketches(deltaSeconds: number): void {
    for (const [stroke, remaining] of this.recognizedSketches) {
      const nextRemaining = remaining - deltaSeconds
      if (nextRemaining <= 0) {
        this.recognizedSketches.delete(stroke)
        const index = this.strokes.indexOf(stroke)
        if (index >= 0) this.strokes.splice(index, 1)
      } else {
        this.recognizedSketches.set(stroke, nextRemaining)
      }
    }
  }

  private produceInk(): void {
    const size = this.getSize()
    const farmers = this.soldiers.filter(
      (soldier) => soldier.alive && soldier.type === 'ink-farmer',
    )
    if (farmers.length === 0 || this.ink >= MAX_INK) return

    const amount = Math.min(
      INK_PRODUCTION_AMOUNT * farmers.length,
      MAX_INK - this.ink,
    )
    this.ink += amount
    for (const farmer of farmers) {
      farmer.produceInk()
      this.onInkReward({
        id: performance.now() + farmer.x,
        amount: INK_PRODUCTION_AMOUNT,
        x: this.canvas.getBoundingClientRect().left + farmer.x,
        y:
          this.canvas.getBoundingClientRect().top +
          farmer.y -
          40 * Math.min(size.width / 900, size.height / 560),
      })
    }
    this.emitWarUpdate()
  }

  private updateFences(deltaSeconds: number): void {
    for (const fence of this.fences) {
      fence.animationTime += deltaSeconds
      fence.repairTimer = Math.max(0, fence.repairTimer - deltaSeconds)
      if (fence.health <= 0) fence.fadeTimer += deltaSeconds
      if (fence.health <= 0) fence.destructionTimer += deltaSeconds
    }
    this.fences.splice(
      0,
      this.fences.length,
      ...this.fences.filter(
        (fence) => fence.isBoundary || fence.fadeTimer < 0.45,
      ),
    )
  }

  private updatePreview(deltaSeconds: number): void {
    if (!this.preview) return
    this.preview.remaining -= deltaSeconds
    if (this.preview.remaining <= 0) this.preview = null
  }

  private checkWaveProgress(): void {
    const wave =
      this.status === 'boss-battle' ? BOSS_WAVE : WAVE_CONFIG[this.waveIndex]
    if (
      this.spawnedInWave !== wave.enemyCount ||
      this.enemies.some((enemy) => enemy.alive)
    ) {
      return
    }

    if (this.status === 'boss-battle') {
      this.finishWar('victory')
    } else if (this.status === 'wave-active') {
      const wave = WAVE_CONFIG[this.waveIndex]
      this.coins += wave.completionReward
      this.coinsEarned += wave.completionReward
      this.onCoinReward({
        id: performance.now(),
        amount: wave.completionReward,
        x: this.canvas.getBoundingClientRect().left + this.canvas.clientWidth * 0.5,
        y: this.canvas.getBoundingClientRect().top + this.canvas.clientHeight * 0.35,
      })
      this.status = 'wave-completed'
      this.waveCompletedTimer = 3
      this.waveIndex += 1
      this.emitWarUpdate()
    }
  }

  private finishWar(status: 'victory' | 'defeat'): void {
    this.status = status
    this.enemies.length = 0
    this.soldiers.length = 0
    this.gatePassers.clear()
    this.gateLaneOffsets.clear()
    this.projectiles.length = 0
    this.fences.splice(
      0,
      this.fences.length,
      ...this.fences.filter((fence) => fence.isBoundary),
    )
    this.enemyTargets.clear()
    this.emitWarUpdate()
  }

  private emitWarUpdate(): void {
    this.onWarUpdate({
      status: this.status,
      wave: Math.min(this.waveIndex + 1, WAVE_CONFIG.length + 1),
      baseHealth: this.baseHealth,
      coins: this.coins,
      soldiers: this.soldiers.filter((soldier) => soldier.alive).length,
      ink: this.ink,
      maxInk: MAX_INK,
      remainingEnemies:
        this.status === 'menu' || this.status === 'wave-completed'
          ? 0
          : Math.max(
              0,
              (this.status === 'boss-battle'
                ? BOSS_WAVE.enemyCount
                : WAVE_CONFIG[this.waveIndex]?.enemyCount ?? 0) -
                this.spawnedInWave +
                this.enemies.filter((enemy) => enemy.alive).length,
            ),
      enemiesDefeated: this.enemiesDefeated,
      preparationSeconds: Math.max(0, Math.ceil(this.preparationTimer)),
      cooldownSeconds: this.cooldownSeconds,
      bossHealth: this.bossHealth,
      bossMaxHealth: this.bossMaxHealth,
      coinsEarned: this.coinsEarned,
      unlockedSoldiers: [...this.unlockedSoldiers],
      archerTowerStatus: this.archerTowerStatus,
    })
  }

  private awardEnemyReward(enemy: Enemy): void {
    const size = this.getSize()
    const reward = ENEMY_REWARD[enemy.type]
    this.coins += reward
    this.coinsEarned += reward
    this.onCoinReward({
      id: performance.now(),
      amount: reward,
      x: this.canvas.getBoundingClientRect().left + enemy.x,
      y:
        this.canvas.getBoundingClientRect().top +
        enemy.y -
        enemy.radius * 2 * Math.min(size.width / 900, size.height / 560),
    })
  }

  private drawWar(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    if (this.preview) {
      context.save()
      context.globalAlpha = Math.min(1, this.preview.remaining / 0.28)
      this.preview.soldier.draw(context, size)
      context.restore()
    }
    for (const soldier of this.soldiers) soldier.draw(context, size)
    for (const enemy of this.enemies) enemy.draw(context, size)
    this.drawFences(context, size)

    context.save()
    context.lineWidth = Math.max(1, 2 * scale)
    context.strokeStyle = '#25221f'
    for (const projectile of this.projectiles) {
      context.fillStyle =
        projectile.kind === 'fire-arrow'
          ? '#d26a36'
          : projectile.kind === 'base-arrow'
            ? '#7252a5'
            : projectile.team === 'friendly'
              ? '#28688a'
              : '#b44832'
      context.strokeStyle =
        projectile.kind === 'fire-arrow'
          ? '#8f3426'
          : '#25221f'
      const targetPosition = this.getProjectileTargetPosition(projectile.target)
      const targetAngle = Math.atan2(
        targetPosition.y - projectile.y,
        targetPosition.x - projectile.x,
      )
      context.save()
      context.translate(projectile.x, projectile.y)
      context.rotate(targetAngle)
      context.beginPath()
      context.moveTo(-10 * scale, 0)
      context.lineTo(9 * scale, 0)
      context.moveTo(9 * scale, 0)
      context.lineTo(4 * scale, -4 * scale)
      context.moveTo(9 * scale, 0)
      context.lineTo(4 * scale, 4 * scale)
      context.stroke()
      context.restore()
    }
    context.restore()
  }

private drawFences(
  context: CanvasRenderingContext2D,
  size: BattlefieldSize,
): void {
  const scale = Math.min(size.width / 900, size.height / 560)

  context.save()

  for (const fence of this.fences) {
    if (fence.kind === 'defense-line') {
      this.drawDefenseLine(context, size, fence)
      continue
    }

    const width = 68 * scale
    const height = 82 * scale

    const destroyed = fence.health <= 0

    // Individual fence position
    const fenceX = fence.x
    const fenceY = fence.y

    const hp = Math.max(
      0,
      Math.min(1, fence.health / fence.maxHealth),
    )

    context.save()

    context.globalAlpha = destroyed
      ? Math.max(0, 1 - fence.fadeTimer / 0.45)
      : 0.55 + hp * 0.45

    context.strokeStyle = '#25221f'
    context.fillStyle = '#dfc69f'
    context.lineWidth = Math.max(1.5, 2.2 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    // =================================
    // 1. HEALTH BAR
    // =================================

    const barWidth = width * 0.85
    const barHeight = 5 * scale

    const barX = fenceX - barWidth / 2
    const barY = fenceY - height - 23 * scale

    context.fillStyle = '#d7c9b5'
    context.fillRect(barX, barY, barWidth, barHeight)

    context.fillStyle = hp > 0.35 ? '#28688a' : '#b44832'

    context.fillRect(
      barX,
      barY,
      barWidth * hp,
      barHeight,
    )

    context.strokeStyle = '#25221f'
    context.lineWidth = Math.max(1, scale)

    context.strokeRect(
      barX,
      barY,
      barWidth,
      barHeight,
    )

    // =================================
    // 2. WOODEN SUPPORT BEAMS
    // =================================

    const left = fenceX - width / 2
    const right = fenceX + width / 2

    const beamHeight = 9 * scale

    context.fillStyle = '#c7aa80'
    context.strokeStyle = '#25221f'
    context.lineWidth = 2 * scale

    const beamPositions = [
      fenceY - height * 0.38,
      fenceY - height * 0.76,
    ]

    for (const beamY of beamPositions) {
      context.beginPath()

      context.rect(
        left - 3 * scale,
        beamY,
        width + 6 * scale,
        beamHeight,
      )

      context.fill()
      context.stroke()

      // Wood grain
      context.lineWidth = 1 * scale
      context.beginPath()

      context.moveTo(left + 5 * scale, beamY + 4 * scale)
      context.lineTo(left + 22 * scale, beamY + 3 * scale)

      context.moveTo(right - 22 * scale, beamY + 5 * scale)
      context.lineTo(right - 5 * scale, beamY + 4 * scale)

      context.stroke()
    }

    context.strokeStyle = '#725238'
    context.lineWidth = 4 * scale
    context.beginPath()
    context.moveTo(left + 5 * scale, fenceY - 5 * scale)
    context.lineTo(right - 5 * scale, fenceY - height + 5 * scale)
    context.moveTo(right - 5 * scale, fenceY - 5 * scale)
    context.lineTo(left + 5 * scale, fenceY - height + 5 * scale)
    context.stroke()

    // =================================
    // 3. VERTICAL WOODEN STAKES
    // =================================

    const stakeCount = 5
    const stakeWidth = 9 * scale
    const spacing = width / stakeCount

    for (let index = 0; index < stakeCount; index += 1) {
      const centerX = left + spacing * (index + 0.5)

      const variation = [0, 3, -2, 2, -1][index] * scale

      const stakeTop = fenceY - height + variation
      const stakeBottom = fenceY

      const stakeLeft = centerX - stakeWidth / 2
      const stakeRight = centerX + stakeWidth / 2

      context.beginPath()

      context.moveTo(stakeLeft, stakeBottom)
      context.lineTo(stakeLeft, stakeTop + 9 * scale)

      // Pointed wooden top
      context.lineTo(centerX, stakeTop)
      context.lineTo(stakeRight, stakeTop + 9 * scale)

      context.lineTo(stakeRight, stakeBottom)

      context.closePath()

      context.fillStyle = index % 2 === 0
        ? '#e5d1ad'
        : '#d8bd96'

      context.fill()
      context.stroke()

      // Wood grain
      context.strokeStyle = '#8d7556'
      context.lineWidth = 0.9 * scale

      context.beginPath()

      context.moveTo(centerX - 1 * scale, stakeTop + 18 * scale)
      context.lineTo(centerX + 1 * scale, stakeTop + 35 * scale)

      context.moveTo(centerX - 1 * scale, stakeTop + 48 * scale)
      context.lineTo(centerX + 1 * scale, stakeTop + 60 * scale)

      context.stroke()

      // Nails
      context.fillStyle = '#25221f'

      for (const beamY of beamPositions) {
        context.beginPath()

        context.arc(
          centerX,
          beamY + beamHeight / 2,
          1.2 * scale,
          0,
          Math.PI * 2,
        )

        context.fill()
      }
    }

    // =================================
    // 4. DAMAGE CRACKS
    // =================================

    if (hp <= 0.65 && !destroyed) {
      context.strokeStyle = '#8b5140'
      context.lineWidth = 1.5 * scale

      context.beginPath()

      context.moveTo(fenceX - 12 * scale, fenceY - 53 * scale)
      context.lineTo(fenceX - 5 * scale, fenceY - 43 * scale)
      context.lineTo(fenceX - 11 * scale, fenceY - 34 * scale)

      context.moveTo(fenceX + 14 * scale, fenceY - 68 * scale)
      context.lineTo(fenceX + 8 * scale, fenceY - 57 * scale)
      context.lineTo(fenceX + 15 * scale, fenceY - 49 * scale)

      context.stroke()
    }

    // =================================
    // 5. REPAIR INDICATOR
    // =================================

    if (fence.repairTimer > 0 && !destroyed) {
      context.strokeStyle = '#28688a'
      context.lineWidth = 3 * scale

      context.strokeRect(
        left - 5 * scale,
        fenceY - height - 5 * scale,
        width + 10 * scale,
        height + 8 * scale,
      )
    }

    context.restore()

    // =================================
    // 6. DESTRUCTION PARTICLES
    // =================================

    if (destroyed && fence.destructionTimer < 0.55) {
      context.save()

      context.fillStyle = '#b44832'

      context.globalAlpha =
        1 - fence.destructionTimer / 0.55

      for (let index = 0; index < 7; index += 1) {
        const angle = (index / 7) * Math.PI * 2
        const distance = fence.destructionTimer * 70

        context.beginPath()

        context.arc(
          fenceX + Math.cos(angle) * distance,
          fenceY - 20 + Math.sin(angle) * distance * 0.45,
          (2 + index % 3) * scale,
          0,
          Math.PI * 2,
        )

        context.fill()
      }

      context.restore()
    }
  }

  context.restore()
}

private drawDefenseLine(
  context: CanvasRenderingContext2D,
  size: BattlefieldSize,
  fence: Fence,
): void {
  const scale = Math.min(size.width / 900, size.height / 560)
  const hp = Math.max(0, Math.min(1, fence.health / fence.maxHealth))
  const destroyed = fence.health <= 0

  context.save()
  context.globalAlpha = destroyed
    ? Math.max(0, 1 - fence.fadeTimer / 0.45)
    : 0.4 + hp * 0.6
  context.lineCap = 'round'
  context.lineJoin = 'round'

  if (fence.isBoundary) {
    this.drawCampBoundaryFence(
      context,
      fence.x,
      size.height,
      scale,
      this.gateOpenProgress,
    )
  } else {
    this.drawWoodenBarricade(context, fence.x, size.height, scale)
  }

  if (!destroyed && hp <= 0.65) {
    context.strokeStyle = '#49372a'
    context.lineWidth = Math.max(1, 1.5 * scale)
    context.beginPath()
    context.moveTo(fence.x - 4 * scale, size.height * 0.48)
    context.lineTo(fence.x + 3 * scale, size.height * 0.5)
    context.lineTo(fence.x - 2 * scale, size.height * 0.53)
    context.stroke()
  }
  context.restore()
}

private drawCampBoundaryFence(
  context: CanvasRenderingContext2D,
  x: number,
  height: number,
  scale: number,
  gateOpenProgress: number,
): void {
  const left = x - 11 * scale
  const width = 22 * scale
  const boardHeight = 28 * scale
  const gateHeight = GATE_HEIGHT * scale
  const gateTop = (height - gateHeight) / 2
  const gateCenter = height / 2
  const gateBottom = gateTop + gateHeight

  const drawPlank = (y: number, plankHeight: number, index: number) => {
    if (plankHeight <= 0) return
    context.fillStyle = index % 2 === 0 ? '#c29a68' : '#b58a5b'
    context.fillRect(left, y, width, plankHeight)
    context.strokeStyle = '#49372a'
    context.lineWidth = Math.max(1, scale)
    context.strokeRect(left, y, width, plankHeight)
    context.strokeStyle = '#d6b17e'
    context.beginPath()
    context.moveTo(x - 4 * scale, y + 4 * scale)
    context.lineTo(x - 3 * scale, y + plankHeight - 4 * scale)
    context.moveTo(x + 3 * scale, y + 3 * scale)
    context.lineTo(x + 4 * scale, y + plankHeight - 3 * scale)
    context.stroke()
  }

  let index = 0
  for (let y = 0; y < height; y += boardHeight, index += 1) {
    const plankHeight = Math.min(boardHeight, height - y)
    const plankBottom = y + plankHeight
    const spans = [
      [y, Math.min(plankBottom, gateTop)],
      [Math.max(y, gateBottom), plankBottom],
    ]
    for (const [start, end] of spans) {
      drawPlank(start ?? 0, (end ?? 0) - (start ?? 0), index)
    }
    if (
      plankBottom < height &&
      (plankBottom <= gateTop || plankBottom >= gateBottom)
    ) {
      context.fillStyle = '#725238'
      context.fillRect(
        x - 16 * scale,
        plankBottom - 3 * scale,
        32 * scale,
        5 * scale,
      )
      context.fillStyle = '#d0aa77'
      context.fillRect(
        x - 14 * scale,
        plankBottom - 2 * scale,
        28 * scale,
        2 * scale,
      )
    }
  }

  const postWidth = 5 * scale
  context.fillStyle = '#725238'
  context.fillRect(left - 2 * scale, gateTop, postWidth, gateHeight)
  context.fillRect(left + width - postWidth + 2 * scale, gateTop, postWidth, gateHeight)
  context.fillRect(left - 3 * scale, gateTop - 2 * scale, width + 6 * scale, 5 * scale)
  context.fillRect(left - 3 * scale, gateBottom - 3 * scale, width + 6 * scale, 5 * scale)

  const leafHeight = gateHeight / 2
  const drawGateLeaf = (y: number) => {
    context.fillStyle = '#9b7148'
    context.fillRect(left, y, width, leafHeight)
    context.strokeStyle = '#49372a'
    context.lineWidth = Math.max(1, scale)
    context.strokeRect(left, y, width, leafHeight)
    context.fillStyle = '#c29a68'
    for (let rail = 1; rail <= 2; rail += 1) {
      context.fillRect(
        left + 2 * scale,
        y + leafHeight * rail / 3,
        width - 4 * scale,
        3 * scale,
      )
    }
  }
  drawGateLeaf(gateTop - gateOpenProgress * leafHeight)
  drawGateLeaf(gateCenter + gateOpenProgress * leafHeight)
}

private drawWoodenBarricade(
  context: CanvasRenderingContext2D,
  x: number,
  height: number,
  scale: number,
): void {
  const width = 58 * scale
  const segmentHeight = 74 * scale
  const gap = 6 * scale

  for (let y = 0; y < height; y += segmentHeight + gap) {
    const panelHeight = Math.min(segmentHeight, height - y)
    const left = x - width / 2
    const right = x + width / 2

    context.fillStyle = '#9b7148'
    context.fillRect(left, y, width, panelHeight)
    context.strokeStyle = '#49372a'
    context.lineWidth = Math.max(1.5, 2 * scale)
    context.strokeRect(left, y, width, panelHeight)

    const stakeCount = 5
    const stakeWidth = 8 * scale
    for (let index = 0; index < stakeCount; index += 1) {
      const stakeX = left + (width * (index + 0.5)) / stakeCount
      const stakeTop = y + 3 * scale
      const stakeBottom = y + panelHeight - 2 * scale
      const tipY = Math.min(stakeBottom, stakeTop + 9 * scale)

      context.fillStyle = index % 2 === 0 ? '#d2ad79' : '#c29a68'
      context.beginPath()
      context.moveTo(stakeX - stakeWidth / 2, stakeBottom)
      context.lineTo(stakeX - stakeWidth / 2, tipY)
      context.lineTo(stakeX, stakeTop)
      context.lineTo(stakeX + stakeWidth / 2, tipY)
      context.lineTo(stakeX + stakeWidth / 2, stakeBottom)
      context.closePath()
      context.fill()
      context.stroke()
    }

    context.fillStyle = '#725238'
    for (const railY of [y + 22 * scale, y + 50 * scale]) {
      if (railY + 6 * scale > y + panelHeight) continue
      context.fillRect(left - 3 * scale, railY, width + 6 * scale, 6 * scale)
      context.strokeRect(left - 3 * scale, railY, width + 6 * scale, 6 * scale)
    }

    context.strokeStyle = '#e0bd8b'
    context.lineWidth = Math.max(1, scale)
    context.beginPath()
    context.moveTo(left + 5 * scale, y + 14 * scale)
    context.lineTo(left + 15 * scale, y + 18 * scale)
    context.moveTo(right - 17 * scale, y + 37 * scale)
    context.lineTo(right - 6 * scale, y + 41 * scale)
    context.stroke()
  }
}



  private drawTerrain(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    const groundY = size.height * 0.77

    context.save()
    context.fillStyle = '#a99d88'
    context.globalAlpha = 0.45
    for (let index = 0; index < 14; index += 1) {
      const x = ((index * 193 + 71) % Math.max(1, size.width)) + 0.5
      const y = groundY + 48 + ((index * 37) % 88)
      context.beginPath()
      context.arc(x, y, 1.2, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  }

  private drawStrokes(size: BattlefieldSize): void {
    const context = this.drawingLayer.getContext('2d')
    if (!context) return

    context.clearRect(0, 0, size.width, size.height)
    const strokes = this.activeStroke
      ? [...this.strokes, this.activeStroke]
      : this.strokes

    for (const stroke of strokes) {
      if (stroke.points.length === 0) continue

      context.save()
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.lineWidth = stroke.tool === 'eraser' ? 24 : 3
      context.globalAlpha = this.recognizedSketches.has(stroke)
        ? Math.max(0, this.recognizedSketches.get(stroke) ?? 0) / 0.55
        : 1
      context.strokeStyle = stroke.tool === 'eraser' ? '#f8f3e8' : '#25221f'
      context.globalCompositeOperation =
        stroke.tool === 'eraser' ? 'destination-out' : 'source-over'

      context.beginPath()
      context.moveTo(stroke.points[0].x, stroke.points[0].y)
      for (let index = 1; index < stroke.points.length; index += 1) {
        context.lineTo(stroke.points[index].x, stroke.points[index].y)
      }
      context.stroke()
      context.restore()
    }
  }
}
