
import type { Tool } from '../game/types'

type GameToolbarProps = {
  tool: Tool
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
  towerStatus: 'available' | 'purchased' | 'destroyed'
  coins: number
  onToolChange: (tool: Tool) => void
  onUndo: () => void
  onClear: () => void
  onPauseToggle: () => void
  onMuteToggle: () => void
  onStartWar: () => void
  onPurchaseTower: () => void
  onOpenArmy: () => void
}

type ToolButtonProps = {
  label: string
  icon: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
}

function ToolButton({
  label,
  icon,
  active = false,
  disabled = false,
  onClick,
}: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool-button${active ? ' is-active' : ''}`}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="tool-icon" aria-hidden="true">
        {icon}
      </span>
      <span>{label}</span>
    </button>
  )
}

export function GameToolbar({
  tool,
  isPaused,
  isMuted,
  isWarStarted,
  warStatus,
  canUndo,
  canClear,
  towerStatus,
  coins,
  onToolChange,
  onUndo,
  onClear,
  onPauseToggle,
  onMuteToggle,
  onStartWar,
  onPurchaseTower,
  onOpenArmy,
}: GameToolbarProps) {
  return (
    <nav className="game-toolbar" aria-label="Battlefield tools">
      <div className="toolbar-group">
        <span className="toolbar-title">Draw</span>

        <ToolButton
          label="Pencil"
          icon="✎"
          active={tool === 'pencil'}
          onClick={() => onToolChange('pencil')}
        />

        <ToolButton
          label={
            towerStatus !== 'purchased'
              ? 'Tower · 200'
              : 'Tower · Ready'
          }
          icon="⌂"
          active={towerStatus === 'purchased'}
          disabled={
            towerStatus === 'purchased' || coins < 200
          }
          onClick={onPurchaseTower}
        />

        <ToolButton
          label="Eraser"
          icon="◫"
          active={tool === 'eraser'}
          onClick={() => onToolChange('eraser')}
        />

        <ToolButton
          label="Army"
          icon="⚔"
          onClick={onOpenArmy}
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
    </nav>
  )
}
