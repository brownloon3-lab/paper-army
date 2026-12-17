
import type { BattlefieldSize } from './types'
import {
  CAMP_BASE_SCALE,
  CAMP_BOUNDARY_X_RATIO,
  CampEnvironment,
} from './CampEnvironment'

export class Base {
  private animationTime = 0
  private hitTimer = 0
  shotPulse = 0
  regenerationPulse = 0
  shotTimer = 0
  regenerationTimer = 0
  private readonly camp = new CampEnvironment()

  update(
    deltaSeconds: number,
    size: BattlefieldSize,
    warActive: boolean,
  ): void {
    this.animationTime += deltaSeconds
    this.hitTimer = Math.max(0, this.hitTimer - deltaSeconds)
    this.shotPulse = Math.max(0, this.shotPulse - deltaSeconds)
    this.regenerationPulse = Math.max(0, this.regenerationPulse - deltaSeconds)
    this.shotTimer += deltaSeconds
    this.regenerationTimer += deltaSeconds
    this.camp.update(deltaSeconds, size, warActive)
    
  }

  resetCamp(size: BattlefieldSize): void {
    this.camp.reset(size)
  }

  drawEnvironment(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    this.camp.drawBackground(context, size)
  }

  drawPeople(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    this.camp.drawPeople(context, size)
  }

  drawForeground(context: CanvasRenderingContext2D, size: BattlefieldSize): void {
    this.camp.drawForeground(context, size)
  }

  getCampGateRoute(size: BattlefieldSize): Array<{ x: number; y: number }> {
    return this.camp.getGateRoute(size)
  }

  hit(): void {
    this.hitTimer = 0.28
    this.regenerationTimer = 0
  }

  shoot(): void {
    this.shotPulse = 0.32
    this.shotTimer = 0
  }

  regenerate(): void {
    this.regenerationPulse = 0.35
  }

  getDefenseOrigin(size: BattlefieldSize): { x: number; y: number } {
    const scale = Math.min(size.width / 900, size.height / 560)
    const groundY = size.height * 0.77
    const baseWidth = 170 * scale * CAMP_BASE_SCALE
    const baseLeft =
      (size.width * CAMP_BOUNDARY_X_RATIO - baseWidth) / 2
    return {
      x: baseLeft + 155 * scale * CAMP_BASE_SCALE,
      y: groundY - 114 * scale * CAMP_BASE_SCALE,
    }
  }

  draw(
    context: CanvasRenderingContext2D,
    size: BattlefieldSize,
    health: number,
    maxHealth: number,
  ): void {
    const scale = Math.min(size.width / 900, size.height / 560)

    const baseWidth = 170 * scale
    const baseHeight = 190 * scale

    const left = Math.max(18 * scale, size.width * 0.035)
    const wallX = size.width * CAMP_BOUNDARY_X_RATIO
    const centeredLeft =
      (wallX - baseWidth * CAMP_BASE_SCALE) / 2
    const groundY = size.height * 0.66
    const top = groundY - baseHeight

    const hp = maxHealth > 0
      ? Math.max(0, Math.min(1, health / maxHealth))
      : 0

    const damaged = hp <= 0.7
    const critical = hp <= 0.3

    const sway =
      Math.sin(this.animationTime * 1.35) * 0.6 * scale

    const hitShake =
      this.hitTimer > 0
        ? Math.sin(this.hitTimer * 85) *
          3 * scale *
          (this.hitTimer / 0.28)
        : 0

    context.save()

    context.translate(sway + hitShake, 0)
    context.translate(
      centeredLeft - left * CAMP_BASE_SCALE,
      groundY * (1 - CAMP_BASE_SCALE),
    )
    context.scale(CAMP_BASE_SCALE, CAMP_BASE_SCALE)

    context.strokeStyle = '#25221f'
    context.fillStyle = '#f3ead4'
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    // =================================
    // 1. FOUNDATION
    // =================================

    context.beginPath()
    context.moveTo(left - 8 * scale, groundY)
    context.lineTo(left + 178 * scale, groundY)
    context.lineTo(left + 168 * scale, groundY - 13 * scale)
    context.lineTo(left + 4 * scale, groundY - 13 * scale)
    context.closePath()

    context.fillStyle = '#ded1b9'
    context.fill()
    context.stroke()

    // Foundation brick details
    context.lineWidth = 1.2 * scale

    context.beginPath()
    context.moveTo(left + 10 * scale, groundY - 7 * scale)
    context.lineTo(left + 54 * scale, groundY - 7 * scale)

    context.moveTo(left + 85 * scale, groundY - 7 * scale)
    context.lineTo(left + 160 * scale, groundY - 7 * scale)

    context.moveTo(left + 45 * scale, groundY - 13 * scale)
    context.lineTo(left + 45 * scale, groundY)

    context.moveTo(left + 120 * scale, groundY - 13 * scale)
    context.lineTo(left + 120 * scale, groundY)

    context.stroke()

    // =================================
    // 2. MAIN FORTRESS BODY
    // =================================

    context.beginPath()

    context.moveTo(left + 8 * scale, groundY - 13 * scale)

    context.lineTo(left + 23 * scale, top + 58 * scale)

    context.lineTo(left + 23 * scale, top + 20 * scale)

    // Left battlement
    context.lineTo(left + 43 * scale, top + 20 * scale)
    context.lineTo(left + 43 * scale, top + 5 * scale)
    context.lineTo(left + 65 * scale, top + 20 * scale)

    // Middle battlement
    context.lineTo(left + 91 * scale, top + 20 * scale)
    context.lineTo(left + 91 * scale, top + 5 * scale)
    context.lineTo(left + 113 * scale, top + 20 * scale)

    // Right battlement
    context.lineTo(left + 135 * scale, top + 20 * scale)
    context.lineTo(left + 135 * scale, top + 5 * scale)
    context.lineTo(left + 157 * scale, top + 20 * scale)

    context.lineTo(left + 157 * scale, top + 58 * scale)

    context.lineTo(left + 172 * scale, groundY - 13 * scale)

    context.closePath()

    context.fillStyle = critical ? '#d7c5ad' : '#f3ead4'
    context.fill()
    context.stroke()

    // =================================
    // 3. TOP DEFENSIVE WALL
    // =================================

    context.beginPath()

    context.moveTo(left + 23 * scale, top + 58 * scale)
    context.lineTo(left + 157 * scale, top + 58 * scale)

    context.lineTo(left + 157 * scale, top + 72 * scale)
    context.lineTo(left + 23 * scale, top + 72 * scale)

    context.closePath()

    context.fillStyle = '#e5d8c0'
    context.fill()
    context.stroke()

    // Wall separation line
    context.beginPath()
    context.moveTo(left + 23 * scale, top + 72 * scale)
    context.lineTo(left + 157 * scale, top + 72 * scale)
    context.stroke()

    // =================================
    // 4. STONE DETAILS
    // =================================

    context.lineWidth = 1.2 * scale
    context.strokeStyle = '#71685a'

    context.beginPath()

    context.moveTo(left + 34 * scale, top + 83 * scale)
    context.lineTo(left + 54 * scale, top + 80 * scale)

    context.moveTo(left + 125 * scale, top + 82 * scale)
    context.lineTo(left + 145 * scale, top + 79 * scale)

    context.moveTo(left + 28 * scale, top + 115 * scale)
    context.lineTo(left + 45 * scale, top + 113 * scale)

    context.moveTo(left + 142 * scale, top + 116 * scale)
    context.lineTo(left + 155 * scale, top + 114 * scale)

    context.moveTo(left + 30 * scale, top + 145 * scale)
    context.lineTo(left + 49 * scale, top + 143 * scale)

    context.moveTo(left + 126 * scale, top + 146 * scale)
    context.lineTo(left + 148 * scale, top + 143 * scale)

    context.stroke()

    // =================================
    // 5. SIDE WINDOWS
    // =================================

    context.strokeStyle = '#25221f'
    context.lineWidth = 2 * scale

    const drawWindow = (x: number) => {
      context.beginPath()
      context.moveTo(x - 5 * scale, top + 105 * scale)
      context.lineTo(x - 5 * scale, top + 91 * scale)

      context.quadraticCurveTo(
        x,
        top + 82 * scale,
        x + 5 * scale,
        top + 91 * scale,
      )

      context.lineTo(x + 5 * scale, top + 105 * scale)
      context.stroke()

      context.beginPath()
      context.moveTo(x, top + 91 * scale)
      context.lineTo(x, top + 103 * scale)
      context.stroke()
    }

    drawWindow(left + 40 * scale)
    drawWindow(left + 140 * scale)

    // =================================
    // 6. MAIN GATE
    // =================================

    const gateLeft = left + 57 * scale
    const gateRight = left + 113 * scale
    const gateTop = top + 112 * scale

    context.beginPath()

    context.moveTo(gateLeft, groundY)
    context.lineTo(gateLeft, gateTop + 17 * scale)

    context.quadraticCurveTo(
      gateLeft,
      gateTop - 3 * scale,
      left + 85 * scale,
      gateTop - 3 * scale,
    )

    context.quadraticCurveTo(
      gateRight,
      gateTop - 3 * scale,
      gateRight,
      gateTop + 17 * scale,
    )

    context.lineTo(gateRight, groundY)

    context.closePath()

    context.fillStyle = '#dfceb0'
    context.fill()
    context.stroke()

    // Wooden gate middle line
    context.lineWidth = 1.6 * scale

    context.beginPath()
    context.moveTo(left + 85 * scale, gateTop + 17 * scale)
    context.lineTo(left + 85 * scale, groundY)

    context.moveTo(gateLeft + 7 * scale, groundY - 20 * scale)
    context.lineTo(gateRight - 7 * scale, groundY - 20 * scale)

    context.stroke()

    // Gate handle
    context.fillStyle = '#28688a'
    context.beginPath()
    context.arc(
      left + 103 * scale,
      top + 153 * scale,
      2.5 * scale,
      0,
      Math.PI * 2,
    )
    context.fill()

    // =================================
    // 7. KINGDOM FLAG
    // =================================

    const flagX = left + 85 * scale
    const flagY = top + 5 * scale

    context.strokeStyle = '#25221f'
    context.lineWidth = 1.5 * scale

    context.beginPath()
    context.moveTo(flagX, flagY)
    context.lineTo(flagX, top - 30 * scale)
    context.stroke()

    context.beginPath()

    context.moveTo(flagX, top - 30 * scale)

    context.quadraticCurveTo(
      flagX + 15 * scale,
      top - 25 * scale,
      flagX + 28 * scale,
      top - 32 * scale,
    )

    context.lineTo(flagX + 27 * scale, top - 14 * scale)

    context.quadraticCurveTo(
      flagX + 14 * scale,
      top - 18 * scale,
      flagX,
      top - 12 * scale,
    )

    context.closePath()

    context.fillStyle = '#2c73dd'
    context.fill()
    context.stroke()

    // =================================
    // 8. DAMAGE DETAILS
    // =================================

    if (damaged) {
      context.strokeStyle = '#8b5140'
      context.lineWidth = 1.8 * scale

      context.beginPath()

      context.moveTo(left + 132 * scale, top + 76 * scale)
      context.lineTo(left + 124 * scale, top + 91 * scale)
      context.lineTo(left + 132 * scale, top + 100 * scale)
      context.lineTo(left + 124 * scale, top + 113 * scale)

      context.stroke()
    }

    if (critical) {
      context.beginPath()

      context.moveTo(left + 43 * scale, top + 119 * scale)
      context.lineTo(left + 51 * scale, top + 130 * scale)
      context.lineTo(left + 43 * scale, top + 144 * scale)

      context.moveTo(left + 110 * scale, top + 126 * scale)
      context.lineTo(left + 102 * scale, top + 140 * scale)

      context.stroke()
    }

    // =================================
    // 9. HEALTH BAR
    // =================================

    const barWidth = 125 * scale
    const barHeight = 8 * scale
    const barX = left + (baseWidth - barWidth) / 2
    const barY = top - 48 * scale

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
    context.lineWidth = 1.5 * scale
    context.strokeRect(barX, barY, barWidth, barHeight)

    // =================================
    // 10. DAMAGE SMOKE
    // =================================

    if (damaged) {
      const smokePhase = (this.animationTime * 0.55) % 1

      context.globalAlpha = (critical ? 0.4 : 0.2) * (1 - smokePhase)

      context.fillStyle = '#71685a'

      context.beginPath()

      context.arc(
        left + 145 * scale,
        top + 35 * scale - smokePhase * 24 * scale,
        (4 + smokePhase * 5) * scale,
        0,
        Math.PI * 2,
      )

      context.fill()

      context.globalAlpha = 1
    }

    // =================================
    // 11. HIT EFFECT
    // =================================

    if (this.hitTimer > 0) {
      context.globalAlpha = this.hitTimer / 0.28

      context.strokeStyle = '#b44832'
      context.lineWidth = 2.5 * scale

      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2

        context.beginPath()

        context.moveTo(
          left + 85 * scale + Math.cos(angle) * 20 * scale,
          top + 100 * scale + Math.sin(angle) * 20 * scale,
        )

        context.lineTo(
          left + 85 * scale + Math.cos(angle) * 34 * scale,
          top + 100 * scale + Math.sin(angle) * 34 * scale,
        )

        context.stroke()
      }
    }

    if (this.regenerationPulse > 0) {
      context.save()
      context.globalAlpha = this.regenerationPulse / 0.35
      context.strokeStyle = '#4e9b63'
      context.lineWidth = Math.max(1.5, 2 * scale)
      const pulseRadius =
        55 * scale + (1 - this.regenerationPulse / 0.35) * 25 * scale
      context.beginPath()
      context.arc(left + 85 * scale, top + 105 * scale, pulseRadius, 0, Math.PI * 2)
      context.stroke()
      context.restore()
    }

    if (this.shotPulse > 0) {
      context.save()
      context.globalAlpha = this.shotPulse / 0.32
      context.strokeStyle = '#7252a5'
      context.fillStyle = '#7252a5'
      context.lineWidth = Math.max(1.5, 2 * scale)
      const origin = this.getDefenseOrigin(size)
      context.beginPath()
      context.moveTo(origin.x - 8 * scale, origin.y)
      context.lineTo(origin.x + 10 * scale, origin.y)
      context.moveTo(origin.x + 10 * scale, origin.y)
      context.lineTo(origin.x + 4 * scale, origin.y - 5 * scale)
      context.moveTo(origin.x + 10 * scale, origin.y)
      context.lineTo(origin.x + 4 * scale, origin.y + 5 * scale)
      context.stroke()
      context.restore()
    }

    context.restore()
  }
}
