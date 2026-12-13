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
    const radius = 17 * scale
    const swing =
      this.state === 'walking' ? Math.sin(this.animationTime * 9) : 0
    const walk = swing * radius * 0.12
    const strike = this.state === 'attacking'
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * radius
      : 0
    const heavyScale =
      this.type === 'boss'
        ? 2.1
        : this.type === 'clubman' || this.type === 'armored'
          ? 1.25
          : 1
    const outline = '#4a2020'
    let tunic = '#a3392f'
    if (this.type === 'archer' || this.type === 'knife-fighter') {
      tunic = '#73374f'
    } else if (this.type === 'armored' || this.type === 'elite') {
      tunic = '#6f3030'
    } else if (this.type === 'boss') {
      tunic = '#52253d'
    }

    context.save()
    context.translate(this.x, this.y)
    context.fillStyle = 'rgba(0, 0, 0, 0.15)'
    context.beginPath()
    context.ellipse(
      0,
      radius * 1.95,
      radius * 0.9,
      radius * 0.22,
      0,
      0,
      Math.PI * 2,
    )
    context.fill()

    context.scale(this.facingX, 1)
    context.scale(heavyScale, heavyScale)
    if (this.type === 'boss') {
      context.scale(
        0.55 + this.entranceProgress * 0.45,
        0.55 + this.entranceProgress * 0.45,
      )
    }
    context.globalAlpha = this.state === 'defeated'
      ? Math.max(0, 1 - this.defeatTimer / 0.45)
      : 1
    context.strokeStyle = outline
    context.fillStyle = tunic
    context.lineWidth = Math.max(1.5, 2 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    if (this.type === 'boss' || this.type === 'elite') {
      context.fillStyle = this.type === 'boss' ? '#3d1d30' : '#57252a'
      context.beginPath()
      context.moveTo(-radius * 0.12, radius * 0.12)
      context.lineTo(-radius * 0.95 - walk * 0.6, radius * 1.35)
      context.lineTo(-radius * 0.08, radius * 1.08)
      context.closePath()
      context.fill()
      context.stroke()
    }

    // Back arm
    context.beginPath()
    context.moveTo(-radius * 0.3, radius * 0.35)
    context.lineTo(-radius * 0.45 - walk, radius * 1.0)
    context.stroke()

    // Legs
    context.beginPath()
    context.moveTo(-radius * 0.2, radius * 1.05)
    context.lineTo(-radius * 0.25 + walk * 1.5, radius * 1.9)
    context.moveTo(radius * 0.2, radius * 1.05)
    context.lineTo(radius * 0.25 - walk * 1.5, radius * 1.9)
    context.stroke()

    // Tunic
    context.fillStyle = tunic
    context.beginPath()
    context.moveTo(-radius * 0.4, radius * 0.15)
    context.lineTo(radius * 0.4, radius * 0.15)
    context.lineTo(radius * 0.5, radius * 1.1)
    context.lineTo(-radius * 0.5, radius * 1.1)
    context.closePath()
    context.fill()
    context.stroke()

    context.fillStyle = this.type === 'boss' ? '#c28e49' : '#725238'
    context.fillRect(-radius * 0.5, radius * 0.72, radius, radius * 0.12)
    if (this.type === 'armored' || this.type === 'elite' || this.type === 'boss') {
      context.fillStyle = this.type === 'boss' ? '#8a6c76' : '#87929d'
      context.beginPath()
      context.moveTo(-radius * 0.34, radius * 0.27)
      context.lineTo(radius * 0.34, radius * 0.27)
      context.lineTo(radius * 0.28, radius * 0.68)
      context.lineTo(0, radius * 0.83)
      context.lineTo(-radius * 0.28, radius * 0.68)
      context.closePath()
      context.fill()
      context.stroke()
    }

    // Head
    context.fillStyle = '#d7ad87'
    context.beginPath()
    context.arc(0, -radius * 0.75, radius * 0.95, 0, Math.PI * 2)
    context.fill()
    context.stroke()

    if (this.type === 'archer') {
      // Hooded silhouette for ranged enemies.
      context.fillStyle = '#47253f'
      context.beginPath()
      context.moveTo(-radius * 0.98, -radius * 0.42)
      context.quadraticCurveTo(-radius * 0.9, -radius * 1.85, 0, -radius * 1.78)
      context.quadraticCurveTo(radius * 0.98, -radius * 1.85, radius * 0.98, -radius * 0.42)
      context.lineTo(radius * 0.48, -radius * 0.56)
      context.lineTo(0, -radius * 0.4)
      context.lineTo(-radius * 0.48, -radius * 0.56)
      context.closePath()
      context.fill()
      context.stroke()
    } else {
      context.fillStyle = this.type === 'boss' ? '#644554' : '#707985'
      context.beginPath()
      context.arc(0, -radius * 0.85, radius * 0.98, Math.PI, Math.PI * 2)
      context.closePath()
      context.fill()
      context.stroke()
      context.beginPath()
      context.moveTo(-radius * 0.92, -radius * 0.78)
      context.lineTo(radius * 0.92, -radius * 0.78)
      context.stroke()

      if (
        this.type === 'swordsman' ||
        this.type === 'knife-fighter' ||
        this.type === 'fast-raider' ||
        this.type === 'boss'
      ) {
        context.fillStyle = '#b44832'
        context.beginPath()
        context.moveTo(-radius * 0.76, -radius * 1.26)
        context.lineTo(-radius * 1.2, -radius * 1.68)
        context.lineTo(-radius * 0.46, -radius * 1.56)
        context.closePath()
        context.moveTo(radius * 0.76, -radius * 1.26)
        context.lineTo(radius * 1.2, -radius * 1.68)
        context.lineTo(radius * 0.46, -radius * 1.56)
        context.closePath()
        context.fill()
        context.stroke()
      } else if (this.type === 'elite') {
        context.fillStyle = '#b44832'
        context.beginPath()
        context.moveTo(-radius * 0.12, -radius * 1.8)
        context.lineTo(radius * 0.62, -radius * 1.62)
        context.lineTo(radius * 0.1, -radius * 1.44)
        context.closePath()
        context.fill()
        context.stroke()
      }
    }

    // Face and hostile scar.
    context.fillStyle = outline
    context.beginPath()
    context.arc(radius * 0.25, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.arc(radius * 0.6, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.fill()
    if (this.type === 'elite' || this.type === 'boss') {
      context.strokeStyle = '#9b3b39'
      context.lineWidth = Math.max(1.5, scale * 1.5)
      context.beginPath()
      context.moveTo(radius * 0.72, -radius * 0.45)
      context.lineTo(radius * 0.4, -radius * 0.16)
      context.stroke()
    }

    // Front arm
    context.strokeStyle = outline
    context.lineWidth = Math.max(1.5, 2 * scale)
    context.beginPath()
    context.moveTo(radius * 0.3, radius * 0.35)
    context.lineTo(radius * 0.5 + walk + strike * 0.35, radius * 1.0)
    context.stroke()

    this.drawWeapon(context, radius, walk + strike * 0.55)

    const barWidth = radius * 2.2
    context.fillStyle = '#d7c9b5'
    context.fillRect(-barWidth / 2, -radius * 2.25, barWidth, 5 * scale)
    context.fillStyle = '#b44832'
    context.fillRect(
      -barWidth / 2,
      -radius * 2.25,
      barWidth * (this.health / this.stats.health),
      5 * scale,
    )
    context.strokeStyle = outline
    context.lineWidth = Math.max(1, scale)
    context.strokeRect(-barWidth / 2, -radius * 2.25, barWidth, 5 * scale)
    context.restore()
  }

  private drawWeapon(
    context: CanvasRenderingContext2D,
    radius: number,
    strike: number,
  ): void {
    const handX = radius * 0.5 + strike
    const handY = radius * 0.95
    context.save()
    context.lineWidth = Math.max(1.5, 2 * (radius / 17))
    context.lineCap = 'round'
    context.lineJoin = 'round'

    if (this.type === 'archer') {
      context.strokeStyle = '#725238'
      context.beginPath()
      context.moveTo(handX + radius * 0.12, radius * 0.2)
      context.quadraticCurveTo(
        handX + radius * 1.05,
        radius * 0.65,
        handX + radius * 0.12,
        radius * 1.2,
      )
      context.stroke()
      context.strokeStyle = '#d8e2ed'
      context.beginPath()
      context.moveTo(handX + radius * 0.12, radius * 0.2)
      context.lineTo(handX + radius * 0.12, radius * 1.2)
      context.stroke()
    } else if (this.type === 'spearman' || this.type === 'armored') {
      context.strokeStyle = '#725238'
      context.lineWidth = Math.max(2, radius * 0.1)
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.62, -radius * 1.45)
      context.stroke()
      context.fillStyle = '#9aa5b1'
      context.beginPath()
      context.moveTo(handX + radius * 0.62, -radius * 1.72)
      context.lineTo(handX + radius * 0.43, -radius * 1.35)
      context.lineTo(handX + radius * 0.79, -radius * 1.38)
      context.closePath()
      context.fill()
      context.strokeStyle = '#4a2020'
      context.stroke()
    } else if (this.type === 'clubman' || this.type === 'boss') {
      context.strokeStyle = '#725238'
      context.lineWidth = Math.max(3, radius * (this.type === 'boss' ? 0.2 : 0.15))
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.5, -radius * 0.9)
      context.stroke()
      context.fillStyle = this.type === 'boss' ? '#9aa5b1' : '#75513a'
      context.beginPath()
      context.moveTo(handX + radius * 0.22, -radius * 1.25)
      context.lineTo(handX + radius * 0.85, -radius * 1.42)
      context.lineTo(handX + radius * 1.12, -radius * 0.9)
      context.lineTo(handX + radius * 0.42, -radius * 0.7)
      context.closePath()
      context.fill()
      context.strokeStyle = '#4a2020'
      context.stroke()
    } else if (this.type === 'knife-fighter' || this.type === 'fast-raider') {
      context.fillStyle = '#c9d1d9'
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.82, handY - radius * 0.56)
      context.lineTo(handX + radius * 0.36, handY + radius * 0.12)
      context.closePath()
      context.fill()
      context.strokeStyle = '#4a2020'
      context.stroke()
    } else {
      context.fillStyle = '#c9d1d9'
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 1.12, handY - radius * 0.82)
      context.lineTo(handX + radius * 0.48, handY + radius * 0.15)
      context.closePath()
      context.fill()
      context.strokeStyle = '#4a2020'
      context.stroke()
      context.strokeStyle = '#725238'
      context.beginPath()
      context.moveTo(handX - radius * 0.16, handY + radius * 0.16)
      context.lineTo(handX + radius * 0.25, handY - radius * 0.24)
      context.stroke()
    }

    context.restore()
  }
}
