import { HALF, UNIT } from './constants';
import { Bomb, Dir, GameState, Player, Tile } from './types';

export const DIRS: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
export const DIR_LIST: Dir[] = ['up', 'down', 'left', 'right'];

export function idx(width: number, x: number, y: number): number {
  return y * width + x;
}

export function cellOf(units: number): number {
  return Math.floor(units / UNIT);
}

export function centerOf(cell: number): number {
  return cell * UNIT + UNIT / 2;
}

export function inBounds(state: Pick<GameState, 'width' | 'height'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.width && y < state.height;
}

export function tileAt(state: GameState, x: number, y: number): number {
  return inBounds(state, x, y) ? state.tiles[idx(state.width, x, y)] : Tile.Wall;
}

/** The bomb lying in a cell. Airborne bombs don't occupy anything. */
export function bombAt(state: GameState, x: number, y: number): Bomb | undefined {
  return state.bombs.find((b) => b.air === 0 && b.x === x && b.y === y);
}

/** Whether a cell blocks the given player (walls, crates, and bombs they can't pass through). */
export function isSolid(state: GameState, cx: number, cy: number, playerId: number): boolean {
  if (tileAt(state, cx, cy) !== Tile.Empty) return true;
  const b = bombAt(state, cx, cy);
  return !!b && !b.pass.includes(playerId);
}

/** Cells that can be walked on at all (ignores pass-through rights). */
export function isWalkable(state: GameState, x: number, y: number): boolean {
  return tileAt(state, x, y) === Tile.Empty && !bombAt(state, x, y);
}

export function overlapsCell(p: Pick<Player, 'x' | 'y'>, cx: number, cy: number): boolean {
  return (
    p.x - HALF < (cx + 1) * UNIT &&
    p.x + HALF > cx * UNIT &&
    p.y - HALF < (cy + 1) * UNIT &&
    p.y + HALF > cy * UNIT
  );
}

export function isInCell(p: Pick<Player, 'x' | 'y'>, cx: number, cy: number): boolean {
  return cellOf(p.x) === cx && cellOf(p.y) === cy;
}

/** Cells a blast from (x, y) covers: a plus that stops at walls and includes the first crate it meets. */
export function blastCells(state: GameState, x: number, y: number, range: number): Array<[number, number]> {
  const cells: Array<[number, number]> = [[x, y]];
  for (const dir of DIR_LIST) {
    const [dx, dy] = DIRS[dir];
    for (let i = 1; i <= range; i++) {
      const tile = tileAt(state, x + dx * i, y + dy * i);
      if (tile === Tile.Wall) break;
      cells.push([x + dx * i, y + dy * i]);
      if (tile === Tile.Block) break;
    }
  }
  return cells;
}
