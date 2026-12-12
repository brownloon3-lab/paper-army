import { SOLDIER_CONFIG } from '../game/soldierConfig'
import { SOLDIER_OPTIONS } from '../game/soldierCatalog'
import { ARCHER_TOWER_PRICE, type ArcherTowerStatus } from '../game/ArcherTower'
import { SoldierIllustration } from './SoldierIllustration'
import type { SoldierType } from '../game/types'

type SoldierSelectionToolbarProps = {
  selected: SoldierType
  ink: number
  coins: number
  cooldownSeconds: number
  unlockedSoldiers: SoldierType[]
  towerStatus: ArcherTowerStatus
  onSelect: (type: SoldierType) => void
  onPurchase: (type: SoldierType) => void
  onPurchaseTower: () => void
}

export function SoldierSelectionToolbar({
  selected,
  ink,
  coins,
  cooldownSeconds,
  unlockedSoldiers,
  towerStatus,
  onSelect,
  onPurchase,
  onPurchaseTower,
}: SoldierSelectionToolbarProps) {
  return (
    <section
      className="soldier-selection"
      aria-label="Select a soldier drawing"
    >
      <div className="selection-heading">
        <span>Army Desk</span>
        <strong>{coins} coins · {ink} ink</strong>
      </div>
      <div className="soldier-options">
        <button
          type="button"
          className={`soldier-option tower-option${towerStatus === 'active' ? ' is-selected' : ''}`}
          aria-pressed={towerStatus === 'active'}
          disabled={towerStatus === 'active' || coins < ARCHER_TOWER_PRICE}
          onClick={onPurchaseTower}
        >
          <span className="tower-preview" aria-hidden="true">
            ⌂
          </span>
          <span className="soldier-option-copy">
            <strong>Archer Tower</strong>
            <span>
              {towerStatus === 'active'
                ? 'Active in the battlefield'
                : towerStatus === 'destroyed'
                  ? 'Destroyed · rebuild'
                  : 'Automatic defense'}
            </span>
          </span>
          <span className="soldier-gesture" aria-hidden="true">
            ↟
          </span>
          <span className="soldier-cost">
            {towerStatus === 'active'
              ? 'Active'
              : `${ARCHER_TOWER_PRICE} coins`}
          </span>
        </button>
        {SOLDIER_OPTIONS.map((option) => {
          const cost = SOLDIER_CONFIG[option.type].inkCost
          const purchasePrice = SOLDIER_CONFIG[option.type].purchasePrice
          const unlocked = unlockedSoldiers.includes(option.type)
          const unavailable =
            (unlocked &&
              (ink < cost ||
                (selected === option.type && cooldownSeconds > 0))) ||
            (!unlocked && coins < purchasePrice)
          return (
            <button
              key={option.type}
              type="button"
              className={`soldier-option${selected === option.type ? ' is-selected' : ''}`}
              aria-pressed={selected === option.type}
              disabled={unavailable}
              onClick={() =>
                unlocked ? onSelect(option.type) : onPurchase(option.type)
              }
            >
              <SoldierIllustration type={option.type} />
              <span className="soldier-option-copy">
                <strong>{option.name}</strong>
                <span>{option.weapon}</span>
                <span className="soldier-description">
                  {SOLDIER_CONFIG[option.type].description}
                </span>
              </span>
              <span className="soldier-gesture" aria-label={`Draw ${option.gesture}`}>
                {option.gesture}
              </span>
              <span className="soldier-cost">
                {unlocked ? `${cost} ink` : `${purchasePrice} coins`}
              </span>
              {!unlocked && (
                <span className="soldier-lock" aria-hidden="true">
                  🔒
                </span>
              )}
              {selected === option.type && cooldownSeconds > 0 && (
                <span
                  className="soldier-cooldown"
                  style={{
                    '--cooldown-progress': `${Math.min(
                      1,
                      cooldownSeconds /
                        SOLDIER_CONFIG[option.type].cooldown,
                    ) * 100}%`,
                  } as React.CSSProperties}
                >
                  {cooldownSeconds.toFixed(1)}s
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
