import type { SoldierType } from './types'

const STORAGE_KEY = 'paper-army-player-save-v1'
const SOLDIER_TYPES: readonly SoldierType[] = [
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

export type PlayerSave = {
  coins: number
  unlockedSoldiers: SoldierType[]
  highestWave: number
  selectedSoldier: SoldierType
  isMuted: boolean
}

const DEFAULT_SAVE: PlayerSave = {
  coins: 0,
  unlockedSoldiers: ['swordsman'],
  highestWave: 1,
  selectedSoldier: 'swordsman',
  isMuted: false,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSoldierType(value: unknown): value is SoldierType {
  return (
    typeof value === 'string' &&
    SOLDIER_TYPES.some((type) => type === value)
  )
}

export function loadPlayerSave(): PlayerSave {
  let serialized: string | null
  try {
    serialized = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { ...DEFAULT_SAVE, unlockedSoldiers: ['swordsman'] }
  }
  if (!serialized) return { ...DEFAULT_SAVE, unlockedSoldiers: ['swordsman'] }

  try {
    const parsed: unknown = JSON.parse(serialized)
    if (!isRecord(parsed) || parsed.version !== 1) {
      throw new Error('Unsupported save format')
    }

    const unlockedSoldiers: SoldierType[] = Array.isArray(parsed.unlockedSoldiers)
      ? parsed.unlockedSoldiers.filter(isSoldierType)
      : [...DEFAULT_SAVE.unlockedSoldiers]
    if (!unlockedSoldiers.includes('swordsman')) {
      unlockedSoldiers.unshift('swordsman')
    }
    const selectedSoldier = isSoldierType(parsed.selectedSoldier) &&
      unlockedSoldiers.includes(parsed.selectedSoldier)
      ? parsed.selectedSoldier
      : 'swordsman'

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : DEFAULT_SAVE.coins,
      unlockedSoldiers,
      highestWave:
        typeof parsed.highestWave === 'number' &&
        Number.isFinite(parsed.highestWave)
          ? Math.max(1, Math.floor(parsed.highestWave))
          : DEFAULT_SAVE.highestWave,
      selectedSoldier,
      isMuted:
        typeof parsed.isMuted === 'boolean'
          ? parsed.isMuted
          : DEFAULT_SAVE.isMuted,
    }
  } catch {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      return { ...DEFAULT_SAVE, unlockedSoldiers: ['swordsman'] }
    }
    return { ...DEFAULT_SAVE, unlockedSoldiers: ['swordsman'] }
  }
}

export function savePlayerProgress(save: PlayerSave): boolean {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...save, version: 1 }),
    )
    return true
  } catch {
    return false
  }
}
