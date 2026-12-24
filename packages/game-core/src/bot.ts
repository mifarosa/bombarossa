import { BOMB_TIMER, UNIT } from './constants';
import { DIRS, DIR_LIST, blastCells, cellOf, idx, inBounds, isInCell, isWalkable, tileAt } from './grid';
import { doomedCells } from './shrink';
import { Dir, GameState, Input, NO_INPUT, Player, PowerUp, Tile } from './types';

export type BotSkill = 'easy' | 'normal' | 'hard';

interface Traits {
  /** Pause between two bombs, in ticks. */
  bombPause: number;
  /** How far (steps) it walks for a power-up. */
  lootRange: number;
  /** Works out how soon chained bombs will go off before trusting an escape route. */
  readsFuses: boolean;
  /** Goes after players: bombs lines they stand in and spots that cut off their escape. */
  hunts: boolean;
}

const TRAITS: Record<BotSkill, Traits> = {
  easy: { bombPause: 75, lootRange: 2, readsFuses: false, hunts: false },
  normal: { bombPause: 50, lootRange: 4, readsFuses: false, hunts: false },
  hard: { bombPause: 0, lootRange: 9, readsFuses: true, hunts: true },
};

/** Bots leave cells this many drops before a wall lands on them. */
const SHRINK_LOOKAHEAD = 9;
/** Hunters go for a rival they can reach within this many steps before looking at crates. */
const HUNT_RANGE = 7;
/** Safety margin when timing an escape. */
const REACTION_TICKS = 6;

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
  lastBombAt: number;
}

// Bots are called as plain functions with the live game state; the state object keeps its identity
// for the whole match, so it is a safe key for per-bot memory.
const brains = new WeakMap<GameState, Map<number, Brain>>();

function brainFor(state: GameState, id: number): Brain {
  let perState = brains.get(state);
  if (!perState) brains.set(state, (perState = new Map()));
  let brain = perState.get(id);
  if (!brain) perState.set(id, (brain = { target: null, targetSince: 0, flee: null, unsafe: new Map(), lastBombAt: -1000 }));
  return brain;
}

/** Cells that are on fire, in a bomb's blast (optionally a hypothetical one too), or about to be crushed. */
function dangerCells(state: GameState, extra?: { x: number; y: number; range: number }): Set<number> {
  const danger = new Set<number>();
  const mark = (x: number, y: number) => danger.add(idx(state.width, x, y));
  for (const f of state.flames) mark(f.x, f.y);
  for (const [x, y] of doomedCells(state, SHRINK_LOOKAHEAD)) mark(x, y);
  // Every bomb's whole blast area counts, so chain reactions are covered too: a bomb that sits in
  // another bomb's blast adds its own area regardless of whose timer runs out first.
  for (const b of extra ? [...state.bombs, extra] : state.bombs) {
    for (const [x, y] of blastCells(state, b.x, b.y, b.range)) mark(x, y);
  }
  for (const b of state.bombs) if (b.dir && b.air === 0) markSlidePath(state, b.x, b.y, b.dir, mark);
  return danger;
}

/** Ticks until a cell is hit, counting chain reactions: a bomb goes off with the first one that reaches it. */
function ticksUntilHit(state: GameState, x: number, y: number, extra: { x: number; y: number; range: number }): number {
  const bombs = [...state.bombs, { ...extra, timer: BOMB_TIMER }].map((b) => ({
    x: b.x,
    y: b.y,
    timer: b.timer,
    blast: blastCells(state, b.x, b.y, b.range),
  }));
  const reaches = (b: (typeof bombs)[number], cx: number, cy: number) => b.blast.some(([bx, by]) => bx === cx && by === cy);
  // Soonest first, so one pass settles every chain.
  const open = new Set(bombs);
  while (open.size > 0) {
    const first = [...open].reduce((a, b) => (b.timer < a.timer ? b : a));
    open.delete(first);
    for (const b of open) if (reaches(first, b.x, b.y)) b.timer = Math.min(b.timer, first.timer);
  }
  return Math.min(Infinity, ...bombs.filter((b) => reaches(b, x, y)).map((b) => b.timer));
}

/** A sliding bomb may stop anywhere ahead of it. */
function markSlidePath(state: GameState, x: number, y: number, dir: Dir, mark: (x: number, y: number) => void): void {
  const [dx, dy] = DIRS[dir];
  for (let i = 1; isWalkable(state, x + dx * i, y + dy * i); i++) mark(x + dx * i, y + dy * i);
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
): { dir: Dir | null; x: number; y: number; steps: number } | null {
  if (allowStart && goal(sx, sy)) return { dir: null, x: sx, y: sy, steps: 0 };
  const seen = new Set<number>([idx(state.width, sx, sy)]);
  const queue: Array<{ x: number; y: number; first: Dir | null; steps: number }> = [
    { x: sx, y: sy, first: null, steps: 0 },
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.first && goal(cur.x, cur.y)) return { dir: cur.first, x: cur.x, y: cur.y, steps: cur.steps };
    for (const dir of DIR_LIST) {
      const [dx, dy] = DIRS[dir];
      const x = cur.x + dx;
      const y = cur.y + dy;
      if (!inBounds(state, x, y) || seen.has(idx(state.width, x, y)) || !canEnter(x, y)) continue;
      seen.add(idx(state.width, x, y));
      queue.push({ x, y, first: cur.first ?? dir, steps: cur.steps + 1 });
    }
  }
  return null;
}

const nextToRival = (state: GameState, id: number, x: number, y: number) =>
  rivals(state, id).some((p) => Math.abs(cellOf(p.x) - x) + Math.abs(cellOf(p.y) - y) <= 1);

const rivals = (state: GameState, id: number) => state.players.filter((p) => p.alive && p.id !== id);

/** A cell worth bombing from: next to a crate, or next to / on top of a rival. */
function hasTarget(state: GameState, id: number, x: number, y: number): boolean {
  // Players can share a cell; without this two bots on the same cell each walk to the neighbour
  // "to get next to" the other one, forever, in lockstep.
  const others = rivals(state, id);
  if (others.some((p) => isInCell(p, x, y))) return true;
  return DIR_LIST.some((dir) => {
    const nx = x + DIRS[dir][0];
    const ny = y + DIRS[dir][1];
    return tileAt(state, nx, ny) === Tile.Block || others.some((p) => isInCell(p, nx, ny));
  });
}

/** Whether a bomb at (x, y) would reach a rival who then has nowhere left to go. */
function trapsRival(state: GameState, id: number, x: number, y: number, after: Set<number>): boolean {
  const free = (cx: number, cy: number) => isWalkable(state, cx, cy) && !(cx === x && cy === y);
  return rivals(state, id).some((p) => {
    const px = cellOf(p.x);
    const py = cellOf(p.y);
    if (!after.has(idx(state.width, px, py))) return false;
    return !search(state, px, py, (cx, cy) => !after.has(idx(state.width, cx, cy)), free, true);
  });
}

/**
 * Deterministic bot with memory.
 *  1. In danger: run to the nearest safe cell (and keep running to the same one).
 *  2. Set off remote bombs once clear of them.
 *  3. Bomb when it is useful here and an escape exists.
 *  4. Fetch a nearby power-up.
 *  5. Walk to one chosen target cell and stay committed to it; if the bomb limit is reached,
 *     wait there instead of wandering off to the next candidate.
 */
export function botInput(state: GameState, id: number, skill: BotSkill = 'normal'): Input {
  const me = state.players[id];
  if (!me || !me.alive || state.over) return NO_INPUT;
  const brain = brainFor(state, id);
  const cx = cellOf(me.x);
  const cy = cellOf(me.y);
  const danger = dangerCells(state);

  for (const [k, until] of brain.unsafe) if (until <= state.tick) brain.unsafe.delete(k);

  if (danger.has(idx(state.width, cx, cy))) {
    brain.target = null;
    return flee(state, brain, cx, cy, danger);
  }
  brain.flee = null;

  if (me.remote && state.bombs.some((b) => b.owner === id && b.remote && b.air === 0)) {
    return { dir: null, bomb: false, action: true };
  }
  if (wantsToBomb(state, me, brain, cx, cy, TRAITS[skill])) {
    brain.target = null;
    brain.lastBombAt = state.tick;
    return { dir: null, bomb: true };
  }
  const loot = lootDirection(state, cx, cy, danger, TRAITS[skill].lootRange);
  if (loot) return { dir: loot, bomb: false };
  return { dir: walkToTarget(state, id, brain, cx, cy, danger, TRAITS[skill].hunts), bomb: false };
}

function flee(state: GameState, brain: Brain, cx: number, cy: number, danger: Set<number>): Input {
  const noFlame = (x: number, y: number) =>
    isWalkable(state, x, y) && !state.flames.some((f) => f.x === x && f.y === y);
  let to = brain.flee;
  if (!to || danger.has(idx(state.width, to.x, to.y)) || !isWalkable(state, to.x, to.y)) {
    to = search(state, cx, cy, (x, y) => !danger.has(idx(state.width, x, y)), noFlame);
  }
  brain.flee = to && { x: to.x, y: to.y };
  if (!to) return NO_INPUT;
  const { x: fx, y: fy } = to;
  const path = search(state, cx, cy, (x, y) => x === fx && y === fy, noFlame);
  return { dir: path ? path.dir : null, bomb: false };
}

function wantsToBomb(state: GameState, me: Player, brain: Brain, cx: number, cy: number, traits: Traits): boolean {
  const w = state.width;
  const here = idx(w, cx, cy);
  const owned = state.bombs.filter((b) => b.owner === me.id).length;
  if (owned >= me.maxBombs || state.tick - brain.lastBombAt < traits.bombPause || brain.unsafe.has(here)) return false;

  const useful = hasTarget(state, me.id, cx, cy);
  if (!useful && !traits.hunts) return false;
  const after = dangerCells(state, { x: cx, y: cy, range: me.range });
  if (!useful && !trapsRival(state, me.id, cx, cy, after)) return false;

  const escape = search(state, cx, cy, (x, y) => !after.has(idx(w, x, y)), (x, y) => isWalkable(state, x, y));
  const ticksNeeded = escape ? ((escape.steps + 0.5) * UNIT) / me.speed + REACTION_TICKS : Infinity;
  const inTime = !traits.readsFuses || ticksNeeded < ticksUntilHit(state, cx, cy, { x: cx, y: cy, range: me.range });
  if (escape && inTime) return true;
  brain.unsafe.set(here, state.tick + (escape ? 15 : UNSAFE_TICKS));
  return false;
}

function lootDirection(state: GameState, cx: number, cy: number, danger: Set<number>, range: number): Dir | null {
  const near = (u: PowerUp) => Math.abs(u.x - cx) + Math.abs(u.y - cy) <= range;
  const loot = state.powerUps.filter(near);
  if (loot.length === 0) return null;
  const path = search(
    state,
    cx,
    cy,
    (x, y) => loot.some((u) => u.x === x && u.y === y),
    (x, y) => isWalkable(state, x, y) && !danger.has(idx(state.width, x, y)),
  );
  return path && path.steps <= range ? path.dir : null;
}

function walkToTarget(
  state: GameState,
  id: number,
  brain: Brain,
  cx: number,
  cy: number,
  danger: Set<number>,
  hunts: boolean,
): Dir | null {
  const w = state.width;
  const usable = (x: number, y: number) => !danger.has(idx(w, x, y)) && !brain.unsafe.has(idx(w, x, y));
  const safeStep = (x: number, y: number) => isWalkable(state, x, y) && !danger.has(idx(w, x, y));
  const isHere = (t: Cell) => t.x === cx && t.y === cy;

  const stillGood = (t: Cell): boolean => {
    if (!usable(t.x, t.y) || (!isHere(t) && !isWalkable(state, t.x, t.y))) return false;
    return hasTarget(state, id, t.x, t.y) || (!isHere(t) && state.tick - brain.targetSince < TARGET_GRACE);
  };

  if (brain.target && !isHere(brain.target) && state.tick - brain.targetSince > TARGET_TIMEOUT) {
    brain.unsafe.set(idx(w, brain.target.x, brain.target.y), state.tick + UNSAFE_TICKS);
    brain.target = null;
  }
  if (!brain.target || !stillGood(brain.target)) {
    const prey = hunts
      ? search(state, cx, cy, (x, y) => usable(x, y) && nextToRival(state, id, x, y), safeStep, true)
      : null;
    const found =
      prey && prey.steps <= HUNT_RANGE
        ? prey
        : search(state, cx, cy, (x, y) => usable(x, y) && hasTarget(state, id, x, y), safeStep, true);
    brain.target = found && { x: found.x, y: found.y };
    brain.targetSince = state.tick;
  }
  const target = brain.target;
  if (!target || isHere(target)) return null; // nothing to do, or arrived: wait for the bomb limit

  const path = search(state, cx, cy, (x, y) => x === target.x && y === target.y, safeStep);
  if (path) return path.dir;
  brain.unsafe.set(idx(w, target.x, target.y), state.tick + UNSAFE_TICKS);
  brain.target = null;
  return null;
}
