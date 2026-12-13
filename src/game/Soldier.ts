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
    const radius = 17 * scale
    const swing =
      this.state === 'walking' ? Math.sin(this.animationTime * 9) : 0
    const walk = swing * radius * 0.12
    const strike = this.state === 'attacking'
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * radius
      : 0
    const spawnScale = 0.35 + this.spawnProgress * 0.65
    const outline = '#493c2e'
    let tunic = '#4a78b5'
    if (this.type === 'archer' || this.type === 'spearman') {
      tunic = '#39878c'
    } else if (this.type === 'medic') {
      tunic = '#5b9569'
    } else if (this.type === 'engineer') {
      tunic = '#a8794f'
    } else if (this.type === 'ink-farmer') {
      tunic = '#7d9b6b'
    } else if (this.type === 'berserker') {
      tunic = '#526b91'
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

    context.scale(spawnScale, spawnScale)
    context.scale(1, 1)
    context.globalAlpha = this.state === 'defeated'
      ? Math.max(0, 1 - this.defeatTimer / 0.45)
      : this.spawnProgress
    context.strokeStyle = outline
    context.fillStyle = tunic
    context.lineWidth = Math.max(1.5, 2 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    if (this.type === 'commander') {
      context.fillStyle = '#2c5687'
      context.beginPath()
      context.moveTo(-radius * 0.12, radius * 0.1)
      context.lineTo(-radius * 0.9 - walk * 0.6, radius * 1.3)
      context.lineTo(-radius * 0.1, radius * 1.08)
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

    // Belt and armor details
    context.fillStyle = this.type === 'commander' ? '#eab308' : '#725238'
    context.fillRect(-radius * 0.5, radius * 0.72, radius, radius * 0.12)
    if (this.type === 'shield-guard') {
      context.fillStyle = '#9aa5b1'
      context.beginPath()
      context.moveTo(-radius * 0.34, radius * 0.27)
      context.lineTo(radius * 0.34, radius * 0.27)
      context.lineTo(radius * 0.28, radius * 0.68)
      context.lineTo(0, radius * 0.83)
      context.lineTo(-radius * 0.28, radius * 0.68)
      context.closePath()
      context.fill()
      context.stroke()
    } else if (this.type === 'commander') {
      context.strokeStyle = '#d8e2ed'
      context.beginPath()
      context.moveTo(0, radius * 0.2)
      context.lineTo(0, radius * 0.68)
      context.stroke()
      context.strokeStyle = outline
    }

    // Head
    context.fillStyle = '#f0cfa8'
    context.beginPath()
    context.arc(0, -radius * 0.75, radius * 0.95, 0, Math.PI * 2)
    context.fill()
    context.stroke()

    // Steel helmet
    context.fillStyle = this.type === 'berserker' ? '#7d8792' : '#9aa5b1'
    context.beginPath()
    context.arc(0, -radius * 0.85, radius * 0.98, Math.PI, Math.PI * 2)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(-radius * 0.92, -radius * 0.78)
    context.lineTo(radius * 0.92, -radius * 0.78)
    context.stroke()

    if (this.type === 'commander') {
      context.fillStyle = '#b44832'
      context.beginPath()
      context.moveTo(-radius * 0.15, -radius * 1.78)
      context.lineTo(radius * 0.55, -radius * 1.62)
      context.lineTo(radius * 0.12, -radius * 1.46)
      context.closePath()
      context.fill()
      context.stroke()
    }

    // Face
    context.fillStyle = outline
    context.beginPath()
    context.arc(radius * 0.25, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.arc(radius * 0.6, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.fill()

    // Front arm
    context.strokeStyle = outline
    context.beginPath()
    context.moveTo(radius * 0.3, radius * 0.35)
    context.lineTo(radius * 0.5 + walk + strike * 0.35, radius * 1.0)
    context.stroke()

    this.drawEquipment(context, radius, walk + strike * 0.55)

    if (this.type === 'engineer' && this.supportPulse > 0) {
      context.save()
      context.strokeStyle = '#39878c'
      context.lineWidth = Math.max(1.5, 2 * scale)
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
      context.lineWidth = Math.max(1.5, 2 * scale)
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
      context.lineWidth = Math.max(1.5, 2 * scale)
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
      context.translate(radius * 0.88, radius * 0.58)
      context.scale(1 + pulse * 0.12, 1 + pulse * 0.12)
      context.fillStyle = '#39878c'
      context.strokeStyle = outline
      context.lineWidth = Math.max(1, scale * 1.5)
      context.beginPath()
      context.roundRect(-radius * 0.22, -radius * 0.25, radius * 0.44, radius * 0.58, radius * 0.08)
      context.fill()
      context.stroke()
      context.fillStyle = '#c9d1d9'
      context.fillRect(-radius * 0.13, -radius * 0.35, radius * 0.26, radius * 0.12)
      context.restore()
    }

    const barWidth = radius * 2.2
    context.fillStyle = '#d7c9b5'
    context.fillRect(-barWidth / 2, -radius * 2.25, barWidth, 5 * scale)
    context.fillStyle = tunic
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

  private drawEquipment(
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

    if (
      this.type === 'swordsman' ||
      this.type === 'commander' ||
      this.type === 'berserker' ||
      this.type === 'shield-guard'
    ) {
      const shieldRadius = this.type === 'shield-guard' ? radius * 0.58 : radius * 0.42
      context.fillStyle = this.type === 'shield-guard' ? '#4a78b5' : '#8b5e3c'
      context.strokeStyle = '#c9d1d9'
      context.beginPath()
      context.arc(-radius * 0.48, radius * 0.76, shieldRadius, 0, Math.PI * 2)
      context.fill()
      context.stroke()
      context.strokeStyle = '#493c2e'
      context.beginPath()
      context.arc(-radius * 0.48, radius * 0.76, shieldRadius * 0.62, 0, Math.PI * 2)
      context.stroke()
    }

    context.strokeStyle = '#493c2e'
    context.fillStyle = '#c9d1d9'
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
    } else if (this.type === 'spearman') {
      context.strokeStyle = '#725238'
      context.lineWidth = Math.max(2, radius * 0.1)
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.62, -radius * 1.45)
      context.stroke()
      context.fillStyle = '#c9d1d9'
      context.beginPath()
      context.moveTo(handX + radius * 0.62, -radius * 1.72)
      context.lineTo(handX + radius * 0.43, -radius * 1.35)
      context.lineTo(handX + radius * 0.79, -radius * 1.38)
      context.closePath()
      context.fill()
      context.strokeStyle = '#493c2e'
      context.stroke()
    } else if (this.type === 'medic') {
      context.strokeStyle = '#725238'
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.22, -radius * 1.2)
      context.stroke()
      context.fillStyle = '#f0f3e8'
      context.fillRect(handX - radius * 0.1, -radius * 1.3, radius * 0.65, radius * 0.18)
      context.fillRect(handX + radius * 0.14, -radius * 1.54, radius * 0.18, radius * 0.65)
      context.strokeStyle = '#493c2e'
      context.strokeRect(handX - radius * 0.1, -radius * 1.3, radius * 0.65, radius * 0.18)
      context.strokeRect(handX + radius * 0.14, -radius * 1.54, radius * 0.18, radius * 0.65)
    } else if (this.type === 'engineer') {
      context.strokeStyle = '#725238'
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.2, -radius * 0.75)
      context.stroke()
      context.fillStyle = '#9aa5b1'
      context.fillRect(handX - radius * 0.12, -radius * 0.9, radius * 0.72, radius * 0.25)
      context.strokeStyle = '#493c2e'
      context.strokeRect(handX - radius * 0.12, -radius * 0.9, radius * 0.72, radius * 0.25)
    } else if (this.type === 'ink-farmer') {
      context.fillStyle = '#39878c'
      context.beginPath()
      context.roundRect(handX, handY - radius * 0.3, radius * 0.55, radius * 0.72, radius * 0.08)
      context.fill()
      context.stroke()
      context.fillStyle = '#c9d1d9'
      context.fillRect(handX + radius * 0.15, handY - radius * 0.43, radius * 0.25, radius * 0.14)
    } else if (this.type === 'berserker') {
      context.strokeStyle = '#725238'
      context.lineWidth = Math.max(2, radius * 0.12)
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 0.36, -radius * 1.08)
      context.stroke()
      context.fillStyle = '#9aa5b1'
      context.beginPath()
      context.moveTo(handX + radius * 0.27, -radius * 1.28)
      context.lineTo(handX + radius * 0.88, -radius * 1.14)
      context.lineTo(handX + radius * 0.82, -radius * 0.7)
      context.lineTo(handX + radius * 0.34, -radius * 0.85)
      context.closePath()
      context.fill()
      context.strokeStyle = '#493c2e'
      context.stroke()
    } else {
      // Short sword with a bright blade and a crossguard.
      context.fillStyle = '#d8e2ed'
      context.beginPath()
      context.moveTo(handX, handY)
      context.lineTo(handX + radius * 1.12, handY - radius * 0.82)
      context.lineTo(handX + radius * 0.48, handY + radius * 0.15)
      context.closePath()
      context.fill()
      context.strokeStyle = '#493c2e'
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
