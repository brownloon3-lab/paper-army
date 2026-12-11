import { useEffect, useRef, useState } from 'react'
import { SOLDIER_OPTIONS } from '../game/soldierCatalog'
import { SOLDIER_CONFIG } from '../game/soldierConfig'
import { Soldier } from '../game/Soldier'
import type { SoldierType } from '../game/types'

type SoldierEncyclopediaProps = {
  onBack: () => void
}

type StatKey = 'attack' | 'health' | 'defense' | 'speed' | 'range' | 'support'

const STAT_META: Record<StatKey, { label: string; color: string }> = {
  attack: { label: 'Attack', color: '#000000' },
  health: { label: 'Health', color: '#000000' },
  defense: { label: 'Defense', color: '#000000' },
  speed: { label: 'Speed', color: '#000000' },
  range: { label: 'Range', color: '#000000' },
  support: { label: 'Support', color: '#000000' },
}

const SUPPORT: Record<SoldierType, number> = {
  swordsman: 18,
  archer: 15,
  spearman: 18,
  'shield-guard': 42,
  berserker: 10,
  commander: 82,
  medic: 92,
  engineer: 88,
  'ink-farmer': 100,
}

const DETAILS: Record<
  SoldierType,
  { ability: string; strengths: string[]; weaknesses: string[] }
> = {
  swordsman: {
    ability: 'Balanced close-range fighter.',
    strengths: ['Reliable frontline damage', 'Effective in most situations'],
    weaknesses: ['Limited attack range', 'No special support ability'],
  },
  archer: {
    ability: 'Attacks enemies from a distance.',
    strengths: ['Long attack range', 'Safe ranged damage'],
    weaknesses: ['Vulnerable in close combat', 'Low health'],
  },
  spearman: {
    ability: 'Uses a lance for long-reaching melee attacks.',
    strengths: ['Long melee reach', 'Strong frontline pressure'],
    weaknesses: ['Less effective at very close range', 'Moderate speed'],
  },
  'shield-guard': {
    ability: 'Reduces damage for nearby friendly soldiers.',
    strengths: ['High health and defense', 'Protects nearby allies'],
    weaknesses: ['Low attack damage', 'Slow movement'],
  },
  berserker: {
    ability: 'Fast, high-damage melee attacks.',
    strengths: ['Very high damage', 'Fast attacks and movement'],
    weaknesses: ['Low defense', 'Vulnerable to sustained attacks'],
  },
  commander: {
    ability: 'Boosts the damage of nearby allied soldiers.',
    strengths: ['Improves nearby allies', 'Strong in large formations'],
    weaknesses: ['Limited individual damage', 'Needs nearby allies'],
  },
  medic: {
    ability: 'Heals the lowest-health nearby ally.',
    strengths: ['Sustains frontline soldiers', 'Keeps allies in combat'],
    weaknesses: ['Almost no attack damage', 'Needs protection'],
  },
  engineer: {
    ability: 'Repairs fences and boosts nearby soldier damage.',
    strengths: ['Repairs defensive structures', 'Provides a damage aura'],
    weaknesses: ['Limited direct combat', 'Needs allies or fences nearby'],
  },
  'ink-farmer': {
    ability: 'Produces 5 ink every 3.5 seconds.',
    strengths: ['Generates ink for more soldiers', 'Supports army expansion'],
    weaknesses: ['Cannot fight effectively', 'Low health and speed'],
  },
}

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)))

function getStats(type: SoldierType): Record<StatKey, number> {
  const config = SOLDIER_CONFIG[type]
  return {
    attack: clamp((config.damage / 30) * 100),
    health: clamp((config.health / 180) * 100),
    defense: clamp(100 - (config.defense - 0.62) * 158),
    speed: clamp((config.speed / 40) * 100),
    range: clamp((config.range / 210) * 100),
    support: SUPPORT[type],
  }
}

function SoldierProfile({ type }: { type: SoldierType }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const soldier = new Soldier(type, 90, 112)
    soldier.spawnProgress = 1
    context.clearRect(0, 0, canvas.width, canvas.height)
    soldier.draw(context, { width: 180, height: 180 })
  }, [type])

  return (
  <div className="soldier-profile">
 
<img
  src={`/army/${type}.jpg`}
  className="soldier-profile-image"
  alt={`${type} illustration`}
  style={{
    width: '50px',
    height: '50px',
    borderRadius: '100px',
    border: '1px solid #ccc',
    objectFit: 'contain',
  }}
/>
  </div>
)
}

export function SoldierEncyclopedia({ onBack }: SoldierEncyclopediaProps) {
  const [selectedType, setSelectedType] =
    useState<SoldierType>('swordsman')
  const selected = SOLDIER_OPTIONS.find((option) => option.type === selectedType)!
  const config = SOLDIER_CONFIG[selected.type]
  const stats = getStats(selected.type)
  const details = DETAILS[selected.type]

  return (
    
    <main className="encyclopedia-page">
  
      <header className="encyclopedia-header">
        <button type="button" onClick={onBack}>← Back</button>
        <div>
          <span>Paper Army Archive</span>
          <h1>Soldier Encyclopedia</h1>
        </div>
        <strong>Army Desk Roster</strong>
      </header>

      <div className="encyclopedia-layout">
        <section className="encyclopedia-grid" aria-label="Soldier cards">
          {SOLDIER_OPTIONS.map((option) => {
            const optionStats = getStats(option.type)
            return (
              <button
                key={option.type}
                type="button"
                className={`encyclopedia-card${selected.type === option.type ? ' is-selected' : ''}`}
                onClick={() => setSelectedType(option.type)}
              >
                <SoldierProfile type={option.type} />
                <span className="encyclopedia-card-copy">
                  <strong>{option.name}</strong>
                  <span>{config.description}</span>
                </span>
                <span className="encyclopedia-symbol">{option.gesture}</span>
                <span className="encyclopedia-cost">
                  {SOLDIER_CONFIG[option.type].inkCost > 0
                    ? `${SOLDIER_CONFIG[option.type].inkCost} ink`
                    : 'Free spawn'}
                </span>
                <span className="encyclopedia-key-stats">
                  <span>ATK {optionStats.attack}</span>
                  <span>HP {optionStats.health}</span>
                  <span>SPD {optionStats.speed}</span>
                </span>
              </button>
            )
          })}
        </section>

        <article className="encyclopedia-detail">
          <div className="encyclopedia-hero">
            <SoldierProfile type={selected.type} />
            <div>
              <span className="encyclopedia-symbol">{selected.gesture}</span>
              <h2>{selected.name}</h2>
              <p>{config.description}</p>
              
            </div>
          </div>

          <div className="encyclopedia-meta">
            <span>Weapon <strong>{selected.weapon}</strong></span>
            <span>Ink cost <strong>{config.inkCost}</strong></span>
            <span>Purchase <strong>{config.purchasePrice} coins</strong></span>
          </div>

          <section className="encyclopedia-stats" aria-label="Combat statistics">
            {(Object.keys(STAT_META) as StatKey[]).map((key) => (
              <div className="encyclopedia-stat" key={key}>
                <span>
                  {STAT_META[key].label}
                  <strong>{stats[key]}/100</strong>
                </span>
                <div
                  role="progressbar"
                  aria-label={STAT_META[key].label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={stats[key]}
                >
                  <i
                    style={{
                      width: `${stats[key]}%`,
                      background: STAT_META[key].color,
                    }}
                  />
                </div>
              </div>
            ))}
          </section>

          <div className="encyclopedia-columns">
            <section className="encyclopedia-strengths">
              <h3>Strengths</h3>
              <ul>{details.strengths.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
            <section className="encyclopedia-weaknesses">
              <h3>Weaknesses</h3>
              <ul>{details.weaknesses.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          </div>

          <p className="encyclopedia-ability">
            <strong>Special Ability</strong>
            {details.ability}
          </p>
        </article>
      </div>
    </main>
  )
}
