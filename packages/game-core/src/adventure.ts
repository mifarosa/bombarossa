import { ADVENTURE_LIVES, BASE_SPEED, SPEED_STEP, START_BOMBS, START_RANGE, TICK_RATE, spawnsFor } from './constants';
import { bossSpots, createBoss } from './boss';
import { createEnemy } from './enemies';
import { blankState, createPlayer } from './game';
import { centerOf, idx } from './grid';
import { LEVELS, type Layout } from './levels';
import { nextRandom } from './rng';
import { EnemyKind, GameState, Player, Tile } from './types';

/** What the player takes along from one level to the next. */
export type Carry = Pick<Player, 'maxBombs' | 'range' | 'speed' | 'kick' | 'throw' | 'remote'> & { lives: number };

/** A fair loadout for starting directly at a level instead of arriving there with collected power-ups. */
export function startingCarry(level: number): Carry {
  const bonus = Math.min(3, Math.floor(level / 3));
  return {
    maxBombs: START_BOMBS + bonus,
    range: START_RANGE + bonus,
    speed: BASE_SPEED + SPEED_STEP * Math.min(2, bonus),
    kick: level > 3,
    throw: false,
    remote: false,
    lives: ADVENTURE_LIVES,
  };
}

export function carryFrom(state: GameState): Carry {
  const { maxBombs, range, speed, kick, throw: canThrow, remote } = state.players[0];
  return { maxBombs, range, speed, kick, throw: canThrow, remote, lives: state.lives };
}

/** The better of two loadouts, ability by ability. */
export function bestCarry(a: Carry, b: Carry): Carry {
  return {
    maxBombs: Math.max(a.maxBombs, b.maxBombs),
    range: Math.max(a.range, b.range),
    speed: Math.max(a.speed, b.speed),
    kick: a.kick || b.kick,
    throw: a.throw || b.throw,
    remote: a.remote || b.remote,
    lives: Math.max(a.lives, b.lives),
  };
}

/** Which of the usual pillar positions (even, even) a layout keeps. Any subset leaves the map connected. */
function keepsPillar(layout: Layout, x: number, y: number, w: number, h: number): boolean {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  switch (layout) {
    case 'grid':
      return true;
    case 'halls':
      return y % 4 === 2;
    case 'diamond':
      return Math.abs(x - cx) + Math.abs(y - cy) > 3;
    case 'arena': {
      // Room for a giant: only the four spots between the boss's landing places.
      const middle = (a: number, c: number) => Math.abs(a - c) <= 1;
      return (middle(x, cx) && (y === 2 || y === h - 3)) || (middle(y, cy) && (x === 2 || x === w - 3));
    }
    case 'pockets':
      return (x + y) % 4 === 0 || x === cx;
  }
}

/** Level index is 0-based. */
export function createAdventure(seed: number, level: number, carry: Carry = startingCarry(level)): GameState {
  const def = LEVELS[level];
  if (!def) throw new Error(`no such level: ${level}`);
  const { width: w, height: h } = def;
  const state = blankState(w, h, new Array(w * h).fill(Tile.Empty), seed >>> 0);
  const random = (): number => {
    let r: number;
    [r, state.rng] = nextRandom(state.rng);
    return r;
  };
  const [sx, sy] = spawnsFor(w, h)[0];

  const open: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const pillar = x % 2 === 0 && y % 2 === 0 && keepsPillar(def.layout, x, y, w, h);
      if (border || pillar) state.tiles[idx(w, x, y)] = Tile.Wall;
      else if (Math.abs(x - sx) + Math.abs(y - sy) > 1) open.push([x, y]);
    }
  }
  for (const [x, y] of open) if (random() < def.density) state.tiles[idx(w, x, y)] = Tile.Block;

  const far = (min: number) => open.filter(([x, y]) => Math.abs(x - sx) + Math.abs(y - sy) >= min);
  const take = (cells: Array<[number, number]>) => cells.splice(Math.floor(random() * cells.length), 1)[0];

  const hide = (cells: Array<[number, number]>): [number, number] => {
    const [x, y] = take(cells);
    state.tiles[idx(w, x, y)] = Tile.Block;
    used.add(idx(w, x, y));
    return [x, y];
  };
  const used = new Set<number>();
  const unused = (min: number) => far(min).filter(([x, y]) => !used.has(idx(w, x, y)));

  if (def.goal === 'boss') {
    const [bx, by] = bossSpots(w, h)[2];
    state.boss = createBoss(bx, by);
    for (const [x, y] of open) {
      if (Math.abs(x - bx) <= 2 && Math.abs(y - by) <= 2) {
        state.tiles[idx(w, x, y)] = Tile.Empty;
        used.add(idx(w, x, y));
      }
    }
  }
  if (def.goal === 'clear' || def.goal === 'rescue') {
    // In the far half of the map: a hidden exit, or a nest that is there for all to see.
    const [x, y] = hide(unused(Math.floor((w + h) / 2) - 2));
    state.exit = { x, y };
    if (def.goal === 'rescue') state.tiles[idx(w, x, y)] = Tile.Empty;
  }
  for (let n = 0; n < (def.chicks ?? 0); n++) {
    const [x, y] = hide(unused(4));
    state.chicks.push({ x: centerOf(x), y: centerOf(y), i: idx(w, x, y), line: -1 });
  }
  const [gx, gy] = hide(unused(3));
  state.gifts = [{ i: idx(w, gx, gy), kind: def.gift }];

  const dens = unused(6);
  for (const [kind, count] of Object.entries(def.enemies) as Array<[EnemyKind, number]>) {
    for (let n = 0; n < count; n++) {
      const [x, y] = take(dens);
      state.tiles[idx(w, x, y)] = Tile.Empty;
      state.enemies.push(createEnemy(state.enemies.length, kind, x, y));
    }
  }

  const { lives, ...stats } = carry;
  state.players = [{ ...createPlayer(0, sx, sy), ...stats }];
  state.mode = 'adventure';
  state.level = level;
  state.goal = def.goal;
  state.lives = lives;
  state.timeLeft = def.seconds * TICK_RATE;
  return state;
}
