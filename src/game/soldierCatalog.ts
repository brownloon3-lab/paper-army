import type { SoldierType } from './types'

export type SoldierOption = {
  type: SoldierType
  name: string
  gesture: string
  weapon: string
}

export const SOLDIER_OPTIONS: SoldierOption[] = [
  { type: 'swordsman', name: 'Swordsman', gesture: '○', weapon: 'Sword' },
  { type: 'archer', name: 'Archer', gesture: 'V', weapon: 'Bow' },
  { type: 'spearman', name: 'Spearman', gesture: '△', weapon: 'Lance' },
  {
    type: 'shield-guard',
    name: 'Shield Guard',
    gesture: '□',
    weapon: 'Shield',
  },
  {
    type: 'berserker',
    name: 'Berserker',
    gesture: '⚡',
    weapon: 'Heavy Sword',
  },
  { type: 'commander', name: 'Commander', gesture: '☆', weapon: 'Sword' },
  { type: 'medic', name: 'Medic', gesture: '◇', weapon: 'Healing Staff' },
  { type: 'engineer', name: 'Engineer', gesture: '+', weapon: 'Repair Hammer' },
  {
    type: 'ink-farmer',
    name: 'Ink Farmer',
    gesture: 'S',
    weapon: 'Ink Bottle',
  },
]
