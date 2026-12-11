import type { BattlefieldSize } from './types'

export type ArcherTowerStatus = 'available' | 'purchased' | 'destroyed'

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
    const scale = Math.min(1, size.width / 900, size.height / 560)
    const left = Math.max(18, size.width * 0.035)
    const groundY = size.height * 0.77
    return {
      x: left + 78 * scale,
      y: groundY - 190 * scale - 30 * scale,
    }
  }

  draw(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    if (!this.alive && this.destructionTimer > 0.7) return

    const scale = Math.min(1, size.width / 900, size.height / 560)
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

    const bowPull = this.alive
      ? Math.sin(Math.min(1, this.animationTime / 0.28) * Math.PI) * 8 * scale
      : 0
    context.beginPath()
    context.arc(0, -platformHeight * 0.95, 9 * scale, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.beginPath()
    context.moveTo(0, -platformHeight * 0.7)
    context.lineTo(0, platformHeight * 0.1)
    context.moveTo(0, -platformHeight * 0.45)
    context.lineTo(-13 * scale, platformHeight * 0.02)
    context.moveTo(0, -platformHeight * 0.45)
    context.lineTo(16 * scale + bowPull, -platformHeight * 0.1)
    context.stroke()

    context.beginPath()
    context.moveTo(16 * scale + bowPull, -platformHeight * 0.65)
    context.quadraticCurveTo(
      28 * scale + bowPull,
      -platformHeight * 0.1,
      16 * scale + bowPull,
      platformHeight * 0.42,
    )
    context.moveTo(16 * scale + bowPull, -platformHeight * 0.65)
    context.lineTo(16 * scale + bowPull, platformHeight * 0.42)
    context.stroke()

    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(-3 * scale, -platformHeight * 1.02, 2 * scale, 0, Math.PI * 2)
    context.arc(3 * scale, -platformHeight * 1.02, 2 * scale, 0, Math.PI * 2)
    context.fill()

    if (this.alive) {
      const barWidth = 74 * scale
      const barHeight = 6 * scale
      context.fillStyle = '#d7c9b5'
      context.fillRect(-barWidth / 2, -platformHeight * 1.7, barWidth, barHeight)
      context.fillStyle =
        this.health / this.maxHealth > 0.35 ? '#28688a' : '#b44832'
      context.fillRect(
        -barWidth / 2,
        -platformHeight * 1.7,
        barWidth * (this.health / this.maxHealth),
        barHeight,
      )
      context.strokeStyle = '#25221f'
      context.lineWidth = 1
      context.strokeRect(
        -barWidth / 2,
        -platformHeight * 1.7,
        barWidth,
        barHeight,
      )
    }

    context.restore()
  }
}
