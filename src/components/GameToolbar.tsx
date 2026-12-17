import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'

const SETTINGS_REVEAL_HOLD_MS = 5000

type GameToolbarProps = {
  isPaused: boolean
  isMuted: boolean
  isWarStarted: boolean
  warStatus:
    | 'menu'
    | 'preparation'
    | 'wave-active'
    | 'wave-completed'
    | 'boss-battle'
    | 'victory'
    | 'defeat'
    | 'paused'
  canUndo: boolean
  canClear: boolean
  onUndo: () => void
  onClear: () => void
  onPauseToggle: () => void
  onMuteToggle: () => void
  onStartWar: () => void
  onOpenArmy: () => void
  onOpenTutorial: () => void
  onOpenSettings: () => void
}

type ToolButtonProps = {
  label: string
  icon: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
} & Omit<ComponentPropsWithoutRef<'button'>, 'onClick' | 'disabled' | 'className'>

function ToolButton({
  label,
  icon,
  active = false,
  disabled = false,
  onClick,
  ...buttonProps
}: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool-button${active ? ' is-active' : ''}`}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      {...buttonProps}
    >
      <span className="tool-icon" aria-hidden="true">
        {icon}
      </span>
      <span>{label}</span>
    </button>
  )
}

export function GameToolbar({
  isPaused,
  isMuted,
  isWarStarted,
  warStatus,
  canUndo,
  canClear,
  onUndo,
  onClear,
  onPauseToggle,
  onMuteToggle,
  onStartWar,
  onOpenArmy,
  onOpenTutorial,
  onOpenSettings,
}: GameToolbarProps) {
  const [isSettingsVisible, setIsSettingsVisible] = useState(false)
  const holdTimerRef = useRef<number | null>(null)
  const didLongPressRef = useRef(false)

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const startHold = () => {
    clearHoldTimer()
    didLongPressRef.current = false
    holdTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true
      holdTimerRef.current = null
      setIsSettingsVisible(true)
    }, SETTINGS_REVEAL_HOLD_MS)
  }

  // Clean up if the toolbar unmounts mid-hold
  useEffect(() => clearHoldTimer, [])

  const handleGuideClick = () => {
    // The release after a long press fires a click; ignore it
    if (didLongPressRef.current) {
      didLongPressRef.current = false
      return
    }
    onOpenTutorial()
  }

  return (
    <nav className="game-toolbar" aria-label="Battlefield tools">
      <div className="toolbar-group">
        <span className="toolbar-title">Draw</span>

        <ToolButton
          label="Army"
          icon="⚔"
          onClick={onOpenArmy}
        />
        <ToolButton
          label="Drawing Guide"
          icon="?"
          onClick={handleGuideClick}
          onPointerDown={startHold}
          onPointerUp={clearHoldTimer}
          onPointerLeave={clearHoldTimer}
          onPointerCancel={clearHoldTimer}
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>

      <div className="toolbar-divider" />

      <div className="toolbar-group">
        <span className="toolbar-title">Edit</span>

        <ToolButton
          label="Undo"
          icon="↶"
          disabled={!canUndo}
          onClick={onUndo}
        />

        <ToolButton
          label="Clear"
          icon="×"
          disabled={!canClear}
          onClick={onClear}
        />
      </div>

      <div className="toolbar-divider toolbar-divider-last" />

      <ToolButton
        label={
          warStatus === 'victory'
            ? 'Victory'
            : warStatus === 'defeat'
              ? 'Defeated'
              : isWarStarted
                ? 'War Started'
                : 'Start War'
        }
        icon={isWarStarted ? '⚔' : '▶'}
        active={isWarStarted}
        disabled={isWarStarted}
        onClick={onStartWar}
      />

      <ToolButton
        label={isPaused ? 'Resume' : 'Pause'}
        icon={isPaused ? '▶' : 'Ⅱ'}
        active={isPaused}
        onClick={onPauseToggle}
      />

      <ToolButton
        label={isMuted ? 'Unmute' : 'Mute'}
        icon={isMuted ? '♪×' : '♪'}
        active={isMuted}
        onClick={onMuteToggle}
      />

      {isSettingsVisible && (
        <ToolButton
        
          label="Settings"
          icon="⚙"
          onClick={onOpenSettings}
        />
      )}
    </nav>
  )
}