import type { SoldierType } from './types'

export type SoldierStats = {
  health: number
  speed: number
  damage: number
  range: number
  attackInterval: number
  inkCost: number
  cooldown: number
  defense: number
  purchasePrice: number
  description: string
}

export const SOLDIER_CONFIG: Record<SoldierType, SoldierStats> = {
  swordsman: {
    health: 95,
    speed: 31,
    damage: 18,
    range: 48,
    attackInterval: 1.05,
    inkCost: 10,
    cooldown: 0.35,
    defense: 1,
    purchasePrice: 0,
    description: 'Balanced close-range fighter.',
  },
  archer: {
    health: 76,
    speed: 27,
    damage: 15,
    range: 210,
    attackInterval: 1.55,
    inkCost: 14,
    cooldown: 0.45,
    defense: 1,
    purchasePrice: 70,
    description: 'Ranged fighter that keeps its distance.',
  },
  spearman: {
    health: 88,
    speed: 28,
    damage: 20,
    range: 72,
    attackInterval: 1.25,
    inkCost: 16,
    cooldown: 0.5,
    defense: 1,
    purchasePrice: 100,
    description: 'Long-reaching melee fighter.',
  },
  'shield-guard': {
    health: 180,
    speed: 21,
    damage: 13,
    range: 45,
    attackInterval: 1.35,
    inkCost: 22,
    cooldown: 0.75,
    defense: 0.62,
    purchasePrice: 135,
    description: 'High-health defender that protects nearby allies.',
  },
  berserker: {
    health: 68,
    speed: 39,
    damage: 30,
    range: 46,
    attackInterval: 0.68,
    inkCost: 24,
    cooldown: 0.8,
    defense: 1.25,
    purchasePrice: 175,
    description: 'Fast, high-damage fighter with lower defense.',
  },
  commander: {
    health: 110,
    speed: 25,
    damage: 21,
    range: 55,
    attackInterval: 1.1,
    inkCost: 34,
    cooldown: 1.1,
    defense: 0.9,
    purchasePrice: 250,
    description: 'Boosts the damage of nearby soldiers.',
  },
  medic: {
    health: 72,
    speed: 26,
    damage: 0,
    range: 0,
    attackInterval: 1,
    inkCost: 26,
    cooldown: 0.9,
    defense: 1,
    purchasePrice: 160,
    description: 'Restores health to nearby allies.',
  },
  engineer: {
    health: 84,
    speed: 24,
    damage: 8,
    range: 42,
    attackInterval: 1.4,
    inkCost: 28,
    cooldown: 1,
    defense: 1,
    purchasePrice: 190,
    description: 'Repairs damaged defensive fences.',
  },
  'ink-farmer': {
    health: 58,
    speed: 18,
    damage: 0,
    range: 0,
    attackInterval: 1,
    inkCost: 0,
    cooldown: 1,
    defense: 1.15,
    purchasePrice: 50,
    description: 'Produces 5 ink every 3.5 seconds.',
  },
}
