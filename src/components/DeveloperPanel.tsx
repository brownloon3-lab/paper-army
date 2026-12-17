import { useState } from 'react'
import type { DeveloperDebugOption, DeveloperSnapshot } from '../game/GameEngine'
import { GameEngine } from '../game/GameEngine'
import type { EnemyType, SoldierType } from '../game/types'

type DeveloperPanelProps = {
  engine: GameEngine
  snapshot: DeveloperSnapshot
  onClose: () => void
}

type PanelTab = 'Overview' | 'Soldiers' | 'Enemies' | 'Economy' | 'Base' | 'Debug'

const TABS: PanelTab[] = [
  'Overview',
  'Soldiers',
  'Enemies',
  'Economy',
  'Base',
  'Debug',
]
const SOLDIER_TYPES: SoldierType[] = [
  'swordsman',
  'archer',
  'spearman',
  'shield-guard',
  'berserker',
  'commander',
  'medic',
  'engineer',
  'ink-farmer',
]
const ENEMY_TYPES: EnemyType[] = [
  'swordsman',
  'clubman',
  'archer',
  'spearman',
  'knife-fighter',
  'fast-raider',
  'armored',
  'elite',
  'boss',
]
const DEBUG_OPTIONS: Array<{ key: DeveloperDebugOption; label: string }> = [
  { key: 'movementPaths', label: 'Movement paths' },
  { key: 'attackRanges', label: 'Attack ranges' },
  { key: 'detectionRanges', label: 'Detection ranges' },
  { key: 'targetLines', label: 'Target lines' },
  { key: 'formationPositions', label: 'Formation positions' },
  { key: 'collisionBounds', label: 'Collision boundaries' },
  { key: 'baseDetection', label: 'Base detection area' },
  { key: 'fenceBounds', label: 'Fence collision bounds' },
]

function label(value: string): string {
  return value.replaceAll('-', ' ')
}

function NumberField({
  label: fieldLabel,
  value,
  onChange,
  min = 0,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
}) {
  return (
    <label className="dev-field">
      <span>{fieldLabel}</span>
      <input
        type="number"
        min={min}
        value={value}
        onChange={(event) => {
          const next = Number(event.currentTarget.value)
          if (Number.isFinite(next)) onChange(next)
        }}
      />
    </label>
  )
}

function Toggle({
  checked,
  label: toggleLabel,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="dev-toggle">
      <span>{toggleLabel}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    </label>
  )
}

function DeveloperPanel({ engine, snapshot, onClose }: DeveloperPanelProps) {
  const [tab, setTab] = useState<PanelTab>('Overview')
  const [soldierType, setSoldierType] = useState<SoldierType>('swordsman')
  const [enemyType, setEnemyType] = useState<EnemyType>('swordsman')
  const [soldierCount, setSoldierCount] = useState(1)
  const [enemyCount, setEnemyCount] = useState(1)
  const [selectedSoldierId, setSelectedSoldierId] = useState<number | null>(null)
  const [selectedEnemyId, setSelectedEnemyId] = useState<number | null>(null)
  const [coinAmount, setCoinAmount] = useState(snapshot.coins)
  const [inkAmount, setInkAmount] = useState(snapshot.ink)
  const [baseHealth, setBaseHealth] = useState(snapshot.baseHealth)
  const [enemyHealth, setEnemyHealth] = useState(100)
  const [fenceHealth, setFenceHealth] = useState(360)
  const [towerHealth, setTowerHealth] = useState(snapshot.tower.health)
  const [moveX, setMoveX] = useState(320)
  const [moveY, setMoveY] = useState(300)

  const selectedSoldier = snapshot.soldiers.find(
    (soldier) => soldier.id === selectedSoldierId,
  )
  const selectedEnemy = snapshot.enemies.find(
    (enemy) => enemy.id === selectedEnemyId,
  )

  const deployAll = (allTypes: boolean) => {
    if (allTypes) engine.developerDeployAllTypes(soldierCount)
    else engine.developerDeployAllUnlocked(soldierCount)
  }

  return (
    <section className="developer-panel" role="dialog" aria-label="Developer panel">
      <header className="dev-header">
        <div>
          <span className="dev-eyebrow">PAPER ARMY / TESTING</span>
          <h2>Developer console</h2>
        </div>
        <button type="button" className="dev-close" onClick={onClose} aria-label="Close developer panel">
          ×
        </button>
      </header>

      <div className="dev-tabs" role="tablist" aria-label="Developer tools">
        {TABS.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={tab === item ? 'is-active' : ''}
            key={item}
            onClick={() => setTab(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="dev-content">
        {tab === 'Overview' && (
          <div className="dev-stack">
            <div className="dev-stat-grid">
              <span><small>Game state</small><strong>{label(snapshot.status)}</strong></span>
              <span><small>Wave</small><strong>{snapshot.wave}</strong></span>
              <span><small>Soldiers</small><strong>{snapshot.soldiers.length}</strong></span>
              <span><small>Enemies</small><strong>{snapshot.enemies.length}</strong></span>
              <span><small>FPS</small><strong>{snapshot.fps || '—'}</strong></span>
              <span><small>Base HP</small><strong>{Math.ceil(snapshot.baseHealth)} / {snapshot.maxBaseHealth}</strong></span>
            </div>
            <div className="dev-quick-deploy">
              <button
                type="button"
                onClick={() => engine.developerDeployAllTypes()}
              >
                Deploy all soldier types
              </button>
              <small>Deploys real units without starting war or changing game state.</small>
            </div>
            <div className="dev-button-row">
              <button onClick={() => engine.developerStartWar()}>Start war</button>
              <button onClick={() => engine.developerSetPaused(snapshot.status !== 'paused')}>
                {snapshot.status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button onClick={() => engine.developerCompleteCurrentWave()}>Complete wave</button>
              <button onClick={() => engine.developerSkipWave()}>Skip wave</button>
              <button onClick={() => engine.developerTriggerBossBattle()}>Boss battle</button>
              <button onClick={() => engine.developerRestartCurrentWave()}>Restart wave</button>
            </div>
            <div className="dev-button-row">
              <button className="is-danger" onClick={() => engine.developerForceDefeat()}>Force defeat</button>
              <button className="is-danger" onClick={() => engine.developerForceVictory()}>Force victory</button>
              <button className="is-danger" onClick={() => engine.developerResetGame()}>Reset game</button>
            </div>
          </div>
        )}

        {tab === 'Soldiers' && (
          <div className="dev-stack">
            <div className="dev-inline">
              <label className="dev-field">
                <span>Soldier type</span>
                <select value={soldierType} onChange={(event) => setSoldierType(event.currentTarget.value as SoldierType)}>
                  {SOLDIER_TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}
                </select>
              </label>
              <NumberField label="Count" value={soldierCount} onChange={setSoldierCount} min={1} />
            </div>
            <div className="dev-button-row">
              <button onClick={() => engine.developerDeploySoldier(soldierType, soldierCount)}>Deploy selected</button>
              <button onClick={() => deployAll(false)}>Deploy unlocked</button>
              <button onClick={() => deployAll(true)}>Unlock & deploy all</button>
              <button onClick={() => engine.developerUnlockAllSoldiers()}>Unlock all</button>
            </div>
            <div className="dev-button-row">
              <button onClick={() => engine.developerHealAllSoldiers()}>Heal all</button>
              <button onClick={() => engine.developerReviveDefeatedSoldiers()}>Revive available</button>
              <button className="is-danger" onClick={() => engine.developerRemoveAllSoldiers()}>Remove all</button>
            </div>
            <p className="dev-note">Unit levels are not implemented in the game; level displays as N/A.</p>
            <label className="dev-field">
              <span>Inspect soldier</span>
              <select
                value={selectedSoldierId ?? ''}
                onChange={(event) => setSelectedSoldierId(Number(event.currentTarget.value) || null)}
              >
                <option value="">Select a soldier</option>
                {snapshot.soldiers.map((soldier) => (
                  <option value={soldier.id} key={soldier.id}>
                    #{soldier.id} {label(soldier.type)} · {Math.ceil(soldier.health)}/{soldier.maxHealth} HP
                  </option>
                ))}
              </select>
            </label>
            {selectedSoldier && (
              <div className="dev-entity-card">
                <div className="dev-entity-title"><strong>{label(selectedSoldier.type)} #{selectedSoldier.id}</strong><span>{selectedSoldier.state}</span></div>
                <p>HP {Math.ceil(selectedSoldier.health)}/{selectedSoldier.maxHealth} · Level N/A · Damage {selectedSoldier.damage} · Speed {selectedSoldier.speed}</p>
                <p>Attack interval {selectedSoldier.attackInterval}s · Range {selectedSoldier.attackRange} · Target {selectedSoldier.target ?? 'none'}</p>
                <p>Position ({Math.round(selectedSoldier.x)}, {Math.round(selectedSoldier.y)}) · Formation ({Math.round(selectedSoldier.formationX)}, {Math.round(selectedSoldier.formationY)})</p>
                <div className="dev-inline">
                  <NumberField label="Move X" value={moveX} onChange={setMoveX} />
                  <NumberField label="Move Y" value={moveY} onChange={setMoveY} />
                </div>
                <div className="dev-button-row">
                  <button onClick={() => engine.developerForceMove(selectedSoldier.id, moveX, moveY)}>Force move</button>
                  {selectedEnemy && <button onClick={() => engine.developerForceAttack(selectedSoldier.id, selectedEnemy.id)}>Force attack selected enemy</button>}
                  <button onClick={() => engine.developerResetSoldierBehavior(selectedSoldier.id)}>Reset behavior</button>
                </div>
              </div>
            )}
            <label className="dev-field">
              <span>Manual attack target</span>
              <select
                value={selectedEnemyId ?? ''}
                onChange={(event) => {
                  const id = Number(event.currentTarget.value) || null
                  setSelectedEnemyId(id)
                  const enemy = snapshot.enemies.find((item) => item.id === id)
                  if (enemy) setEnemyHealth(Math.ceil(enemy.health))
                }}
              >
                <option value="">Select an enemy</option>
                {snapshot.enemies.map((enemy) => (
                  <option value={enemy.id} key={enemy.id}>#{enemy.id} {label(enemy.type)}</option>
                ))}
              </select>
            </label>
            <div className="dev-inline">
              <Toggle checked={snapshot.automaticTargeting} label="Automatic targeting" onChange={(value) => engine.developerSetAutomaticTargeting(value)} />
              <Toggle checked={snapshot.formationEnabled} label="Formation movement" onChange={(value) => engine.developerSetFormationEnabled(value)} />
            </div>
          </div>
        )}

        {tab === 'Enemies' && (
          <div className="dev-stack">
            <div className="dev-inline">
              <label className="dev-field">
                <span>Enemy type</span>
                <select value={enemyType} onChange={(event) => setEnemyType(event.currentTarget.value as EnemyType)}>
                  {ENEMY_TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}
                </select>
              </label>
              <NumberField label="Count" value={enemyCount} onChange={setEnemyCount} min={1} />
            </div>
            <div className="dev-button-row">
              <button onClick={() => engine.developerSpawnEnemies(enemyType, enemyCount)}>Spawn selected</button>
              {[5, 10, 20].map((count) => (
                <button key={count} onClick={() => engine.developerSpawnEnemies(enemyType, count)}>Spawn {count}</button>
              ))}
              <button onClick={() => engine.developerSpawnEnemies('boss', 1)}>Spawn boss</button>
              <button className="is-danger" onClick={() => engine.developerRemoveAllEnemies()}>Remove all</button>
            </div>
            <div className="dev-inline">
              <Toggle checked={snapshot.enemiesFrozen} label="Freeze enemies" onChange={(value) => engine.developerSetEnemiesFrozen(value)} />
              <Toggle checked={snapshot.enemyAIEnabled} label="Enemy AI" onChange={(value) => engine.developerSetEnemyAIEnabled(value)} />
            </div>
            <label className="dev-field">
              <span>Inspect enemy</span>
              <select
                value={selectedEnemyId ?? ''}
                onChange={(event) => {
                  const id = Number(event.currentTarget.value) || null
                  setSelectedEnemyId(id)
                  const enemy = snapshot.enemies.find((item) => item.id === id)
                  if (enemy) setEnemyHealth(Math.ceil(enemy.health))
                }}
              >
                <option value="">Select an enemy</option>
                {snapshot.enemies.map((enemy) => (
                  <option value={enemy.id} key={enemy.id}>#{enemy.id} {label(enemy.type)} · {Math.ceil(enemy.health)}/{enemy.maxHealth} HP</option>
                ))}
              </select>
            </label>
            {selectedEnemy && (
              <div className="dev-entity-card">
                <strong>{label(selectedEnemy.type)} #{selectedEnemy.id} · {selectedEnemy.state}</strong>
                <p>Target {selectedEnemy.target ?? 'none'} · Position ({Math.round(selectedEnemy.x)}, {Math.round(selectedEnemy.y)})</p>
                <NumberField label="Set HP" value={enemyHealth} onChange={setEnemyHealth} />
                <button onClick={() => engine.developerSetEnemyHealth(selectedEnemy.id, enemyHealth)}>Apply enemy HP</button>
              </div>
            )}
          </div>
        )}

        {tab === 'Economy' && (
          <div className="dev-stack">
            <div className="dev-stat-grid">
              <span><small>Coins</small><strong>{snapshot.coins}</strong></span>
              <span><small>Ink</small><strong>{snapshot.ink} / {snapshot.maxInk}</strong></span>
            </div>
            <NumberField label="Set coins" value={coinAmount} onChange={setCoinAmount} />
            <div className="dev-button-row">
              {[100, 500, 999].map((amount) => <button key={amount} onClick={() => engine.developerAddCoins(amount)}>+{amount} coins</button>)}
              <button onClick={() => engine.developerSetCoins(coinAmount)}>Set coins</button>
            </div>
            <NumberField label="Set ink" value={inkAmount} onChange={setInkAmount} />
            <div className="dev-button-row">
              {[100, 500, 999].map((amount) => <button key={amount} onClick={() => engine.developerAddInk(amount)}>+{amount} ink</button>)}
              <button onClick={() => engine.developerSetInk(snapshot.maxInk)}>Max ink</button>
              <button onClick={() => engine.developerSetInk(inkAmount)}>Set ink</button>
            </div>
            <div className="dev-inline">
              <Toggle checked={snapshot.unlimitedCoins} label="Unlimited coins" onChange={(value) => engine.developerSetUnlimitedCoins(value)} />
              <Toggle checked={snapshot.unlimitedInk} label="Unlimited ink" onChange={(value) => engine.developerSetUnlimitedInk(value)} />
            </div>
            <button className="is-danger" onClick={() => engine.developerResetResources()}>Reset resources</button>
          </div>
        )}

        {tab === 'Base' && (
          <div className="dev-stack">
            <div className="dev-stat-grid">
              <span><small>Base HP</small><strong>{Math.ceil(snapshot.baseHealth)} / {snapshot.maxBaseHealth}</strong></span>
              <span><small>Tower</small><strong>{label(snapshot.tower.status)}</strong></span>
              <span><small>Fences</small><strong>{snapshot.fences.filter((fence) => !fence.isBoundary).length}</strong></span>
            </div>
            <NumberField label="Set base HP" value={baseHealth} onChange={setBaseHealth} />
            <div className="dev-button-row">
              <button onClick={() => engine.developerSetBaseHealth(baseHealth)}>Set base HP</button>
              <button onClick={() => engine.developerHealBase()}>Heal base</button>
              <button className="is-danger" onClick={() => engine.developerDamageBase(100)}>Damage base 100</button>
            </div>
            <div className="dev-inline">
              <label className="dev-field">
                <span>Gate</span>
                <select value={snapshot.gateMode} onChange={(event) => {
                  const mode = event.currentTarget.value as DeveloperSnapshot['gateMode']
                  engine.developerSetGateOpen(mode === 'automatic' ? null : mode === 'open')
                }}>
                  <option value="automatic">Automatic</option>
                  <option value="open">Force open</option>
                  <option value="closed">Force closed</option>
                </select>
              </label>
              <NumberField label="Set fence HP" value={fenceHealth} onChange={setFenceHealth} />
            </div>
            <div className="dev-button-row">
              <button onClick={() => engine.developerSpawnFence()}>Spawn fence</button>
              <button onClick={() => engine.developerSetAllFencesHealth(fenceHealth)}>Set fence HP</button>
              <button onClick={() => engine.developerSetAllFencesHealth(0)}>Destroy fences</button>
              <button onClick={() => engine.developerSetAllFencesHealth(360)}>Restore fences</button>
              <button className="is-danger" onClick={() => engine.developerRemoveFences()}>Remove fences</button>
            </div>
            <NumberField label="Set tower HP" value={towerHealth} onChange={setTowerHealth} />
            <div className="dev-button-row">
              <button onClick={() => engine.developerSetTowerActive(true)}>Spawn / restore tower</button>
              <button onClick={() => engine.developerSetTowerHealth(towerHealth)}>Set tower HP</button>
              <button className="is-danger" onClick={() => engine.developerSetTowerActive(false)}>Remove tower</button>
            </div>
            <p className="dev-note">Tower range {snapshot.tower.range} · damage {snapshot.tower.damage}. Fence HP and tower HP use live game values.</p>
          </div>
        )}

        {tab === 'Debug' && (
          <div className="dev-stack">
            <p className="dev-note">Visual overlays affect only the canvas and are disabled automatically when Developer Mode closes.</p>
            {DEBUG_OPTIONS.map(({ key, label: optionLabel }) => (
              <Toggle
                key={key}
                checked={snapshot.debugOptions[key]}
                label={optionLabel}
                onChange={(value) => engine.developerSetDebugOption(key, value)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export { DeveloperPanel }
