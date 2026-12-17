import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GameEngine } from '../game/GameEngine'
import type {
  DrawingFeedback,
  CoinReward,
  InkReward,
  Point,
  Tool,
  GameState,
} from '../game/types'
import { BATTLEFIELD_WORLD_SIZE } from '../game/types'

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
  const minZoom = 1
  const maxZoom = 2.5
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const displaySizeRef = useRef(BATTLEFIELD_WORLD_SIZE)
  const wasScrollableRef = useRef(false)
  const centerScrollOnLayoutRef = useRef(false)
  const activePointerRef = useRef<number | null>(null)
  const panPointerRef = useRef<{
    pointerId: number
    clientX: number
    clientY: number
    panX: number
    panY: number
  } | null>(null)
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 })
  const [displaySize, setDisplaySize] = useState(BATTLEFIELD_WORLD_SIZE)
  const [isHorizontallyScrollable, setIsHorizontallyScrollable] =
    useState(false)
  const viewRef = useRef(view)

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !isHorizontallyScrollable) return
    if (!centerScrollOnLayoutRef.current) return

    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2
    centerScrollOnLayoutRef.current = false
  }, [displaySize, isHorizontallyScrollable])

  const updateView = (nextView: typeof view) => {
    viewRef.current = nextView
    setView(nextView)
  }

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

    const viewport = viewportRef.current
    const handleResize = () => {
      engine.resize()
      if (!viewport) return

      const { width, height } = BATTLEFIELD_WORLD_SIZE
      const portrait = window.matchMedia('(orientation: portrait)').matches
      const scale = portrait
        ? Math.min(1, viewport.clientHeight / height)
        : Math.min(viewport.clientWidth / width, viewport.clientHeight / height)
      const nextSize = {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
      }

      if (
        nextSize.width !== displaySizeRef.current.width ||
        nextSize.height !== displaySizeRef.current.height
      ) {
        displaySizeRef.current = nextSize
        setDisplaySize(nextSize)
      }

      const canScroll = nextSize.width > viewport.clientWidth + 1
      setIsHorizontallyScrollable(canScroll)
      if (canScroll && !wasScrollableRef.current) {
        centerScrollOnLayoutRef.current = true
      }
      wasScrollableRef.current = canScroll
    }

    const resizeObserver = new ResizeObserver(handleResize)
    if (viewport) resizeObserver.observe(viewport)
    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
    window.visualViewport?.addEventListener('resize', handleResize)
    handleResize()

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
      window.visualViewport?.removeEventListener('resize', handleResize)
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
    const bounds = shellRef.current?.getBoundingClientRect()
    if (!bounds) return { x: 0, y: 0 }
    const currentView = viewRef.current
    return {
      x:
        ((event.clientX -
          bounds.left -
          bounds.width / 2 -
          currentView.panX) /
          currentView.zoom +
          bounds.width / 2) *
        (BATTLEFIELD_WORLD_SIZE.width / bounds.width),
      y:
        ((event.clientY -
          bounds.top -
          bounds.height / 2 -
          currentView.panY) /
          currentView.zoom +
          bounds.height / 2) *
        (BATTLEFIELD_WORLD_SIZE.height / bounds.height),
    }
  }

  const clampPan = (panX: number, panY: number, zoom: number) => {
    const bounds = shellRef.current?.getBoundingClientRect()
    if (!bounds) return { panX, panY }
    return {
      panX: Math.max(
        -((zoom - 1) * bounds.width) / 2,
        Math.min(((zoom - 1) * bounds.width) / 2, panX),
      ),
      panY: Math.max(
        -((zoom - 1) * bounds.height) / 2,
        Math.min(((zoom - 1) * bounds.height) / 2, panY),
      ),
    }
  }

  const zoomAt = (clientX: number, clientY: number, zoom: number) => {
    const bounds = shellRef.current?.getBoundingClientRect()
    if (!bounds) return
    const currentView = viewRef.current
    const nextZoom = Math.max(minZoom, Math.min(maxZoom, zoom))
    const offsetX = clientX - bounds.left - bounds.width / 2
    const offsetY = clientY - bounds.top - bounds.height / 2
    const panX =
      offsetX - ((offsetX - currentView.panX) * nextZoom) / currentView.zoom
    const panY =
      offsetY - ((offsetY - currentView.panY) * nextZoom) / currentView.zoom
    updateView({
      zoom: nextZoom,
      ...clampPan(panX, panY, nextZoom),
    })
  }

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    const factor = Math.exp(-event.deltaY * 0.001)
    zoomAt(event.clientX, event.clientY, viewRef.current.zoom * factor)
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2 || event.button === 1) {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      const currentView = viewRef.current
      panPointerRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        panX: currentView.panX,
        panY: currentView.panY,
      }
      return
    }
    if (isPaused || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    activePointerRef.current = event.pointerId
    engineRef.current?.startStroke(getPoint(event), tool)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const panPointer = panPointerRef.current
    if (panPointer?.pointerId === event.pointerId) {
      event.preventDefault()
      const pan = clampPan(
        panPointer.panX + event.clientX - panPointer.clientX,
        panPointer.panY + event.clientY - panPointer.clientY,
        viewRef.current.zoom,
      )
      updateView({ ...viewRef.current, ...pan })
      return
    }
    if (activePointerRef.current !== event.pointerId) return
    event.preventDefault()
    engineRef.current?.extendStroke(getPoint(event))
  }

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (panPointerRef.current?.pointerId === event.pointerId) {
      panPointerRef.current = null
      return
    }
    if (activePointerRef.current !== event.pointerId) return
    activePointerRef.current = null
    if (engineRef.current?.finishStroke()) {
      onDrawingChange(true)
    }
  }

  return (
    <div
      ref={viewportRef}
      className={`canvas-viewport${isHorizontallyScrollable ? ' is-scrollable' : ''}`}
      role="region"
      aria-label="Scrollable battlefield"
      tabIndex={0}
    >
      <div
        ref={shellRef}
        className="canvas-shell"
        style={{ width: displaySize.width, height: displaySize.height }}
        onWheel={handleWheel}
        onContextMenu={(event) => event.preventDefault()}
      >
        <canvas
          ref={canvasRef}
          className={`battlefield-canvas tool-${tool}${isPaused ? ' is-paused' : ''}`}
          style={{
            transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
          }}
          aria-label="Paper battlefield drawing canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        />
      {/* <div className="battlefield-zoom" aria-label="Battlefield zoom controls">
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={view.zoom <= minZoom}
          onClick={() => zoomAtCenter(view.zoom - 0.2)}
        >
          −
        </button>
        <span aria-live="polite">{Math.round(view.zoom * 100)}%</span>
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={view.zoom >= maxZoom}
          onClick={() => zoomAtCenter(view.zoom + 0.2)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Reset battlefield zoom"
          title="Reset zoom"
          disabled={view.zoom === minZoom && view.panX === 0 && view.panY === 0}
          onClick={() => updateView({ zoom: 1, panX: 0, panY: 0 })}
        >
          Reset
        </button>
      </div>
      <div className="battlefield-zoom-hint" aria-hidden="true">
        Scroll to zoom · Right-drag to pan
      </div> */}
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
      {isHorizontallyScrollable && (
        <div className="battlefield-scroll-hint">
          <span aria-hidden="true">‹</span>
          Swipe here to explore
          <span aria-hidden="true">›</span>
        </div>
      )}
      </div>
    </div>
  )
}
