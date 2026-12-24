import { HALF, SHRINK_INTERVAL, SHRINK_START, SHRINK_WARN, UNIT } from './constants';
import { cellOf, idx, isInCell, overlapsCell } from './grid';
import { GameState, Tile } from './types';

const spirals = new Map<string, Array<[number, number]>>();

/** Every open cell of the arena in the order walls drop on it: clockwise from the top-left, inwards. */
export function shrinkOrder(width: number, height: number): Array<[number, number]> {
  const key = `${width}x${height}`;
  let order = spirals.get(key);
  if (order) return order;
  order = [];
  let [x0, y0, x1, y1] = [1, 1, width - 2, height - 2];
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) order.push([x, y0]);
    for (let y = y0 + 1; y <= y1; y++) order.push([x1, y]);
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) order.push([x, y1]);
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) order.push([x0, y]);
    x0++;
    y0++;
    x1--;
    y1--;
  }
  order = order.filter(([x, y]) => !(x % 2 === 0 && y % 2 === 0)); // pillars are walls already
  spirals.set(key, order);
  return order;
}

export function isShrinking(state: Pick<GameState, 'mode' | 'timeLeft'>): boolean {
  return state.mode === 'battle' && state.timeLeft >= 0 && state.timeLeft <= SHRINK_START;
}

/** The next cells to be crushed, soonest first. Empty unless the arena is shrinking. */
export function doomedCells(state: GameState, count = SHRINK_WARN): Array<[number, number]> {
  if (!isShrinking(state)) return [];
  return shrinkOrder(state.width, state.height).slice(state.shrunk, state.shrunk + count);
}

/** Drops the next wall when it is due, crushing whatever is there. */
export function shrinkArena(state: GameState): void {
  if (!isShrinking(state)) return;
  const due = Math.floor((SHRINK_START - state.timeLeft) / SHRINK_INTERVAL);
  const order = shrinkOrder(state.width, state.height);
  while (state.shrunk < Math.min(due, order.length)) {
    const [x, y] = order[state.shrunk++];
    dropWall(state, x, y);
  }
}

function dropWall(state: GameState, x: number, y: number): void {
  state.tiles[idx(state.width, x, y)] = Tile.Wall;
  state.bombs = state.bombs.filter((b) => b.x !== x || b.y !== y);
  state.flames = state.flames.filter((f) => f.x !== x || f.y !== y);
  state.powerUps = state.powerUps.filter((u) => u.x !== x || u.y !== y);
  for (const p of state.players) {
    if (!p.alive || !overlapsCell(p, x, y)) continue;
    if (isInCell(p, x, y)) {
      p.alive = false;
      p.moving = false;
      continue;
    }
    // Only the edge of the body was under it: push them out so nobody ends up inside a wall.
    const side = cellOf(p.x) - x;
    if (side !== 0) p.x = side < 0 ? x * UNIT - HALF : (x + 1) * UNIT + HALF;
    else p.y = cellOf(p.y) < y ? y * UNIT - HALF : (y + 1) * UNIT + HALF;
  }
}
