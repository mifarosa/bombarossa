import { DIRS, DIR_LIST, cellOf, idx, inBounds, isWalkable } from './game';
import { Dir, GameState, Input, NO_INPUT, Tile } from './types';

/** How long (ticks) a cell where bombing was unsafe stays off-limits as a bomb spot. */
const UNSAFE_TICKS = 90;
/** Give up on a target we have been walking to for this long (ticks). */
const TARGET_TIMEOUT = 450;
/** A target that stopped qualifying (e.g. the enemy it was next to moved) is still walked to for this long (ticks). */
const TARGET_GRACE = 20;

interface Cell {
  x: number;
  y: number;
}

/** Memory that makes a bot commit to decisions instead of re-deciding (and dithering) every tick. */
interface Brain {
  target: Cell | null;
  targetSince: number;
  flee: Cell | null;
  /** cell index -> tick until which it must not be used as a bomb spot. */
  unsafe: Map<number, number>;
}

// Bots are called as plain functions with the live game state; the state object keeps its identity
// for the whole match, so it is a safe key for per-bot memory.
const brains = new WeakMap<GameState, Map<number, Brain>>();

function brainFor(state: GameState, id: number): Brain {
  let perState = brains.get(state);
  if (!perState) brains.set(state, (perState = new Map()));
  let brain = perState.get(id);
  if (!brain) perState.set(id, (brain = { target: null, targetSince: 0, flee: null, unsafe: new Map() }));
  return brain;
}

/** Cells that are on fire now or will be hit by a bomb (optionally a hypothetical one). */
function dangerCells(
  state: GameState,
  extra?: { x: number; y: number; range: number },
): Set<number> {
  const danger = new Set<number>();
  for (const f of state.flames) danger.add(idx(state.width, f.x, f.y));
  const bombs = state.bombs.map((b) => ({ x: b.x, y: b.y, range: b.range }));
  if (extra) bombs.push(extra);
  // Every bomb's whole blast area counts, so chain reactions are covered too: a bomb that sits in
  // another bomb's blast adds its own area regardless of whose timer runs out first.
  for (const b of bombs) {
    danger.add(idx(state.width, b.x, b.y));
    for (const dir of DIR_LIST) {
      const [dx, dy] = DIRS[dir];
      for (let i = 1; i <= b.range; i++) {
        const x = b.x + dx * i;
        const y = b.y + dy * i;
        if (!inBounds(state, x, y) || state.tiles[idx(state.width, x, y)] !== Tile.Empty) break;
        danger.add(idx(state.width, x, y));
      }
    }
  }
  return danger;
}

/**
 * Breadth-first search from (sx, sy). Returns the first direction of the shortest path to a cell
 * satisfying `goal` together with that cell, or null. With `allowStart` the start cell itself may be
 * the answer (dir null).
 */
function search(
  state: GameState,
  sx: number,
  sy: number,
  goal: (x: number, y: number) => boolean,
  canEnter: (x: number, y: number) => boolean,
  allowStart = false,
): { dir: Dir | null; x: number; y: number } | null {
  if (allowStart && goal(sx, sy)) return { dir: null, x: sx, y: sy };
  const seen = new Set<number>([idx(state.width, sx, sy)]);
  const queue: Array<{ x: number; y: number; first: Dir | null }> = [{ x: sx, y: sy, first: null }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.first && goal(cur.x, cur.y)) return { dir: cur.first, x: cur.x, y: cur.y };
    for (const dir of DIR_LIST) {
      const [dx, dy] = DIRS[dir];
      const x = cur.x + dx;
      const y = cur.y + dy;
      if (!inBounds(state, x, y) || seen.has(idx(state.width, x, y)) || !canEnter(x, y)) continue;
      seen.add(idx(state.width, x, y));
      queue.push({ x, y, first: cur.first ?? dir });
    }
  }
  return null;
}

/** A cell worth standing on to bomb: next to a soft block, or next to / on top of an enemy. */
function hasTarget(state: GameState, id: number, x: number, y: number): boolean {
  // Players can share a cell; without this two bots on the same cell each walk to the neighbour
  // "to get next to" the other one, forever, in lockstep.
  if (state.players.some((p) => p.alive && p.id !== id && cellOf(p.x) === x && cellOf(p.y) === y)) return true;
  for (const dir of DIR_LIST) {
    const [dx, dy] = DIRS[dir];
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(state, nx, ny)) continue;
    if (state.tiles[idx(state.width, nx, ny)] === Tile.Block) return true;
    if (state.players.some((p) => p.alive && p.id !== id && cellOf(p.x) === nx && cellOf(p.y) === ny)) return true;
  }
  return false;
}

/**
 * Deterministic bot with memory.
 *  1. In danger: run to the nearest safe cell (and keep running to the same one).
 *  2. Otherwise: bomb when standing next to a block/enemy and an escape exists.
 *  3. Otherwise walk to one chosen target cell and stay committed to it; if the bomb limit is
 *     reached, wait there instead of wandering off to the next candidate.
 */
export function botInput(state: GameState, id: number): Input {
  const me = state.players[id];
  if (!me || !me.alive || state.over) return NO_INPUT;
  const brain = brainFor(state, id);
  const w = state.width;

  const cx = cellOf(me.x);
  const cy = cellOf(me.y);
  const here = idx(w, cx, cy);
  const danger = dangerCells(state);
  const walkable = (x: number, y: number) => isWalkable(state, x, y);
  const noFlame = (x: number, y: number) => walkable(x, y) && !state.flames.some((f) => f.x === x && f.y === y);

  for (const [k, until] of brain.unsafe) if (until <= state.tick) brain.unsafe.delete(k);

  // 1) danger: flee, committed to one safe cell
  if (danger.has(here)) {
    brain.target = null;
    let f = brain.flee;
    if (!f || danger.has(idx(w, f.x, f.y)) || !walkable(f.x, f.y)) {
      const found = search(state, cx, cy, (x, y) => !danger.has(idx(w, x, y)), noFlame);
      f = found ? { x: found.x, y: found.y } : null;
    }
    brain.flee = f;
    if (!f) return NO_INPUT;
    const step = search(state, cx, cy, (x, y) => x === f!.x && y === f!.y, noFlame);
    return { dir: step ? step.dir : null, bomb: false };
  }
  brain.flee = null;

  // 2) bomb here if it is useful and we can get away
  const owned = state.bombs.filter((b) => b.owner === id).length;
  const canBomb = owned < me.maxBombs;
  if (canBomb && hasTarget(state, id, cx, cy) && !brain.unsafe.has(here)) {
    const after = dangerCells(state, { x: cx, y: cy, range: me.range });
    const escape = search(state, cx, cy, (x, y) => !after.has(idx(w, x, y)), walkable);
    if (escape) {
      brain.target = null;
      return { dir: null, bomb: true };
    }
    brain.unsafe.set(here, state.tick + UNSAFE_TICKS);
  }

  // 3) keep (or pick) a target cell
  const qualifies = (x: number, y: number) =>
    hasTarget(state, id, x, y) && !danger.has(idx(w, x, y)) && !brain.unsafe.has(idx(w, x, y));
  const stillGood = (t: Cell | null): t is Cell => {
    if (!t) return false;
    const arrived = t.x === cx && t.y === cy;
    if (!arrived && !walkable(t.x, t.y)) return false;
    if (danger.has(idx(w, t.x, t.y)) || brain.unsafe.has(idx(w, t.x, t.y))) return false;
    return hasTarget(state, id, t.x, t.y) || (!arrived && state.tick - brain.targetSince < TARGET_GRACE);
  };

  if (brain.target && state.tick - brain.targetSince > TARGET_TIMEOUT && !(brain.target.x === cx && brain.target.y === cy)) {
    brain.unsafe.set(idx(w, brain.target.x, brain.target.y), state.tick + UNSAFE_TICKS);
    brain.target = null;
  }
  if (!stillGood(brain.target)) {
    const found = search(state, cx, cy, qualifies, (x, y) => walkable(x, y) && !danger.has(idx(w, x, y)), true);
    brain.target = found ? { x: found.x, y: found.y } : null;
    brain.targetSince = state.tick;
  }
  const target = brain.target;
  if (!target) return NO_INPUT;
  if (target.x === cx && target.y === cy) return NO_INPUT; // arrived: wait for the bomb limit / timer

  const path = search(
    state,
    cx,
    cy,
    (x, y) => x === target.x && y === target.y,
    (x, y) => walkable(x, y) && !danger.has(idx(w, x, y)),
  );
  if (!path) {
    brain.unsafe.set(idx(w, target.x, target.y), state.tick + UNSAFE_TICKS);
    brain.target = null;
    return NO_INPUT;
  }
  return { dir: path.dir, bomb: false };
}
