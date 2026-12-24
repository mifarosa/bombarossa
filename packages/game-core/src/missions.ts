import { TICK_RATE, spawnsFor } from './constants';
import { createEnemy } from './enemies';
import { cellOf, isWalkable, tileAt } from './grid';
import { LEVELS } from './levels';
import { nextRandom } from './rng';
import { EnemyKind, GameState, Player, Tile } from './types';

/** Steps of the player's trail between two chicks in the line. */
const CHICK_GAP = 5;
/** Centre distance at which a chick notices the player and joins. */
const CHICK_REACH = 620;
const TRAIL_LENGTH = 40;
/** New arrivals rub their eyes for this long before they do anything. */
const WAKE_TICKS = 45;

export function isChickHidden(state: GameState, i: number): boolean {
  return state.tiles[i] === Tile.Block;
}

/** Whether the exit would open if it is uncovered. */
export function isGoalMet(state: GameState): boolean {
  if (state.goal === 'clear') return state.enemies.length === 0;
  if (state.goal === 'rescue') return state.chicks.every((c) => c.line >= 0);
  return false; // survive and boss levels end by themselves
}

/** The exit works once it is uncovered and the mission is done. */
export function isExitOpen(state: GameState): boolean {
  return !!state.exit && isGoalMet(state) && tileAt(state, state.exit.x, state.exit.y) === Tile.Empty;
}

export function leadChicks(state: GameState, p: Player): void {
  if (state.chicks.length === 0) return;
  if (p.moving) {
    state.trail.unshift({ x: p.x, y: p.y });
    state.trail.length = Math.min(state.trail.length, TRAIL_LENGTH);
  }
  for (const c of state.chicks) {
    if (c.line >= 0) {
      const spot = state.trail[Math.min((c.line + 1) * CHICK_GAP, state.trail.length - 1)] ?? p;
      [c.x, c.y] = [spot.x, spot.y];
    } else if (!isChickHidden(state, c.i) && Math.abs(c.x - p.x) < CHICK_REACH && Math.abs(c.y - p.y) < CHICK_REACH) {
      c.line = state.chicks.filter((o) => o.line >= 0).length;
    }
  }
}

/** Survive levels: the crowd keeps growing back. */
export function sendWave(state: GameState): void {
  const { wave, enemies } = LEVELS[state.level];
  if (!wave || state.tick % (wave.every * TICK_RATE) !== 0 || state.enemies.length >= wave.crowd) return;
  const kinds = (Object.entries(enemies) as Array<[EnemyKind, number]>).flatMap(([kind, n]) => new Array<EnemyKind>(n).fill(kind));
  let r: number;
  [r, state.rng] = nextRandom(state.rng);
  const kind = kinds[Math.floor(r * kinds.length)];
  // Of all start corners, the free one farthest from the player.
  const p = state.players[0];
  const far = ([x, y]: [number, number]) => Math.abs(x - cellOf(p.x)) + Math.abs(y - cellOf(p.y));
  const free = spawnsFor(state.width, state.height).filter(([x, y]) => isWalkable(state, x, y));
  if (free.length === 0) return;
  const [x, y] = free.reduce((best, c) => (far(c) > far(best) ? c : best));
  if (far([x, y]) < 5) return;
  const id = 1 + Math.max(-1, ...state.enemies.map((e) => e.id));
  state.enemies.push({ ...createEnemy(id, kind, x, y), sleep: WAKE_TICKS });
}

