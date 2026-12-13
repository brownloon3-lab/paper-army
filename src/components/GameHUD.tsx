type StatProps = {
  label: string
  value: string | number
  icon: string
}

type GameHUDProps = {
  baseHealth: number
  coins: number
  wave: number
  soldiers: number
  ink: number
  maxInk: number
  remainingEnemies: number
  enemiesDefeated: number
}

function Stat({ label, value, icon }: StatProps) {
  return (
    <div className="hud-stat">
      <span className="hud-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="hud-copy">
        <span className="hud-label">{label}</span>
        <strong>{value}</strong>
      </span>
    </div>
  )
}

export function GameHUD({
  baseHealth,
  coins,
  wave,
  soldiers,
  ink,
  maxInk,
  remainingEnemies,
  enemiesDefeated,
}: GameHUDProps) {
  return (
    <header className="game-hud" aria-label="Battlefield status">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          DTD
        </span>
        <span>
          <strong>Draw to Defnese</strong>
          <small>Battlefield No. 1</small>
        </span>
      </div>

      <div className="hud-stats">
        <Stat label="Base Health" value={`${Math.floor(baseHealth)} HP`} icon="♥" />
        <Stat label="Coins" value={coins} icon="●" />
        <Stat label="Wave" value={`${wave} / 10`} icon="≋" />
        <Stat label="Enemies" value={remainingEnemies} icon="⚔" />
        <Stat label="Soldiers" value={soldiers} icon="♟" />
        <Stat label="Ink" value={`${ink} / ${maxInk}`} icon="✎" />
        <Stat label="Defeated" value={enemiesDefeated} icon="✓" />
      </div>
    </header>
  )
}
