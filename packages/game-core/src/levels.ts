import type { EnemyKind, Goal, PowerUpKind } from './types';

export type Layout = 'grid' | 'halls' | 'diamond' | 'pockets' | 'arena';

export interface Level {
  name: string;
  goal: Goal;
  /** Lights out: only what is near a light can be seen. */
  dark?: boolean;
  /** Taller than wide, to make the most of a phone held upright. */
  width: number;
  height: number;
  layout: Layout;
  density: number;
  /** Enemies at the start. For 'survive' also the mix that keeps coming. */
  enemies: Partial<Record<EnemyKind, number>>;
  /** Rescue: chicks hidden under crates. */
  chicks?: number;
  /** Survive: a new enemy every this many seconds, up to `crowd` at once. */
  wave?: { every: number; crowd: number };
  /** Power-up guaranteed to be under one of the crates. */
  gift: PowerUpKind;
  seconds: number;
}

/** Every level brings something the one before didn't have. */
export const LEVELS: Level[] = [
  { name: 'Depo', goal: 'clear', width: 11, height: 11, layout: 'grid', density: 0.33, enemies: { wander: 3 }, gift: 'range', seconds: 180 },
  { name: 'Koridor', goal: 'clear', width: 11, height: 13, layout: 'halls', density: 0.38, enemies: { wander: 4 }, gift: 'bomb', seconds: 180 },
  { name: 'Civcivler', goal: 'rescue', width: 11, height: 13, layout: 'grid', density: 0.42, enemies: { wander: 3 }, chicks: 3, gift: 'speed', seconds: 180 },
  { name: 'Pusu', goal: 'clear', width: 11, height: 13, layout: 'grid', density: 0.38, enemies: { wander: 3, hunter: 1 }, gift: 'kick', seconds: 180 },
  { name: 'Mahzen', goal: 'clear', dark: true, width: 11, height: 13, layout: 'pockets', density: 0.36, enemies: { wander: 4 }, gift: 'range', seconds: 200 },
  { name: 'Dayan!', goal: 'survive', width: 11, height: 11, layout: 'diamond', density: 0.2, enemies: { wander: 2, hunter: 1 }, wave: { every: 7, crowd: 5 }, gift: 'bomb', seconds: 60 },
  { name: 'Sızıntı', goal: 'clear', width: 11, height: 13, layout: 'pockets', density: 0.4, enemies: { wander: 2, seeper: 2 }, gift: 'remote', seconds: 180 },
  { name: 'Firar', goal: 'rescue', width: 11, height: 13, layout: 'halls', density: 0.28, enemies: { wander: 2, hunter: 1 }, chicks: 4, gift: 'speed', seconds: 240 },
  { name: 'Zifiri', goal: 'clear', dark: true, width: 13, height: 13, layout: 'diamond', density: 0.28, enemies: { wander: 1, hunter: 1, seeper: 1 }, gift: 'bomb', seconds: 220 },
  { name: 'Av Sahası', goal: 'survive', width: 13, height: 13, layout: 'halls', density: 0.2, enemies: { hunter: 2, seeper: 1, wander: 1 }, wave: { every: 7, crowd: 5 }, gift: 'throw', seconds: 75 },
  { name: 'Labirent', goal: 'clear', width: 13, height: 15, layout: 'pockets', density: 0.36, enemies: { hunter: 2, seeper: 2, wander: 1 }, gift: 'range', seconds: 260 },
  { name: 'Gümbür', goal: 'boss', width: 13, height: 13, layout: 'arena', density: 0.3, enemies: {}, gift: 'bomb', seconds: 240 },
];
