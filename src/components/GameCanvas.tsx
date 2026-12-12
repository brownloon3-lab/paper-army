import { useEffect, useRef } from 'react'
import { GameEngine } from '../game/GameEngine'
import type {
  DrawingFeedback,
  CoinReward,
  InkReward,
  Point,
  Tool,
  GameState,
} from '../game/types'

type GameCanvasProps = {
  tool: Tool
  isPaused: boolean
  isWarStarted: boolean
  warStatus: GameState
  onEngineReady: (engine: GameEngine) => void
  onWarUpdate: (snapshot: import('../game/types').WarSnapshot) => void
  onDrawingFeedback: (feedback: DrawingFeedback) => void
  onCoinReward: (reward: CoinReward) => void
  onInkReward: (reward: InkReward) => void
  onDrawingChange: (hasDrawings: boolean) => void
}

export function GameCanvas({
  tool,
  isPaused,
  isWarStarted,
  warStatus,
  onEngineReady,
  onWarUpdate,
  onDrawingFeedback,
  onCoinReward,
  onInkReward,
  onDrawingChange,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const activePointerRef = useRef<number | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const engine = new GameEngine(
      canvas,
      onWarUpdate,
      onDrawingFeedback,
      onCoinReward,
      onInkReward,
    )
    engineRef.current = engine
    onEngineReady(engine)
    engine.resize()

    const handleResize = () => engine.resize()
    const resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(canvas.parentElement ?? canvas)
    window.addEventListener('resize', handleResize)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
      engine.dispose()
      engineRef.current = null
    }
  }, [
    onEngineReady,
    onCoinReward,
    onDrawingFeedback,
    onInkReward,
    onWarUpdate,
  ])

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPaused || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    activePointerRef.current = event.pointerId
    engineRef.current?.startStroke(getPoint(event), tool)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerRef.current !== event.pointerId) return
    event.preventDefault()
    engineRef.current?.extendStroke(getPoint(event))
  }

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerRef.current !== event.pointerId) return
    activePointerRef.current = null
    if (engineRef.current?.finishStroke()) {
      onDrawingChange(true)
    }
  }

  return (
    <div className="canvas-shell">
      <canvas
        ref={canvasRef}
        className={`battlefield-canvas tool-${tool}${isPaused ? ' is-paused' : ''}`}
        aria-label="Paper battlefield drawing canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      />
      <div className="zone-label zone-base" aria-hidden="true">
        <span>Base</span>
      </div>
      <div className="zone-label zone-defense" aria-hidden="true">
        <span>Defense Line</span>
      </div>
      <div className="zone-label zone-enemy" aria-hidden="true">
        <span>Enemy Field</span>
      </div>
      {isWarStarted && (
        <div className="war-status" role="status" aria-live="polite">
          <span aria-hidden="true">⚔</span>
          {warStatus === 'wave-active' ||
          warStatus === 'boss-battle' ||
          warStatus === 'preparation'
            ? 'War started'
            : warStatus === 'victory'
              ? 'Victory!'
              : 'Base defeated'}
        </div>
      )}
      {isWarStarted && (
        <div className="drawing-help" aria-hidden="true">
          Draw any unlocked soldier gesture
        </div>
      )}
      {isPaused && (
        <div className="pause-overlay" role="status">
          <strong>Paused</strong>
          <span>The battlefield is resting</span>
        </div>
      )}
    </div>
  )
}
