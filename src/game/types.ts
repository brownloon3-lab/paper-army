export type Tool = 'pencil' | 'eraser'

export type Point = {
  x: number
  y: number
}

export type Stroke = {
  tool: Tool
  points: Point[]
}

export type BattlefieldSize = {
  width: number
  height: number
}

export const BATTLEFIELD_WORLD_SIZE: BattlefieldSize = {
  width: 1800,
  height: 560,
}

export type GameState =
  | 'menu'
  | 'preparation'
  | 'wave-active'
  | 'wave-completed'
  | 'boss-battle'
  | 'victory'
  | 'defeat'
  | 'paused'

export type WarSnapshot = {
  status: GameState
  wave: number
  baseHealth: number
  coins: number
  soldiers: number
  ink: number
  maxInk: number
  remainingEnemies: number
  enemiesDefeated: number
  preparationSeconds: number
  cooldownSeconds: number
  bossHealth: number
  bossMaxHealth: number
  coinsEarned: number
  unlockedSoldiers: SoldierType[]
  archerTowerStatus: import('./ArcherTower').ArcherTowerStatus
}

export type EnemyType =
  | 'swordsman'
  | 'clubman'
  | 'archer'
  | 'spearman'
  | 'knife-fighter'
  | 'fast-raider'
  | 'armored'
  | 'elite'
  | 'boss'

export type EnemyTarget =
  | { kind: 'soldier'; target: import('./Soldier').Soldier }
  | { kind: 'tower'; target: import('./ArcherTower').ArcherTower }
  | { kind: 'fence'; target: import('./GameEngine').Fence }
  | { kind: 'base'; target: null }

export type SoldierType =
  | 'swordsman'
  | 'archer'
  | 'spearman'
  | 'shield-guard'
  | 'berserker'
  | 'commander'
  | 'medic'
  | 'engineer'
  | 'ink-farmer'

export type CombatState = 'walking' | 'attacking' | 'defeated'

export type RecognizedDrawing =
  | { kind: 'soldier'; type: SoldierType; confidence: number }
  | { kind: 'fence' }

export type DrawingFeedback =
  | { status: 'recognized'; drawing: RecognizedDrawing }
  | { status: 'invalid'; message: string }
  | { status: 'cooldown'; message: string }
  | { status: 'unaffordable'; message: string }
  | { status: 'limit'; message: string }

export type CoinReward = {
  id: number
  amount: number
  x: number
  y: number
}

export type InkReward = {
  id: number
  amount: number
  x: number
  y: number
}
