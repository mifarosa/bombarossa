import { Carry, LEVELS } from './adventure';
import { ADVENTURE_LIVES, MAX_BOMBS, MAX_RANGE, TICK_RATE } from './constants';
import type { GameState } from './types';

/** Hats are earned with stars, in this order. Index 0 is "no hat". */
export const HATS = [
  { name: 'Şapkasız', stars: 0 },
  { name: 'Pervane', stars: 1 },
  { name: 'Tencere', stars: 4 },
  { name: 'Civciv', stars: 7 },
  { name: 'Dondurma', stars: 10 },
  { name: 'Kaktüs', stars: 14 },
  { name: 'Yanardağ', stars: 18 },
  { name: 'Taç', stars: 22 },
] as const;

export const MAX_STARS = 3;
/** Share of the clock that must be left for the "quick" star. */
const QUICK_SHARE = 0.4;

export interface StarCard {
  done: boolean;
  unhurt: boolean;
  quick: boolean;
  total: number;
}

/** One star for finishing (always), one for not losing a life, one for being quick. */
export function starsFor(state: GameState, level: number, livesAtStart: number): StarCard {
  const done = state.over && state.winner === 0;
  const unhurt = done && state.lives >= livesAtStart;
  const quick = unhurt
    ? state.timeLeft >= LEVELS[level].seconds * TICK_RATE * QUICK_SHARE
    : done && state.tick <= LEVELS[level].seconds * TICK_RATE * (1 - QUICK_SHARE);
  return { done, unhurt, quick, total: Number(done) + Number(unhurt) + Number(quick) };
}

export function hatsUnlocked(stars: number): number {
  return HATS.filter((h) => h.stars <= stars).length;
}

/**
 * Struggling should not mean being stuck: every failed try at a level makes the
 * next one a little easier, without telling the child off.
 */
export function withHelp(carry: Carry, failedTries: number): Carry {
  const help = Math.min(3, failedTries);
  return {
    ...carry,
    lives: ADVENTURE_LIVES + Math.min(2, help),
    maxBombs: Math.min(MAX_BOMBS, carry.maxBombs + (help >= 2 ? 1 : 0)),
    range: Math.min(MAX_RANGE, carry.range + (help >= 3 ? 1 : 0)),
  };
}
