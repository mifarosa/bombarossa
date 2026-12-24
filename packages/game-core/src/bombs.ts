import {
  BOMB_TIMER,
  FLAME_TTL,
  HALF,
  KICK_SPEED,
  POWERUP_CHANCE,
  REMOTE_TIMER,
  THROW_DISTANCE,
  THROW_TICKS,
  UNIT,
} from './constants';
import { DIRS, DIR_LIST, bombAt, cellOf, idx, inBounds, isInCell, isWalkable, overlapsCell, tileAt } from './grid';
import { nextRandom } from './rng';
import { Bomb, Dir, GameState, Player, PowerUpKind, Tile } from './types';

/** Drop table for crates: the plain upgrades are common, the special abilities rare. */
const DROPS: Array<[PowerUpKind, number]> = [
  ['bomb', 0.3],
  ['range', 0.3],
  ['speed', 0.19],
  ['kick', 0.08],
  ['remote', 0.06],
  ['throw', 0.07],
];

export function placeBomb(state: GameState, p: Player): void {
  const cx = cellOf(p.x);
  const cy = cellOf(p.y);
  const owned = state.bombs.filter((b) => b.owner === p.id).length;
  if (owned >= p.maxBombs || bombAt(state, cx, cy)) return;
  state.bombs.push({
    id: state.nextBombId++,
    owner: p.id,
    x: cx,
    y: cy,
    timer: p.remote ? REMOTE_TIMER : BOMB_TIMER,
    range: p.range,
    pass: playersOn(state, cx, cy),
    remote: p.remote,
    dir: null,
    off: 0,
    air: 0,
    flight: 0,
  });
}

function playersOn(state: GameState, x: number, y: number): number[] {
  return state.players.filter((o) => o.alive && overlapsCell(o, x, y)).map((o) => o.id);
}

/** Second button: throw a bomb if there is one at hand, otherwise set off the remote bombs. */
export function useAction(state: GameState, p: Player): void {
  if (p.throw && throwBomb(state, p)) return;
  if (p.remote) for (const b of state.bombs) if (b.owner === p.id && b.remote && b.air === 0) b.timer = 0;
}

function throwBomb(state: GameState, p: Player): boolean {
  const cx = cellOf(p.x);
  const cy = cellOf(p.y);
  const [dx, dy] = DIRS[p.facing];
  const bomb = bombAt(state, cx, cy) ?? bombAt(state, cx + dx, cy + dy);
  if (!bomb) return false;
  // Lands on the first free cell at throwing distance or beyond; walls and crates in between don't matter.
  for (let d = THROW_DISTANCE; inBounds(state, bomb.x + dx * d, bomb.y + dy * d); d++) {
    const x = bomb.x + dx * d;
    const y = bomb.y + dy * d;
    if (!isWalkable(state, x, y)) continue;
    Object.assign(bomb, { x, y, dir: p.facing, off: 0, air: THROW_TICKS, flight: d, pass: [] });
    return true;
  }
  return false;
}

/** A player with the kick ability who is pressed flush against a bomb sends it sliding. */
export function tryKick(state: GameState, p: Player, dir: Dir): void {
  if (!p.kick) return;
  const [dx, dy] = DIRS[dir];
  const bx = cellOf(p.x) + dx;
  const by = cellOf(p.y) + dy;
  const bomb = bombAt(state, bx, by);
  if (!bomb || bomb.dir || bomb.pass.includes(p.id)) return;
  const edge = dx !== 0 ? p.x + dx * HALF : p.y + dy * HALF;
  const border = dx !== 0 ? (dx > 0 ? bx : bx + 1) * UNIT : (dy > 0 ? by : by + 1) * UNIT;
  if (edge !== border || !canSlideInto(state, bx + dx, by + dy)) return;
  bomb.dir = dir;
  bomb.off = 0;
}

function canSlideInto(state: GameState, x: number, y: number): boolean {
  return (
    isWalkable(state, x, y) &&
    !state.players.some((p) => p.alive && isInCell(p, x, y)) &&
    !state.enemies.some((e) => isInCell(e, x, y))
  );
}

export function moveBombs(state: GameState): void {
  for (const b of state.bombs) {
    if (b.air > 0) {
      if (--b.air === 0) land(state, b);
    } else if (b.dir) {
      slide(state, b, b.dir);
    }
  }
}

function land(state: GameState, b: Bomb): void {
  b.dir = null;
  b.flight = 0;
  b.pass = playersOn(state, b.x, b.y);
  const occupied = state.bombs.some((o) => o !== b && o.air === 0 && o.x === b.x && o.y === b.y);
  if (occupied) b.timer = 0; // came down on another bomb
}

function slide(state: GameState, b: Bomb, dir: Dir): void {
  const [dx, dy] = DIRS[dir];
  const next = b.off + KICK_SPEED;
  const reachesCentre = b.off <= 0 && next >= 0;
  const entersNextCell = next >= UNIT / 2;
  if ((reachesCentre || entersNextCell) && !canSlideInto(state, b.x + dx, b.y + dy)) {
    b.dir = null;
    b.off = 0;
    return;
  }
  b.off = next;
  if (entersNextCell) {
    b.x += dx;
    b.y += dy;
    b.off -= UNIT;
    b.pass = playersOn(state, b.x, b.y);
  }
}

export function addFlame(state: GameState, x: number, y: number): void {
  const existing = state.flames.find((f) => f.x === x && f.y === y);
  if (existing) existing.ttl = FLAME_TTL;
  else state.flames.push({ x, y, ttl: FLAME_TTL });
}

export function explodeDueBombs(state: GameState): void {
  const queue: Bomb[] = state.bombs.filter((b) => b.timer <= 0 && b.air === 0);
  if (queue.length === 0) return;
  const exploded = new Set<number>();

  while (queue.length > 0) {
    const bomb = queue.shift()!;
    if (exploded.has(bomb.id)) continue;
    exploded.add(bomb.id);
    addFlame(state, bomb.x, bomb.y);

    for (const dir of DIR_LIST) {
      const [dx, dy] = DIRS[dir];
      for (let i = 1; i <= bomb.range; i++) {
        const x = bomb.x + dx * i;
        const y = bomb.y + dy * i;
        const tile = tileAt(state, x, y);
        if (tile === Tile.Wall) break;

        addFlame(state, x, y);

        if (tile === Tile.Block) {
          destroyBlock(state, x, y);
          break; // flames never pass through a crate
        }
        const other = bombAt(state, x, y);
        if (other) {
          queue.push(other); // chain reaction
          break;
        }
        // Flames destroy power-ups lying in their way.
        state.powerUps = state.powerUps.filter((u) => !(u.x === x && u.y === y));
      }
    }
  }
  state.bombs = state.bombs.filter((b) => !exploded.has(b.id));
}

function destroyBlock(state: GameState, x: number, y: number): void {
  const i = idx(state.width, x, y);
  state.tiles[i] = Tile.Empty;
  if (state.exit && state.exit.x === x && state.exit.y === y) return; // the exit was under this one
  if (state.chicks.some((c) => c.i === i)) return; // a chick was hiding here
  const gift = state.gifts.find((g) => g.i === i);
  if (gift) {
    state.powerUps.push({ x, y, kind: gift.kind });
    return;
  }
  let r: number;
  [r, state.rng] = nextRandom(state.rng);
  if (r < POWERUP_CHANCE) {
    let k: number;
    [k, state.rng] = nextRandom(state.rng);
    state.powerUps.push({ x, y, kind: pickDrop(k) });
  }
}

function pickDrop(roll: number): PowerUpKind {
  let acc = 0;
  for (const [kind, weight] of DROPS) {
    acc += weight;
    if (roll < acc) return kind;
  }
  return 'bomb';
}
