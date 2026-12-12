import type { BattlefieldSize } from './types'
import { CAMP_BOUNDARY_X_RATIO } from './CampEnvironment'

export const ARCHER_TOWER_PRICE = 200
export const ARCHER_TOWER_VISUAL_SCALE = 0.6

export type ArcherTowerStatus = 'not-purchased' | 'active' | 'destroyed'

export class ArcherTower {
  readonly maxHealth = 260
  readonly range = 320
  readonly damage = 24
  readonly attackInterval = 1.15
  health = this.maxHealth
  alive = true
  shotTimer = 0
  animationTime = 0
  destructionTimer = 0

  update(deltaSeconds: number): void {
    this.animationTime += deltaSeconds
    this.shotTimer += deltaSeconds
    if (!this.alive) this.destructionTimer += deltaSeconds
  }

  hit(damage: number): void {
    if (!this.alive) return
    this.health = Math.max(0, this.health - damage)
    if (this.health === 0) this.alive = false
  }

  shoot(): void {
    this.shotTimer = 0
    this.animationTime = 0
  }

  getPosition(size: BattlefieldSize): { x: number; y: number } {
    const scale = Math.min(size.width / 900, size.height / 560)
    const groundY = size.height * 0.77
    const castleTop = groundY - 190 * scale
    return {
      x: size.width * CAMP_BOUNDARY_X_RATIO - 36 * scale,
      y: castleTop - 16 * scale,
    }
  }

  getShotOrigin(size: BattlefieldSize): { x: number; y: number } {
    const scale = Math.min(size.width / 900, size.height / 560)
    const platformTop = -23 * scale * ARCHER_TOWER_VISUAL_SCALE
    const radius = 17 * scale
    const { x, y } = this.getPosition(size)
    return {
      x: x + radius * 0.82,
      y: y + platformTop - radius * 1.55 + radius * 0.42,
    }
  }

  draw(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    if (!this.alive && this.destructionTimer > 0.7) return

    const scale = Math.min(size.width / 900, size.height / 560)
    const { x, y } = this.getPosition(size)
    const platformWidth = 86 * scale
    const platformHeight = 46 * scale
    const fade = this.alive
      ? 1
      : Math.max(0, 1 - this.destructionTimer / 0.7)
    const fall = this.alive ? 0 : this.destructionTimer * 18 * scale

    context.save()
    context.translate(x, y + fall)
    context.rotate(this.alive ? 0 : Math.min(0.45, this.destructionTimer * 0.7))
    context.globalAlpha = fade

    context.save()
    context.scale(ARCHER_TOWER_VISUAL_SCALE, ARCHER_TOWER_VISUAL_SCALE)
    context.strokeStyle = '#25221f'
    context.fillStyle = '#ead8c2'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    context.beginPath()
    context.moveTo(-platformWidth / 2, platformHeight / 2)
    context.lineTo(-platformWidth / 2, -platformHeight / 2)
    context.lineTo(platformWidth / 2, -platformHeight / 2)
    context.lineTo(platformWidth / 2, platformHeight / 2)
    context.closePath()
    context.fill()
    context.stroke()

    context.beginPath()
    context.moveTo(-platformWidth * 0.58, platformHeight / 2)
    context.lineTo(platformWidth * 0.58, platformHeight / 2)
    context.moveTo(-platformWidth * 0.42, platformHeight / 2)
    context.lineTo(-platformWidth * 0.42, platformHeight + 38 * scale)
    context.moveTo(platformWidth * 0.42, platformHeight / 2)
    context.lineTo(platformWidth * 0.42, platformHeight + 38 * scale)
    context.stroke()

    context.restore()

    const radius = 17 * scale
    const platformTop = -platformHeight * ARCHER_TOWER_VISUAL_SCALE / 2
    const archerY = platformTop - radius * 1.55
    this.drawArcher(context, scale, archerY)

    if (this.alive) {
      const barWidth = 68 * scale * ARCHER_TOWER_VISUAL_SCALE
      const barHeight = 5 * scale
      const barY = archerY - radius * 2.5
      context.fillStyle = '#d7c9b5'
      context.fillRect(-barWidth / 2, barY, barWidth, barHeight)
      context.fillStyle =
        this.health / this.maxHealth > 0.35 ? '#28688a' : '#b44832'
      context.fillRect(
        -barWidth / 2,
        barY,
        barWidth * (this.health / this.maxHealth),
        barHeight,
      )
      context.strokeStyle = '#25221f'
      context.lineWidth = Math.max(1, scale)
      context.strokeRect(-barWidth / 2, barY, barWidth, barHeight)
    }

    context.restore()
  }

  private drawArcher(
    context: CanvasRenderingContext2D,
    scale: number,
    y: number,
  ): void {
    const radius = 17 * scale
    const strike = this.alive
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * radius
      : 0
    const handX = radius * 0.82 + strike
    const handY = radius * 0.42

    context.save()
    context.translate(0, y)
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
    context.lineTo(-radius * 0.7, radius * 1.55)
    context.moveTo(0, radius * 0.78)
    context.lineTo(radius * 0.72, radius * 1.55)
    context.stroke()

    context.lineWidth = Math.max(2, radius * 0.12)
    context.beginPath()
    context.moveTo(handX, handY - radius * 0.85)
    context.quadraticCurveTo(
      handX + radius * 0.85,
      handY,
      handX,
      handY + radius * 0.85,
    )
    context.moveTo(handX, handY - radius * 0.85)
    context.lineTo(handX, handY + radius * 0.85)
    context.stroke()

    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(-radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.arc(radius * 0.28, -radius * 1.25, 2 * scale, 0, Math.PI * 2)
    context.fill()
    context.restore()
  }
}
