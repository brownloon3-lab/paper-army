import { Base } from './Base'
import { ArcherTower } from './ArcherTower'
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
}

export type Fence = {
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
const ARCHER_TOWER_PRICE = 200

export class GameEngine {
  private readonly base = new Base()
  private readonly drawingLayer = document.createElement('canvas')
  private readonly strokes: Stroke[] = []
  private readonly enemies: Enemy[] = []
  private readonly soldiers: Soldier[] = []
  private readonly projectiles: Projectile[] = []
  private readonly fences: Fence[] = []
  private readonly recognizedSketches = new Map<Stroke, number>()
  private preview: {
    soldier: Soldier
    remaining: number
  } | null = null
  private readonly recognizer = new DrawingRecognizer()
  private readonly lastSpawnAt = new Map<SoldierType, number>()
  private readonly unlockedSoldiers = new Set<SoldierType>(['swordsman'])
  private selectedSoldier: SoldierType = 'swordsman'
  private lastFenceAt = -Infinity
  private activeStroke: Stroke | null = null
  private pixelRatio = 1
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
    'available'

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
    if (
      this.archerTowerStatus === 'purchased' ||
      this.coins < ARCHER_TOWER_PRICE
    ) {
      if (this.coins < ARCHER_TOWER_PRICE) {
        this.onDrawingFeedback({
          status: 'unaffordable',
          message: `The Archer Tower needs ${ARCHER_TOWER_PRICE} coins.`,
        })
      }
      return false
    }

    this.coins -= ARCHER_TOWER_PRICE
    this.archerTowerStatus = 'purchased'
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
    this.emitWarUpdate()
    this.previousFrameTime = performance.now()
    this.animationFrame = requestAnimationFrame(this.update)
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
      this.animationFrame = requestAnimationFrame(this.update)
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

  resize(): BattlefieldSize {
    const bounds = this.canvas.getBoundingClientRect()
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.max(1, Math.round(bounds.width))
    const height = Math.max(1, Math.round(bounds.height))

    this.canvas.width = Math.round(width * this.pixelRatio)
    this.canvas.height = Math.round(height * this.pixelRatio)
    this.drawingLayer.width = this.canvas.width
    this.drawingLayer.height = this.canvas.height

    const context = this.canvas.getContext('2d')
    context?.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0)
    this.drawingLayer
      .getContext('2d')
      ?.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0)
    this.render()

    return { width, height }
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
    const drawing =
      stroke.tool === 'pencil'
        ? this.recognizer.recognize(stroke, this.selectedSoldier)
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
    this.drawTerrain(context, size)
    this.base.draw(context, size, this.baseHealth, BASE_HEALTH)
    if (this.archerTowerStatus !== 'available') {
      this.archerTower.draw(context, size)
    }
    this.drawStrokes(size)
    context.drawImage(this.drawingLayer, 0, 0, size.width, size.height)
    this.drawWar(context, size)
  }

  private readonly update = (time: number): void => {
    this.animationFrame = null
    if (
      this.status !== 'preparation' &&
      this.status !== 'wave-active' &&
      this.status !== 'boss-battle' &&
      this.status !== 'wave-completed'
    ) {
      return
    }

    const deltaSeconds = Math.min((time - this.previousFrameTime) / 1000, 0.05)
    this.previousFrameTime = time
    const size = this.getSize()

    this.enemySpawnTimer += deltaSeconds
    this.inkTimer += deltaSeconds
    this.base.update(deltaSeconds)
    this.updateFences(deltaSeconds)
    this.updateArcherTower(deltaSeconds)
    if (this.inkTimer >= INK_PRODUCTION_INTERVAL) {
      this.produceInk()
      this.inkTimer = 0
    }
    if (this.status === 'preparation') {
      this.preparationTimer -= deltaSeconds
      if (this.preparationTimer <= 0) {
        this.startCurrentWave()
      }
    } else if (this.status === 'wave-completed') {
      this.waveCompletedTimer -= deltaSeconds
      if (this.waveCompletedTimer <= 0) {
        this.status = 'preparation'
        this.preparationTimer = WAVE_CONFIG[this.waveIndex]?.preparationSeconds ?? 5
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
      this.updateSoldiers(deltaSeconds)
      this.updateEnemies(deltaSeconds, size)
      this.updateProjectiles(deltaSeconds)
    }
    this.updateSketches(deltaSeconds)
    this.updatePreview(deltaSeconds)
    this.removeDefeated()
    this.checkWaveProgress()
    this.render()

    if (
      this.status === 'preparation' ||
      this.status === 'wave-active' ||
      this.status === 'boss-battle' ||
      this.status === 'wave-completed'
    ) {
      this.animationFrame = requestAnimationFrame(this.update)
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
    this.coins = INITIAL_COINS
    this.coinsEarned = 0
    this.ink = INITIAL_INK
    this.enemySpawnTimer = 0
    this.preparationTimer = 0
    this.waveCompletedTimer = 0
    this.bossHealth = 0
    this.bossMaxHealth = 0
    this.archerTowerStatus = 'available'
    this.archerTower.health = this.archerTower.maxHealth
    this.archerTower.alive = true
    this.archerTower.shotTimer = 0
    this.archerTower.animationTime = 0
    this.archerTower.destructionTimer = 0
    this.enemies.length = 0
    this.soldiers.length = 0
    this.projectiles.length = 0
    this.fences.length = 0
    this.strokes.length = 0
    this.recognizedSketches.clear()
    this.lastSpawnAt.clear()
    this.unlockedSoldiers.clear()
    this.unlockedSoldiers.add('swordsman')
    this.selectedSoldier = 'swordsman'
    this.lastFenceAt = -Infinity
    this.preview = null
    this.emitWarUpdate()
  }

  private spawnEnemy(size: BattlefieldSize): void {
    const groundY = size.height * 0.77
    const laneOffset = ((this.spawnedInWave * 43) % 70) - 35
    const wave = this.status === 'boss-battle' ? BOSS_WAVE : WAVE_CONFIG[this.waveIndex]
    const type = wave.enemyTypes[
      (this.spawnedInWave + this.waveIndex) % wave.enemyTypes.length
    ]

    const enemy = new Enemy(
        type,
        size.width + 28,
        groundY + laneOffset,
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
    const groundY = size.height * 0.77
    const laneOffset = ((this.spawnedSoldiers * 47) % 76) - 38

    const soldier = new Soldier(
      type,
      Math.max(88, size.width * 0.14),
      groundY + laneOffset,
    )
    this.soldiers.push(soldier)
    this.assignFormation(soldier, size)
    this.spawnedSoldiers += 1
    this.emitWarUpdate()
  }

  private applyDrawing(
    drawing:
      | { kind: 'soldier'; type: SoldierType; confidence: number }
      | { kind: 'fence' },
  ): DrawingFeedback {
    const size = this.getSize()
    if (drawing.kind === 'fence') {
      if (this.fences.length >= 8) {
        return { status: 'limit', message: 'The defensive line is full.' }
      }
      if (this.ink < 12) {
        return { status: 'unaffordable', message: 'A fence needs 12 ink.' }
      }
      if (performance.now() - this.lastFenceAt < 900) {
        return {
          status: 'cooldown',
          message: 'The fence is still gathering ink.',
        }
      }
      const latestStroke = this.strokes.at(-1)
      if (!latestStroke) {
        return { status: 'invalid', message: 'Fence drawing was not found.' }
      }
      const bounds = this.getStrokeBounds(latestStroke.points)
      this.fences.push({
        x: bounds.centerX,
        y: size.height * 0.77,
        health: FENCE_HEALTH,
        maxHealth: FENCE_HEALTH,
        animationTime: 0,
        repairTimer: 0,
        fadeTimer: 0,
        destructionTimer: 0,
      })
      this.lastFenceAt = performance.now()
      this.ink -= 12
      this.emitWarUpdate()
      return { status: 'recognized', drawing }
    }

    const livingSoldiers = this.soldiers.filter(
      (soldier) => soldier.alive,
    ).length
    if (livingSoldiers >= MAX_SOLDIERS) {
      return { status: 'limit', message: 'The army is at its soldier limit.' }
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
    const bounds = this.getStrokeBounds(this.strokes.at(-1)?.points ?? [])
    this.preview = {
      soldier: new Soldier(
        drawing.type,
        bounds.centerX || size.width * 0.5,
        bounds.maxY || size.height * 0.6,
      ),
      remaining: 0.28,
    }
    this.preview.soldier.spawnProgress = 1
    return { status: 'recognized', drawing }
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

  private updateSoldiers(deltaSeconds: number): void {
    for (const soldier of this.soldiers) {
      soldier.update(deltaSeconds)
      if (!soldier.alive) continue

      if (soldier.type === 'medic' && soldier.supportTimer >= 1) {
        const wounded = this.soldiers
          .filter(
            (ally) =>
              ally.alive &&
              ally !== soldier &&
              ally.health < ally.stats.health &&
              Math.hypot(ally.x - soldier.x, ally.y - soldier.y) < 125,
          )
          .sort(
            (left, right) =>
              left.health / left.stats.health -
              right.health / right.stats.health,
          )[0]
        wounded?.heal(7)
        soldier.supportTimer = 0
      }

      if (soldier.type === 'ink-farmer') {
        soldier.moveTowardFormation(deltaSeconds)
        continue
      }

      if (soldier.type === 'engineer' && soldier.supportTimer >= 1.2) {
        let supported = false
        const damagedFence = this.fences
          .filter((fence) => fence.health > 0 && fence.health < fence.maxHealth)
          .sort(
            (left, right) =>
              Math.abs(left.x - soldier.x) - Math.abs(right.x - soldier.x),
          )[0]
        if (damagedFence && Math.abs(damagedFence.x - soldier.x) < 150) {
          damagedFence.health = Math.min(
            damagedFence.maxHealth,
            damagedFence.health + 18,
          )
          damagedFence.repairTimer = 0.35
          supported = true
        }
        const nearbySoldiers = this.soldiers.filter(
          (ally) =>
            ally.alive &&
            ally !== soldier &&
            Math.hypot(ally.x - soldier.x, ally.y - soldier.y) < 150,
        )
        if (nearbySoldiers.length > 0) {
          soldier.boost()
          supported = true
        }
        if (supported) soldier.boost()
        soldier.supportTimer = 0
      }

      if (soldier.type === 'medic') {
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
          const followX = Math.max(
            soldier.x,
            soldier.formationX,
            frontline.x - 82,
          )
          const followY =
            frontline.y + (soldier.formationY - frontline.y) * 0.35
          const distance = Math.hypot(
            followX - soldier.x,
            followY - soldier.y,
          )
          if (distance > 8) {
            soldier.moveToward(followX, followY, deltaSeconds)
          }
        } else {
          soldier.moveTowardFormation(deltaSeconds)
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
        soldier.moveTowardFormation(deltaSeconds)
        continue
      }

      const distance = Math.hypot(target.x - soldier.x, target.y - soldier.y)
      const defenseActive = this.fences.some((fence) => fence.health > 0)
      if (distance > soldier.stats.range) {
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
          soldier.moveTowardFormation(deltaSeconds)
        } else {
          soldier.moveToward(target.x, target.y, deltaSeconds)
        }
      } else if (soldier.attackTimer >= soldier.stats.attackInterval) {
        this.attack(soldier, target)
      }
    }
  }

  private updateEnemies(deltaSeconds: number, size: BattlefieldSize): void {
    const baseEdge = Math.max(145, size.width * 0.17)

    for (const enemy of this.enemies) {
      enemy.update(deltaSeconds)
      if (!enemy.alive) continue

      if (
        enemy.type === 'archer' &&
        this.archerTowerStatus === 'purchased' &&
        this.archerTower.alive
      ) {
        const towerPosition = this.archerTower.getPosition(size)
        const distance = Math.hypot(
          towerPosition.x - enemy.x,
          towerPosition.y - enemy.y,
        )
        if (
          distance <= enemy.stats.range &&
          enemy.attackTimer >= enemy.stats.attackInterval
        ) {
          enemy.attack()
          this.projectiles.push({
            x: enemy.x,
            y: enemy.y - enemy.radius,
            target: this.archerTower,
            damage: enemy.stats.damage,
            team: 'enemy',
            stuckTimer: 0,
          })
          continue
        }
      }

      const decision = this.getEnemyTarget(enemy)
      if (decision.kind === 'soldier') {
        this.updateEnemySoldierTarget(enemy, decision.target, deltaSeconds)
      } else if (decision.kind === 'fence') {
        this.updateEnemyFenceTarget(enemy, decision.target, deltaSeconds)
      } else {
        this.updateEnemyBaseTarget(enemy, baseEdge, deltaSeconds)
      }
    }
  }

  private getEnemyTarget(enemy: Enemy): import('./types').EnemyTarget {
    const current = this.enemyTargets.get(enemy)
    if (
      current?.kind === 'soldier' &&
      current.target.alive &&
      this.isSoldierNearby(enemy, current.target)
    ) {
      return current
    }

    const soldier = this.soldiers
      .filter(
        (candidate) =>
          candidate.alive && this.isSoldierNearby(enemy, candidate),
      )
      .sort(
        (left, right) =>
          Math.hypot(left.x - enemy.x, left.y - enemy.y) -
          Math.hypot(right.x - enemy.x, right.y - enemy.y),
      )[0]

    if (soldier) {
      const target: import('./types').EnemyTarget = {
        kind: 'soldier',
        target: soldier,
      }
      this.enemyTargets.set(enemy, target)
      return target
    }

    const fence = this.fences
      .filter(
        (candidate) =>
          candidate.health > 0 &&
          Math.abs(candidate.x - enemy.x) <= 120,
      )
      .sort(
        (left, right) =>
          Math.abs(left.x - enemy.x) - Math.abs(right.x - enemy.x),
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

  private isSoldierNearby(enemy: Enemy, soldier: Soldier): boolean {
    const distance = Math.hypot(soldier.x - enemy.x, soldier.y - enemy.y)
    return distance <= (enemy.type === 'archer' ? enemy.stats.range : 112)
  }

  private updateEnemySoldierTarget(
    enemy: Enemy,
    target: Soldier,
    deltaSeconds: number,
  ): void {
    const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y)

    if (enemy.type === 'archer') {
      if (distance > enemy.stats.range * 0.72) {
        enemy.move(deltaSeconds)
      } else if (
        distance < enemy.stats.range * 0.42 &&
        enemy.x < this.canvas.clientWidth * 0.72
      ) {
        enemy.x += enemy.stats.speed * deltaSeconds
      } else if (enemy.attackTimer >= enemy.stats.attackInterval) {
        this.attack(enemy, target)
      }
      return
    }

    if (distance > enemy.stats.range) {
      enemy.move(deltaSeconds)
    } else if (enemy.attackTimer >= enemy.stats.attackInterval) {
      if (!this.performEnemyAttack(enemy)) return
      this.attack(enemy, target)
    }
  }

  private updateEnemyFenceTarget(
    enemy: Enemy,
    fence: Fence,
    deltaSeconds: number,
  ): void {
    const distance = Math.abs(fence.x - enemy.x)
    if (distance > 38) {
      enemy.move(deltaSeconds)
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

  private updateEnemyBaseTarget(
    enemy: Enemy,
    baseEdge: number,
    deltaSeconds: number,
  ): void {
    if (enemy.x > baseEdge) {
      enemy.move(deltaSeconds)
      return
    }
    if (enemy.x < baseEdge) {
      enemy.x = baseEdge
    }
    if (enemy.attackTimer < enemy.stats.attackInterval) return

    if (!this.performEnemyAttack(enemy)) return
    this.baseHealth = Math.max(0, this.baseHealth - enemy.stats.damage)
    this.base.hit()
    this.emitWarUpdate()
    if (this.baseHealth === 0) this.finishWar('defeat')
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

    if (
      (attacker instanceof Enemy && attacker.type === 'archer') ||
      (attacker instanceof Soldier && attacker.type === 'archer')
    ) {
      this.projectiles.push({
        x: attacker.x,
        y: attacker.y - attacker.radius * 1.1,
        target,
        damage: attacker.stats.damage,
        team: attacker instanceof Soldier ? 'friendly' : 'enemy',
        stuckTimer: 0,
      })
      return
    }

    let damage = attacker.stats.damage
    if (attacker instanceof Soldier && attacker.type === 'berserker') {
      damage *= 1.35
    }
    if (attacker instanceof Soldier) {
      const commanderNearby = this.soldiers.some(
        (soldier) =>
          soldier.alive &&
          soldier.type === 'commander' &&
          Math.hypot(soldier.x - attacker.x, soldier.y - attacker.y) < 150,
      )
      if (commanderNearby) damage *= 1.25
      const engineerNearby = this.soldiers.some(
        (soldier) =>
          soldier.alive &&
          soldier.type === 'engineer' &&
          Math.hypot(soldier.x - attacker.x, soldier.y - attacker.y) < 150,
      )
      if (engineerNearby) damage *= 1.18
    }
    if (attacker instanceof Enemy && target instanceof Soldier) {
      damage *= target.stats.defense
      const shieldNearby = this.soldiers.some(
        (soldier) =>
          soldier.alive &&
          soldier.type === 'shield-guard' &&
          Math.hypot(soldier.x - target.x, soldier.y - target.y) < 110,
      )
      if (shieldNearby) damage *= 0.62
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
      const speed = 460

      const targetRadius =
        projectile.target instanceof ArcherTower
          ? 34
          : projectile.target.radius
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
      this.archerTowerStatus !== 'purchased' ||
      !this.archerTower.alive
    ) {
      return
    }

    const size = this.getSize()
    const towerPosition = this.archerTower.getPosition(size)
    const target = this.enemies
      .filter(
        (enemy) =>
          enemy.alive &&
          Math.hypot(enemy.x - towerPosition.x, enemy.y - towerPosition.y) <=
            this.archerTower.range,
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
      this.projectiles.push({
        x: towerPosition.x + 18,
        y: towerPosition.y - 18,
        target,
        damage: this.archerTower.damage,
        team: 'friendly',
        stuckTimer: 0,
      })
    }
  }

  private assignFormation(soldier: Soldier, size: BattlefieldSize): void {
    const index = this.soldiers.indexOf(soldier)
    const row = index % 4
    const column = Math.floor(index / 4)
    soldier.setFormation(
      Math.max(118, size.width * 0.21) + row * 34,
      size.height * 0.68 + column * 34,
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
        y: this.canvas.getBoundingClientRect().top + farmer.y - 40,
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
      ...this.fences.filter((fence) => fence.fadeTimer < 0.45),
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
    this.projectiles.length = 0
    this.fences.length = 0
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
    const reward = ENEMY_REWARD[enemy.type]
    this.coins += reward
    this.coinsEarned += reward
    this.onCoinReward({
      id: performance.now(),
      amount: reward,
      x: this.canvas.getBoundingClientRect().left + enemy.x,
      y: this.canvas.getBoundingClientRect().top + enemy.y - enemy.radius * 2,
    })
  }

  private drawWar(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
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
    context.lineWidth = 2
    context.strokeStyle = '#25221f'
    for (const projectile of this.projectiles) {
      context.fillStyle =
        projectile.team === 'friendly' ? '#28688a' : '#b44832'
      const targetPosition = this.getProjectileTargetPosition(projectile.target)
      const targetAngle = Math.atan2(
        targetPosition.y - projectile.y,
        targetPosition.x - projectile.x,
      )
      context.save()
      context.translate(projectile.x, projectile.y)
      context.rotate(targetAngle)
      context.beginPath()
      context.moveTo(-10, 0)
      context.lineTo(9, 0)
      context.moveTo(9, 0)
      context.lineTo(4, -4)
      context.moveTo(9, 0)
      context.lineTo(4, 4)
      context.stroke()
      context.restore()
    }
    context.restore()
  }

  private drawFences(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
  ): void {
    const scale = Math.min(1, size.width / 900, size.height / 560)
    const groundY = size.height * 0.77

    context.save()
    context.strokeStyle = '#25221f'
    context.fillStyle = '#efe2c7'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'

    for (const fence of this.fences) {
      const height = 78 * scale
      const width = 58 * scale
      const destroyed = fence.health <= 0
      context.save()
      context.globalAlpha = destroyed
        ? Math.max(0, 1 - fence.fadeTimer / 0.45)
        : 0.55 + (fence.health / fence.maxHealth) * 0.45
      const barWidth = width * 0.85
      const barHeight = 5 * scale
      const barY = groundY - height - 20 * scale
      context.fillStyle = '#d7c9b5'
      context.fillRect(
        fence.x - barWidth / 2,
        barY,
        barWidth,
        barHeight,
      )
      context.fillStyle =
        fence.health / fence.maxHealth > 0.35 ? '#28688a' : '#b44832'
      context.fillRect(
        fence.x - barWidth / 2,
        barY,
        barWidth * Math.max(0, fence.health / fence.maxHealth),
        barHeight,
      )
      context.strokeStyle = '#25221f'
      context.lineWidth = 1
      context.strokeRect(
        fence.x - barWidth / 2,
        barY,
        barWidth,
        barHeight,
      )
      if (fence.repairTimer > 0) {
        context.strokeStyle = '#28688a'
        context.lineWidth = Math.max(3, 5 * scale)
      }
      context.beginPath()
      context.moveTo(fence.x - width / 2, groundY)
      context.lineTo(fence.x - width / 2, groundY - height)
      context.lineTo(
        fence.x - width / 2 + 8 * scale,
        groundY - height - 12 * scale,
      )
      context.lineTo(fence.x - width / 2 + 16 * scale, groundY - height)
      context.lineTo(fence.x + width / 2, groundY - height)
      context.lineTo(fence.x + width / 2, groundY)
      context.stroke()
      context.beginPath()
      context.moveTo(fence.x - width / 2, groundY - height * 0.55)
      context.lineTo(fence.x + width / 2, groundY - height * 0.55)
      context.moveTo(fence.x - width / 2, groundY - height * 0.25)
      context.lineTo(fence.x + width / 2, groundY - height * 0.25)
      context.stroke()
      context.restore()

      if (destroyed && fence.destructionTimer < 0.55) {
        context.save()
        context.fillStyle = '#b44832'
        context.globalAlpha = 1 - fence.destructionTimer / 0.55
        for (let index = 0; index < 7; index += 1) {
          const angle = (index / 7) * Math.PI * 2
          const distance = fence.destructionTimer * 70
          context.beginPath()
          context.arc(
            fence.x + Math.cos(angle) * distance,
            groundY - 20 + Math.sin(angle) * distance * 0.45,
            2 + (index % 3),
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

  private drawTerrain(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    const groundY = size.height * 0.77

    context.save()
    context.strokeStyle = '#c8baa2'
    context.lineWidth = 1.5
    context.setLineDash([7, 9])
    context.beginPath()
    context.moveTo(0, groundY)
    context.lineTo(size.width, groundY)
    context.stroke()
    context.setLineDash([])

    context.strokeStyle = '#d9cdb9'
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(size.width * 0.18, groundY + 28)
    context.bezierCurveTo(
      size.width * 0.34,
      groundY + 16,
      size.width * 0.62,
      groundY + 42,
      size.width * 0.84,
      groundY + 22,
    )
    context.stroke()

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
