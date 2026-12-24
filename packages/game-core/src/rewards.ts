import type { Carry } from './adventure';
import { LEVELS } from './levels';
import { ADVENTURE_LIVES, MAX_BOMBS, MAX_RANGE, TICK_RATE } from './constants';
import type { GameState } from './types';

/** Hats are earned with stars; the last one is Gümbür's present. Index 0 is "no hat". */
export const HATS = [
  { name: 'Şapkasız', stars: 0 },
  { name: 'Pervane', stars: 1 },
  { name: 'Tencere', stars: 4 },
  { name: 'Civciv', stars: 8 },
  { name: 'Dondurma', stars: 13 },
  { name: 'Kaktüs', stars: 18 },
  { name: 'Yanardağ', stars: 24 },
  { name: 'Taç', stars: 30 },
  { name: 'Minik Gümbür', stars: 0, boss: true },
] as const;

/** Share of the clock that must be left for the "quick" star. */
const QUICK_SHARE = 0.4;
/** Enemies to catch for the bonus star of a survive level. */
export const CATCH_BONUS = 5;

export interface StarCard {
  done: boolean;
  unhurt: boolean;
  /** Quick, or in survive levels: caught plenty. */
  bonus: boolean;
  total: number;
}

/** One star for finishing (always), one for not losing a life, one for being quick (or brave). */
export function starsFor(state: GameState, livesAtStart: number): StarCard {
  const done = state.over && state.winner === 0;
  const unhurt = done && state.lives >= livesAtStart;
  const limit = LEVELS[state.level].seconds * TICK_RATE * (1 - QUICK_SHARE);
  const bonus = done && (state.goal === 'survive' ? state.caught >= CATCH_BONUS : state.tick <= limit);
  return { done, unhurt, bonus, total: Number(done) + Number(unhurt) + Number(bonus) };
}

/** Indices of the hats someone with these stars per level may wear. */
export function hatsUnlocked(stars: number[]): number[] {
  const total = stars.reduce((a, b) => a + (b ?? 0), 0);
  const bossDone = (stars[LEVELS.length - 1] ?? 0) > 0;
  return HATS.flatMap((h, i) => (('boss' in h ? bossDone : h.stars <= total) ? [i] : []));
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
