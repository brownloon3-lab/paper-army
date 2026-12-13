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
      x: x + radius * 0.68,
      y: y + platformTop - radius * 1.8 + radius * 0.7,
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
    const archerY = platformTop - radius * 1.8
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
    const handX = radius * 0.5 + strike * 0.35
    const handY = radius * 0.95
    const outline = '#493c2e'

    context.save()
    context.translate(0, y)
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

    context.strokeStyle = outline
    context.fillStyle = '#4a78b5'
    context.lineWidth = Math.max(1.5, 2 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    // Back arm and walking stance.
    context.beginPath()
    context.moveTo(-radius * 0.3, radius * 0.35)
    context.lineTo(-radius * 0.45, radius * 1.0)
    context.moveTo(-radius * 0.2, radius * 1.05)
    context.lineTo(-radius * 0.25, radius * 1.9)
    context.moveTo(radius * 0.2, radius * 1.05)
    context.lineTo(radius * 0.25, radius * 1.9)
    context.stroke()

    // Tunic and belt.
    context.beginPath()
    context.moveTo(-radius * 0.4, radius * 0.15)
    context.lineTo(radius * 0.4, radius * 0.15)
    context.lineTo(radius * 0.5, radius * 1.1)
    context.lineTo(-radius * 0.5, radius * 1.1)
    context.closePath()
    context.fill()
    context.stroke()
    context.fillStyle = '#725238'
    context.fillRect(-radius * 0.5, radius * 0.72, radius, radius * 0.12)

    // Face and steel helmet.
    context.fillStyle = '#f0cfa8'
    context.beginPath()
    context.arc(0, -radius * 0.75, radius * 0.95, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = '#9aa5b1'
    context.beginPath()
    context.arc(0, -radius * 0.85, radius * 0.98, Math.PI, Math.PI * 2)
    context.closePath()
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(-radius * 0.92, -radius * 0.78)
    context.lineTo(radius * 0.92, -radius * 0.78)
    context.stroke()
    context.fillStyle = outline
    context.beginPath()
    context.arc(radius * 0.25, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.arc(radius * 0.6, -radius * 0.7, radius * 0.1, 0, Math.PI * 2)
    context.fill()

    // Front arm and bow.
    context.strokeStyle = outline
    context.beginPath()
    context.moveTo(radius * 0.3, radius * 0.35)
    context.lineTo(handX, handY)
    context.stroke()

    context.strokeStyle = '#725238'
    context.lineWidth = Math.max(1.5, 2 * scale)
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

    if (strike > radius * 0.8) {
      context.strokeStyle = '#d8e2ed'
      context.lineWidth = Math.max(1, scale)
      context.beginPath()
      context.moveTo(handX + radius * 0.12, radius * 0.7)
      context.lineTo(handX + radius * 0.8, radius * 0.7)
      context.stroke()
    }

    context.restore()
  }
}
