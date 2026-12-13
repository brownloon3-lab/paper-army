import { useEffect, useRef } from 'react'
import { Soldier } from '../game/Soldier'
import type { SoldierType } from '../game/types'

type SoldierIllustrationProps = {
  type: SoldierType
  className?: string
}

export function SoldierIllustration({
  type,
  className = 'soldier-preview',
}: SoldierIllustrationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    context.clearRect(0, 0, canvas.width, canvas.height)
    const soldier = new Soldier(type, 42, 52)
    soldier.spawnProgress = 1
    soldier.draw(context, { width: 900, height: 560 })
  }, [type])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      width={120}
      height={120}
      aria-hidden="true"
    />
  )
}
