import type { EnemyType } from './types'

export type WaveConfig = {
  name: string
  enemyCount: number
  spawnInterval: number
  healthMultiplier: number
  damageMultiplier: number
  speedMultiplier: number
  enemyTypes: EnemyType[]
  preparationSeconds: number
  completionReward: number
}

export const WAVE_CONFIG: WaveConfig[] = [
  {
    name: 'First Sketch',
    enemyCount: 5,
    spawnInterval: 1.2,
    healthMultiplier: 1,
    damageMultiplier: 1,
    speedMultiplier: 1,
    enemyTypes: ['swordsman', 'clubman'],
    preparationSeconds: 4,
    completionReward: 25,
  },
  {
    name: 'Rising Ink',
    enemyCount: 7,
    spawnInterval: 1.05,
    healthMultiplier: 1.12,
    damageMultiplier: 1.08,
    speedMultiplier: 1.03,
    enemyTypes: ['swordsman', 'clubman', 'spearman'],
    preparationSeconds: 5,
    completionReward: 35,
  },
  {
    name: 'Fast Raiders',
    enemyCount: 9,
    spawnInterval: 0.92,
    healthMultiplier: 1.24,
    damageMultiplier: 1.15,
    speedMultiplier: 1.12,
    enemyTypes: ['swordsman', 'fast-raider', 'spearman'],
    preparationSeconds: 6,
    completionReward: 45,
  },
  {
    name: 'Iron Marks',
    enemyCount: 11,
    spawnInterval: 0.88,
    healthMultiplier: 1.42,
    damageMultiplier: 1.25,
    speedMultiplier: 1.08,
    enemyTypes: ['armored', 'clubman', 'fast-raider'],
    preparationSeconds: 7,
    completionReward: 55,
  },
  {
    name: 'Arrow Rain',
    enemyCount: 12,
    spawnInterval: 0.82,
    healthMultiplier: 1.52,
    damageMultiplier: 1.32,
    speedMultiplier: 1.12,
    enemyTypes: ['archer', 'swordsman', 'armored'],
    preparationSeconds: 8,
    completionReward: 65,
  },
  {
    name: 'Mixed Formation',
    enemyCount: 14,
    spawnInterval: 0.76,
    healthMultiplier: 1.68,
    damageMultiplier: 1.42,
    speedMultiplier: 1.16,
    enemyTypes: ['swordsman', 'archer', 'spearman', 'fast-raider'],
    preparationSeconds: 9,
    completionReward: 75,
  },
  {
    name: 'The Long March',
    enemyCount: 16,
    spawnInterval: 0.71,
    healthMultiplier: 1.82,
    damageMultiplier: 1.52,
    speedMultiplier: 1.18,
    enemyTypes: ['armored', 'spearman', 'clubman', 'knife-fighter'],
    preparationSeconds: 10,
    completionReward: 85,
  },
  {
    name: 'Advanced Tactics',
    enemyCount: 18,
    spawnInterval: 0.66,
    healthMultiplier: 2,
    damageMultiplier: 1.62,
    speedMultiplier: 1.22,
    enemyTypes: ['archer', 'armored', 'fast-raider', 'spearman'],
    preparationSeconds: 11,
    completionReward: 100,
  },
  {
    name: 'Elite Guard',
    enemyCount: 20,
    spawnInterval: 0.62,
    healthMultiplier: 2.18,
    damageMultiplier: 1.75,
    speedMultiplier: 1.25,
    enemyTypes: ['elite', 'armored', 'archer', 'fast-raider'],
    preparationSeconds: 12,
    completionReward: 120,
  },
]

export const BOSS_WAVE: WaveConfig = {
  name: 'The Ink Tyrant',
  enemyCount: 1,
  spawnInterval: 0,
  healthMultiplier: 1,
  damageMultiplier: 1,
  speedMultiplier: 1,
  enemyTypes: ['boss'],
  preparationSeconds: 13,
  completionReward: 250,
}
