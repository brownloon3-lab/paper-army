import { SOLDIER_CONFIG } from './soldierConfig'
import type {
  BattlefieldSize,
  CombatState,
  SoldierType,
} from './types'

export class Soldier {
  readonly type: SoldierType
  readonly stats: (typeof SOLDIER_CONFIG)[SoldierType]
  readonly radius = 17
  health: number
  alive = true
  state: CombatState = 'walking'
  attackTimer = 0
  animationTime = 0
  defeatTimer = 0
  spawnProgress = 0
  supportTimer = 0
  supportPulse = 0
  engineerBoostTimer = 0
  healingPulse = 0
  medicTarget: Soldier | null = null
  healingTimer = 0
  productionPulse = 0
  x: number
  y: number
  formationX: number
  formationY: number

  constructor(type: SoldierType, x: number, y: number) {
    this.type = type
    this.x = x
    this.y = y
    this.formationX = x
    this.formationY = y
    this.stats = { ...SOLDIER_CONFIG[type] }
    this.health = this.stats.health
  }

  update(deltaSeconds: number): void {
    this.attackTimer += deltaSeconds
    this.supportTimer += deltaSeconds
    this.animationTime += deltaSeconds
    this.spawnProgress = Math.min(1, this.spawnProgress + deltaSeconds * 4)
    this.productionPulse = Math.max(0, this.productionPulse - deltaSeconds)
    this.supportPulse = Math.max(0, this.supportPulse - deltaSeconds)
    this.engineerBoostTimer = Math.max(
      0,
      this.engineerBoostTimer - deltaSeconds,
    )
    this.healingPulse = Math.max(0, this.healingPulse - deltaSeconds)
    this.healingTimer = Math.max(0, this.healingTimer - deltaSeconds)
    if (this.state === 'attacking' && this.animationTime > 0.28) {
      this.state = 'walking'
    }
    if (this.state === 'defeated') this.defeatTimer += deltaSeconds
  }

  setFormation(x: number, y: number): void {
    this.formationX = x
    this.formationY = y
  }

 moveTowardFormation(deltaSeconds: number): boolean {
  const deltaX = this.formationX - this.x
  const deltaY = this.formationY - this.y
  const distance = Math.hypot(deltaX, deltaY)

  if (distance < 4) return false

  const speed = this.stats.speed * deltaSeconds
  const movement = Math.min(speed, distance)

  this.x += (deltaX / distance) * movement
  this.y += (deltaY / distance) * movement

  return true
}

 
moveToward(x: number, y: number, deltaSeconds: number): void {
  const deltaX = x - this.x
  const deltaY = y - this.y
  const distance = Math.hypot(deltaX, deltaY)

  if (distance === 0) return

  const speed = this.stats.speed * deltaSeconds
  const movement = Math.min(speed, distance)

  this.x += (deltaX / distance) * movement
  this.y += (deltaY / distance) * movement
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

  heal(amount: number): void {
    if (!this.alive) return
    this.health = Math.min(this.stats.health, this.health + amount)
    this.healingPulse = 0.42
  }

  boost(duration = 2.5): void {
    this.engineerBoostTimer = Math.max(this.engineerBoostTimer, duration)
    this.supportPulse = 0.55
  }

  get isEngineerBoosted(): boolean {
    return this.engineerBoostTimer > 0
  }

  attack(): void {
    this.state = 'attacking'
    this.animationTime = 0
    this.attackTimer = 0
  }

  produceInk(): void {
    this.productionPulse = 0.55
  }

  draw(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    const scale = Math.min(size.width / 900, size.height / 560)
    const radius = this.radius * scale
    const walk = this.state === 'walking'
      ? Math.sin(this.animationTime * 9) * radius * 0.12
      : 0
    const strike = this.state === 'attacking'
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * radius
      : 0
    const spawnScale = 0.35 + this.spawnProgress * 0.65

    context.save()
    context.translate(this.x, this.y)
    context.scale(spawnScale, spawnScale)
    context.globalAlpha = this.state === 'defeated'
      ? Math.max(0, 1 - this.defeatTimer / 0.45)
      : this.spawnProgress
    context.strokeStyle = '#25221f'
    context.fillStyle = '#e8edf0'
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

    this.drawEquipment(context, radius, strike)

    if (this.type === 'engineer' && this.supportPulse > 0) {
      context.save()
      context.strokeStyle = '#28688a'
      context.lineWidth = Math.max(2, 3 * scale)
      context.globalAlpha = this.supportPulse / 0.55
      context.beginPath()
      context.arc(
        0,
        0,
        radius * (1.8 + (1 - this.supportPulse / 0.55) * 1.4),
        0,
        Math.PI * 2,
      )
      context.stroke()
      context.restore()
    }

    if (this.isEngineerBoosted) {
      context.save()
      context.strokeStyle = '#d2a72f'
      context.lineWidth = Math.max(1.5, 2.5 * scale)
      context.globalAlpha =
        0.45 + Math.sin(this.animationTime * 8) * 0.18
      context.setLineDash([4 * scale, 3 * scale])
      context.beginPath()
      context.arc(0, 0, radius * 1.55, 0, Math.PI * 2)
      context.stroke()
      context.restore()
    }

    if (this.type === 'medic' && this.healingPulse > 0) {
      context.save()
      context.strokeStyle = '#4e9b63'
      context.lineWidth = Math.max(1.5, 2.5 * scale)
      context.globalAlpha = this.healingPulse / 0.42
      context.beginPath()
      context.arc(
        0,
        -radius * 0.2,
        radius * (1.15 + (1 - this.healingPulse / 0.42) * 0.65),
        0,
        Math.PI * 2,
      )
      context.stroke()
      context.restore()
    }

    if (this.type === 'ink-farmer') {
      const pulse = Math.sin(this.productionPulse * Math.PI / 0.55)
      context.save()
      context.translate(radius * 0.62, -radius * 1.8)
      context.scale(1 + pulse * 0.12, 1 + pulse * 0.12)
      context.fillStyle = '#28688a'
      context.strokeStyle = '#25221f'
      context.lineWidth = Math.max(1, scale * 1.5)
      context.beginPath()
      context.moveTo(0, -radius * 0.45)
      context.quadraticCurveTo(
        radius * 0.45,
        -radius * 0.1,
        radius * 0.28,
        radius * 0.45,
      )
      context.quadraticCurveTo(
        0,
        radius * 0.68,
        -radius * 0.28,
        radius * 0.45,
      )
      context.quadraticCurveTo(
        -radius * 0.45,
        -radius * 0.1,
        0,
        -radius * 0.45,
      )
      context.fill()
      context.stroke()
      context.restore()
    }

    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(-radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.arc(radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.fill()

    const barWidth = radius * 2.2
    context.fillStyle = '#d7c9b5'
    context.fillRect(-barWidth / 2, -radius * 2.3, barWidth, 5 * scale)
    context.fillStyle = '#28688a'
    context.fillRect(
      -barWidth / 2,
      -radius * 2.3,
      barWidth * (this.health / this.stats.health),
      5 * scale,
    )
    context.restore()
  }

  private drawEquipment(
    context: CanvasRenderingContext2D,
    radius: number,
    strike: number,
  ): void {
    const handX = radius * 0.82 + strike
    const handY = radius * 0.42

    context.save()
    context.lineWidth = Math.max(2, radius * 0.12)
    context.beginPath()

    if (this.type === 'swordsman' || this.type === 'commander') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.15, handY - radius * 1.15)
      context.moveTo(handX - radius * 0.28, handY - radius * 0.3)
      context.lineTo(handX + radius * 0.05, handY - radius * 0.28)
    } else if (this.type === 'berserker') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.2, handY - radius * 1.45)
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
    } else if (this.type === 'spearman') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.25, handY - radius * 2.15)
      context.moveTo(handX - radius * 0.25, handY - radius * 2.15)
      context.lineTo(handX - radius * 0.38, handY - radius * 2.45)
    } else if (this.type === 'shield-guard') {
      context.arc(-radius * 0.72, radius * 0.1, radius * 0.68, 0, Math.PI * 2)
      context.moveTo(-radius * 1.38, radius * 0.1)
      context.lineTo(-radius * 0.05, radius * 0.1)
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.1, handY - radius * 0.7)
    } else if (this.type === 'medic') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.12, handY - radius * 1.2)
      context.moveTo(handX - radius * 0.42, handY - radius * 0.75)
      context.lineTo(handX + radius * 0.18, handY - radius * 0.75)
      context.moveTo(handX - radius * 0.12, handY - radius * 1.05)
      context.lineTo(handX - radius * 0.12, handY - radius * 0.45)
    } else if (this.type === 'ink-farmer') {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.08, handY - radius * 0.85)
      context.moveTo(handX - radius * 0.28, handY - radius * 0.58)
      context.lineTo(handX + radius * 0.12, handY - radius * 0.58)
    } else {
      context.moveTo(handX, handY)
      context.lineTo(handX - radius * 0.12, handY - radius * 1.15)
      context.moveTo(handX - radius * 0.38, handY - radius * 1.05)
      context.lineTo(handX + radius * 0.14, handY - radius * 1.05)
      context.moveTo(handX - radius * 0.38, handY - radius * 1.05)
      context.lineTo(handX + radius * 0.14, handY - radius * 1.35)
    }

    context.stroke()
    context.restore()
  }
}
