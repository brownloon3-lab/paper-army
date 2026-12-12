import type {
  BattlefieldSize,
  CombatState,
  EnemyType,
} from './types'

type EnemyStats = {
  health: number
  speed: number
  damage: number
  range: number
  attackInterval: number
}

const ENEMY_STATS: Record<EnemyType, EnemyStats> = {
  swordsman: {
    health: 86,
    speed: 29,
    damage: 11,
    range: 44,
    attackInterval: 1.15,
  },
  clubman: {
    health: 105,
    speed: 24,
    damage: 15,
    range: 48,
    attackInterval: 1.45,
  },
  archer: {
    health: 70,
    speed: 25,
    damage: 9,
    range: 220,
    attackInterval: 1.65,
  },
  spearman: {
    health: 78,
    speed: 27,
    damage: 13,
    range: 68,
    attackInterval: 1.35,
  },
  'knife-fighter': {
    health: 64,
    speed: 36,
    damage: 8,
    range: 40,
    attackInterval: 0.82,
  },
  'fast-raider': {
    health: 58,
    speed: 43,
    damage: 10,
    range: 42,
    attackInterval: 0.72,
  },
  armored: {
    health: 155,
    speed: 20,
    damage: 18,
    range: 50,
    attackInterval: 1.45,
  },
  elite: {
    health: 190,
    speed: 31,
    damage: 24,
    range: 58,
    attackInterval: 1.05,
  },
  boss: {
    health: 1800,
    speed: 18,
    damage: 34,
    range: 82,
    attackInterval: 1.8,
  },
}

export class Enemy {
  readonly type: EnemyType
  readonly radius = 18
  readonly stats: EnemyStats
  health: number
  alive = true
  state: CombatState = 'walking'
  attackTimer = 0
  animationTime = 0
  defeatTimer = 0
  entranceProgress = 0
  bossAttackPending = false
  bossAttackReady = false
  directionX: number = -1
  directionY: number = 0
  facingX: -1 | 1 = -1
  x: number
  y: number

  constructor(
    type: EnemyType,
    x: number,
    y: number,
    wave: number,
    healthMultiplier = 1,
    damageMultiplier = 1,
    speedMultiplier = 1,
    directionX = -1,
    directionY = 0,
  ) {
    this.type = type
    this.x = x
    this.y = y
    this.stats = {
      ...ENEMY_STATS[type],
      health: ENEMY_STATS[type].health * healthMultiplier + wave * 12,
      speed: ENEMY_STATS[type].speed * speedMultiplier + wave * 1.2,
      damage: ENEMY_STATS[type].damage * damageMultiplier + wave * 1.2,
    }
    this.health = this.stats.health
    this.directionX = directionX
    this.directionY = directionY
    this.facingX = directionX < 0 ? -1 : 1
  }

  update(deltaSeconds: number): void {
    this.attackTimer += deltaSeconds
    this.animationTime += deltaSeconds
    this.entranceProgress = Math.min(1, this.entranceProgress + deltaSeconds * 0.7)
    if (this.state === 'attacking') {
      if (this.animationTime > 0.28) this.state = 'walking'
    }
    if (this.state === 'defeated') this.defeatTimer += deltaSeconds
    if (
      this.bossAttackPending &&
      this.animationTime >= 0.55
    ) {
      this.bossAttackPending = false
      this.bossAttackReady = true
    }
  }

  move(deltaSeconds: number): void {
    this.x += this.directionX * this.stats.speed * deltaSeconds
    this.y += this.directionY * this.stats.speed * deltaSeconds
  }

  faceToward(targetX: number): void {
    const dx = targetX - this.x
    if (Math.abs(dx) > 0.01) this.facingX = dx < 0 ? -1 : 1
  }

  moveToward(
    targetX: number,
    targetY: number,
    deltaSeconds: number,
  ): void {
    const dx = targetX - this.x
    const dy = targetY - this.y
    const distance = Math.hypot(dx, dy)

    this.faceToward(targetX)
    if (distance < 2) return

    this.directionX = dx / distance
    this.directionY = dy / distance

    const movement = Math.min(this.stats.speed * deltaSeconds, distance)
    this.x += this.directionX * movement
    this.y += this.directionY * movement
  }
  hit(damage: number): void {
    this.health -= damage
    if (this.health <= 0) {
      this.health = 0
      this.alive = false
      this.state = 'defeated'
      this.animationTime = 0
    }
  }

  attack(): void {
    this.state = 'attacking'
    this.animationTime = 0
    this.attackTimer = 0
  }

  beginBossAttack(): void {
    this.state = 'attacking'
    this.animationTime = 0
    this.attackTimer = 0
    this.bossAttackPending = true
    this.bossAttackReady = false
  }

  resolveBossAttack(): boolean {
    if (!this.bossAttackReady) return false
    this.bossAttackReady = false
    this.state = 'attacking'
    this.animationTime = 0
    this.attackTimer = 0
    return true
  }

  draw(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    const radius = this.radius * scale * (this.type === 'boss' ? 2.1 : 1)
    const walk = this.state === 'walking'
      ? Math.sin(this.animationTime * 9) * radius * 0.12
      : 0
    const strike = this.state === 'attacking'
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * radius
      : 0
    context.save()
    context.translate(this.x, this.y)
    context.scale(this.facingX, 1)
    if (this.type === 'boss') {
      context.scale(
        0.55 + this.entranceProgress * 0.45,
        0.55 + this.entranceProgress * 0.45,
      )
    }
    context.globalAlpha = this.state === 'defeated'
      ? Math.max(0, 1 - this.defeatTimer / 0.45)
      : 1
    context.strokeStyle = '#25221f'
    context.fillStyle = '#ead8c2'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    context.beginPath()
    context.arc(0, -radius * 1.15, radius * 0.72, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(0, -radius * 0.45)
    context.lineTo(0, radius * 0.78)
    context.moveTo(0, -radius * 0.1)
    context.lineTo(-radius * 0.9, radius * 0.35)
    context.moveTo(0, -radius * 0.1)
    context.lineTo(radius * 0.82 + strike, radius * 0.42)
    context.moveTo(0, radius * 0.78)
    context.lineTo(-radius * 0.7 + walk, radius * 1.55)
    context.moveTo(0, radius * 0.78)
    context.lineTo(radius * 0.72 - walk, radius * 1.55)
    context.stroke()

    this.drawWeapon(context, radius, strike)

    context.fillStyle = '#b44832'
    context.beginPath()
    context.arc(-radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.arc(radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.fill()

    const barWidth = radius * 2.2
    context.fillStyle = '#d7c9b5'
    context.fillRect(-barWidth / 2, -radius * 2.3, barWidth, 5 * scale)
    context.fillStyle = '#b44832'
    context.fillRect(
      -barWidth / 2,
      -radius * 2.3,
      barWidth * (this.health / this.stats.health),
      5 * scale,
    )
    context.restore()
  }

  private drawWeapon(
    context: CanvasRenderingContext2D,
    radius: number,
    strike: number,
  ): void {
    const handX = radius * 0.82 + strike
    const handY = radius * 0.42

    context.save()
    context.lineWidth = Math.max(2, radius * 0.12)
    context.beginPath()

    if (this.type === 'boss') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.25, handY - radius * 1.7)
      context.lineWidth = Math.max(5, radius * 0.24)
      context.moveTo(handX - radius * 0.45, handY - radius * 1.25)
      context.lineTo(handX + radius * 0.2, handY - radius * 1.25)
    } else if (this.type === 'swordsman' || this.type === 'elite') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.15, handY - radius * 1.15)
      context.moveTo(handX - radius * 0.28, handY - radius * 0.3)
      context.lineTo(handX + radius * 0.05, handY - radius * 0.28)
    } else if (this.type === 'clubman') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.2, handY - radius * 1.25)
      context.lineWidth = Math.max(4, radius * 0.25)
    } else if (this.type === 'archer') {
      context.moveTo(handX, handY - radius * 0.85)
      context.quadraticCurveTo(
        handX + radius * 0.85,
        handY,
        handX,
        handY + radius * 0.85,
      )
      context.moveTo(handX, handY - radius * 0.85)
      context.lineTo(handX, handY + radius * 0.85)
    } else if (this.type === 'spearman' || this.type === 'armored') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.25, handY - radius * 2.15)
      context.moveTo(handX - radius * 0.25, handY - radius * 2.15)
      context.lineTo(handX - radius * 0.38, handY - radius * 2.45)
    } else {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.15, handY - radius * 0.55)
      context.lineTo(handX + radius * 0.12, handY - radius * 0.7)
    }

    context.stroke()
    context.restore()
  }
}
