import type { BattlefieldSize } from './types'

export class Base {
  private animationTime = 0
  private hitTimer = 0

  update(deltaSeconds: number): void {
    this.animationTime += deltaSeconds
    this.hitTimer = Math.max(0, this.hitTimer - deltaSeconds)
  }

  hit(): void {
    this.hitTimer = 0.28
  }

  draw(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
    health: number,
    maxHealth: number,
  ): void {
    const scale = Math.min(1, size.width / 900, size.height / 560)
    const baseWidth = 150 * scale
    const baseHeight = 190 * scale
    const left = Math.max(18, size.width * 0.035)
    const groundY = size.height * 0.77
    const top = groundY - baseHeight
    const sway = Math.sin(this.animationTime * 1.35) * 1.2 * scale
    const hitShake =
      this.hitTimer > 0
        ? Math.sin(this.hitTimer * 85) * 3 * scale * (this.hitTimer / 0.28)
        : 0

    context.save()
    context.translate(sway + hitShake, 0)
    context.strokeStyle = '#25221f'
    context.fillStyle = '#f3ead4'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    context.beginPath()
    context.moveTo(left, groundY)
    context.lineTo(left + 18 * scale, top + 56 * scale)
    context.lineTo(left + 18 * scale, top + 16 * scale)
    context.lineTo(left + 42 * scale, top + 16 * scale)
    context.lineTo(left + 42 * scale, top)
    context.lineTo(left + 68 * scale, top + 16 * scale)
    context.lineTo(left + 94 * scale, top + 16 * scale)
    context.lineTo(left + 94 * scale, top)
    context.lineTo(left + 118 * scale, top + 16 * scale)
    context.lineTo(left + 138 * scale, top + 16 * scale)
    context.lineTo(left + 138 * scale, top + 56 * scale)
    context.lineTo(left + baseWidth, groundY)
    context.closePath()
    context.fill()
    context.stroke()

    context.beginPath()
    context.moveTo(left + 18 * scale, top + 56 * scale)
    context.lineTo(left + 138 * scale, top + 56 * scale)
    context.moveTo(left + 48 * scale, groundY)
    context.lineTo(left + 48 * scale, top + 88 * scale)
    context.lineTo(left + 108 * scale, top + 88 * scale)
    context.lineTo(left + 108 * scale, groundY)
    context.moveTo(left + 78 * scale, top + 88 * scale)
    context.lineTo(left + 78 * scale, groundY)
    context.stroke()

    context.beginPath()
    context.arc(left + 78 * scale, top + 69 * scale, 8 * scale, Math.PI, 0)
    context.lineTo(left + 86 * scale, top + 88 * scale)
    context.lineTo(left + 70 * scale, top + 88 * scale)
    context.closePath()
    context.stroke()

    context.lineWidth = Math.max(1, 1.5 * scale)
    context.beginPath()
    context.moveTo(left + 24 * scale, top + 68 * scale)
    context.lineTo(left + 42 * scale, top + 65 * scale)
    context.moveTo(left + 116 * scale, top + 68 * scale)
    context.lineTo(left + 132 * scale, top + 65 * scale)
    context.stroke()

    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(left + 78 * scale, top + 69 * scale, 2.4 * scale, 0, Math.PI * 2)
    context.fill()

    const barWidth = 116 * scale
    const barHeight = 8 * scale
    const barX = left + (baseWidth - barWidth) / 2
    const barY = top - 45 * scale
    context.fillStyle = '#d7c9b5'
    context.fillRect(barX, barY, barWidth, barHeight)
    context.fillStyle =
      health / maxHealth > 0.35 ? '#28688a' : '#b44832'
    context.fillRect(
      barX,
      barY,
      barWidth * Math.max(0, health / maxHealth),
      barHeight,
    )
    context.strokeStyle = '#25221f'
    context.lineWidth = Math.max(1, 1.5 * scale)
    context.strokeRect(barX, barY, barWidth, barHeight)

    context.strokeStyle = '#b44832'
    context.lineWidth = Math.max(1, 1.5 * scale)
    context.beginPath()
    context.moveTo(left + 78 * scale, top)
    context.lineTo(left + 78 * scale, top - 28 * scale)
    context.quadraticCurveTo(
      left + 92 * scale,
      top - 24 * scale,
      left + 104 * scale,
      top - 31 * scale,
    )
    context.lineTo(left + 78 * scale, top - 20 * scale)
    context.closePath()
    context.fillStyle = '#d86a45'
    context.fill()
    context.stroke()

    const smokePhase = (this.animationTime * 0.55) % 1
    context.globalAlpha = 0.28 * (1 - smokePhase)
    context.fillStyle = '#6e665b'
    context.beginPath()
    context.arc(
      left + 124 * scale,
      top - 18 * scale - smokePhase * 26 * scale,
      (4 + smokePhase * 5) * scale,
      0,
      Math.PI * 2,
    )
    context.fill()

    if (this.hitTimer > 0) {
      context.globalAlpha = this.hitTimer / 0.28
      context.strokeStyle = '#b44832'
      context.lineWidth = 3 * scale
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2
        context.beginPath()
        context.moveTo(
          left + 78 * scale + Math.cos(angle) * 18 * scale,
          top + 80 * scale + Math.sin(angle) * 18 * scale,
        )
        context.lineTo(
          left + 78 * scale + Math.cos(angle) * 34 * scale,
          top + 80 * scale + Math.sin(angle) * 34 * scale,
        )
        context.stroke()
      }
    }

    context.restore()
  }
}
