import { useEffect } from 'react'
import { SOLDIER_OPTIONS } from '../game/soldierCatalog'
import { SOLDIER_CONFIG } from '../game/soldierConfig'
import type { SoldierType } from '../game/types'
import { SoldierIllustration } from './SoldierIllustration'

type TutorialProps = {
  onClose: () => void
}

const GESTURES: Record<
  SoldierType,
  { name: string; path: string; start: { x: number; y: number } }
> = {
  swordsman: {
    name: 'Circle',
    path: 'M 50 14 C 70 14 86 30 86 50 C 86 70 70 86 50 86 C 30 86 14 70 14 50 C 14 30 30 14 50 14 Z',
    start: { x: 50, y: 14 },
  },
  archer: {
    name: 'V shape',
    path: 'M 17 20 L 50 80 L 83 20',
    start: { x: 17, y: 20 },
  },
  spearman: {
    name: 'Triangle',
    path: 'M 50 13 L 88 82 L 12 82 Z',
    start: { x: 50, y: 13 },
  },
  'shield-guard': {
    name: 'Square',
    path: 'M 20 20 L 80 20 L 80 80 L 20 80 Z',
    start: { x: 20, y: 20 },
  },
  berserker: {
    name: 'Lightning bolt',
    path: 'M 62 12 L 30 51 L 53 51 L 38 88 L 74 42 L 51 42',
    start: { x: 62, y: 12 },
  },
  commander: {
    name: 'Star',
    path: 'M 50 10 L 61 38 L 91 40 L 68 59 L 76 89 L 50 72 L 24 89 L 32 59 L 9 40 L 39 38 Z',
    start: { x: 50, y: 10 },
  },
  medic: {
    name: 'Diamond',
    path: 'M 50 12 L 86 50 L 50 88 L 14 50 Z',
    start: { x: 50, y: 12 },
  },
  engineer: {
    name: 'Plus sign',
    path: 'M 15 50 L 50 50 L 50 15 L 50 50 L 85 50 L 50 50 L 50 85',
    start: { x: 15, y: 50 },
  },
  'ink-farmer': {
    name: 'S curve',
    path: 'M 76 20 C 23 5 19 43 50 49 C 81 55 77 94 24 80',
    start: { x: 76, y: 20 },
  },
}

function GestureDiagram({
  type,
  name,
  path,
  start,
}: {
  type: SoldierType
  name: string
  path: string
  start: { x: number; y: number }
}) {
  return (
    <svg
      className="tutorial-gesture"
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${name} drawing gesture for ${type.replace('-', ' ')}`}
    >
      <path className="tutorial-gesture-path" d={path} />
      <circle
        className="tutorial-gesture-start"
        cx={start.x}
        cy={start.y}
        r="4"
      />
    </svg>
  )
}

export function Tutorial({ onClose }: TutorialProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="tutorial-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="tutorial-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
      >
        <header className="tutorial-header">
          <div>
            <span className="tutorial-eyebrow">FIELD GUIDE</span>
            <h2 id="tutorial-title">How to Draw Your Soldiers</h2>
            <p>
              Choose a soldier, then draw its shape in one continuous stroke
              with the pencil.
            </p>
          </div>
          <button
            type="button"
            className="tutorial-close"
            aria-label="Close drawing guide"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="tutorial-grid">
          {SOLDIER_OPTIONS.map((soldier) => {
            const gesture = GESTURES[soldier.type]
            const inkCost = SOLDIER_CONFIG[soldier.type].inkCost
            return (
              <article className="tutorial-card" key={soldier.type}>
                <div className="tutorial-soldier">
                  <SoldierIllustration
                    className="tutorial-soldier-canvas"
                    type={soldier.type}
                  />
                </div>
                <div className="tutorial-card-info">
                  <h3>{soldier.name}</h3>
                  <span>{gesture.name}</span>
                </div>
                <GestureDiagram
                  type={soldier.type}
                  name={gesture.name}
                  path={gesture.path}
                  start={gesture.start}
                />
                <div className="tutorial-card-footer">
                  <span className="tutorial-start-key">
                    <i aria-hidden="true" />
                    Start here
                  </span>
                  <span>{inkCost > 0 ? `${inkCost} ink` : 'Free'}</span>
                </div>
              </article>
            )
          })}
        </div>
        <p className="tutorial-note">
          For closed shapes, finish close to where you started. Draw large and
          clearly for the best recognition.
        </p>
      </section>
    </div>
  )
}