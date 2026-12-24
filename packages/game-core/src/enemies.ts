import { UNIT } from './constants';
import { DIRS, DIR_LIST, bombAt, cellOf, centerOf, idx, isInCell, tileAt } from './grid';
import { nextRandom } from './rng';
import { Dir, Enemy, EnemyKind, GameState, Player, Tile } from './types';

export const ENEMY_SPEED: Record<EnemyKind, number> = { wander: 70, hunter: 95, seeper: 60 };
/** How many steps away an enemy still notices the player. */
const SIGHT: Record<EnemyKind, number> = { wander: 0, hunter: 8, seeper: 10 };
/** Centre distance (sub-units, per axis) at which touching an enemy hurts. */
const TOUCH = 600;

export function createEnemy(id: number, kind: EnemyKind, x: number, y: number): Enemy {
  return { id, kind, x: centerOf(x), y: centerOf(y), tx: x, ty: y, facing: 'down', speed: ENEMY_SPEED[kind] };
}

function canEnter(state: GameState, e: Enemy, x: number, y: number): boolean {
  if (bombAt(state, x, y)) return false;
  const tile = tileAt(state, x, y);
  return tile === Tile.Empty || (tile === Tile.Block && e.kind === 'seeper');
}

export function moveEnemies(state: GameState): void {
  for (const e of state.enemies) {
    // Someone put a bomb in the way: turn back, unless we are already past the edge.
    if (!isInCell(e, e.tx, e.ty) && !canEnter(state, e, e.tx, e.ty)) {
      e.tx = cellOf(e.x);
      e.ty = cellOf(e.y);
    }
    const dx = centerOf(e.tx) - e.x;
    const dy = centerOf(e.ty) - e.y;
    if (Math.abs(dx) + Math.abs(dy) <= e.speed) {
      e.x += dx;
      e.y += dy;
      chooseNext(state, e);
    } else if (dx !== 0) {
      e.x += Math.sign(dx) * e.speed;
      e.facing = dx > 0 ? 'right' : 'left';
    } else {
      e.y += Math.sign(dy) * e.speed;
      e.facing = dy > 0 ? 'down' : 'up';
    }
  }
}

function chooseNext(state: GameState, e: Enemy): void {
  const dir = chase(state, e) ?? wander(state, e);
  if (!dir) return;
  e.facing = dir;
  e.tx += DIRS[dir][0];
  e.ty += DIRS[dir][1];
}

/** First step of the shortest path to the player, if they are close enough to be noticed. */
function chase(state: GameState, e: Enemy): Dir | null {
  const sight = SIGHT[e.kind];
  const prey = state.players.find((p) => p.alive && p.shield === 0);
  if (sight === 0 || !prey) return null;
  const gx = cellOf(prey.x);
  const gy = cellOf(prey.y);
  const seen = new Set([idx(state.width, e.tx, e.ty)]);
  let frontier: Array<{ x: number; y: number; first: Dir | null }> = [{ x: e.tx, y: e.ty, first: null }];
  for (let depth = 0; depth < sight && frontier.length > 0; depth++) {
    const next: typeof frontier = [];
    for (const cur of frontier) {
      for (const dir of DIR_LIST) {
        const x = cur.x + DIRS[dir][0];
        const y = cur.y + DIRS[dir][1];
        const i = idx(state.width, x, y);
        if (seen.has(i) || !canEnter(state, e, x, y)) continue;
        const first = cur.first ?? dir;
        if (x === gx && y === gy) return first;
        seen.add(i);
        next.push({ x, y, first });
      }
    }
    frontier = next;
  }
  return null;
}

/** Keeps going straight and picks a random new direction when blocked (or, now and then, at a junction). */
function wander(state: GameState, e: Enemy): Dir | null {
  const open = DIR_LIST.filter((d) => canEnter(state, e, e.tx + DIRS[d][0], e.ty + DIRS[d][1]));
  if (open.length === 0) return null;
  let r: number;
  [r, state.rng] = nextRandom(state.rng);
  if (open.includes(e.facing) && r < 0.8) return e.facing;
  [r, state.rng] = nextRandom(state.rng);
  return open[Math.floor(r * open.length)];
}

export function touchesEnemy(state: GameState, p: Player): boolean {
  return state.enemies.some((e) => Math.abs(e.x - p.x) < TOUCH && Math.abs(e.y - p.y) < TOUCH);
}

export function burnEnemies(state: GameState): void {
  state.enemies = state.enemies.filter((e) => !state.flames.some((f) => isInCell(e, f.x, f.y)));
}

/** Position of an enemy in cells, for drawing. */
export function enemyCell(e: Enemy): { x: number; y: number } {
  return { x: e.x / UNIT, y: e.y / UNIT };
}
