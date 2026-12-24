import { ADVENTURE_LIVES, BASE_SPEED, SPEED_STEP, START_BOMBS, START_RANGE, TICK_RATE, spawnsFor } from './constants';
import { createEnemy } from './enemies';
import { blankState, createPlayer } from './game';
import { idx } from './grid';
import { nextRandom } from './rng';
import { EnemyKind, GameState, Player, PowerUpKind, Tile } from './types';

type Layout = 'grid' | 'halls' | 'diamond' | 'pockets';

export interface Level {
  name: string;
  /** Taller than wide, to make the most of a phone held upright. */
  width: number;
  height: number;
  layout: Layout;
  density: number;
  enemies: Partial<Record<EnemyKind, number>>;
  /** Power-up guaranteed to be under one of the crates. */
  gift: PowerUpKind;
  seconds: number;
}

export const LEVELS: Level[] = [
  { name: 'Depo', width: 11, height: 11, layout: 'grid', density: 0.35, enemies: { wander: 3 }, gift: 'range', seconds: 180 },
  { name: 'Koridor', width: 11, height: 13, layout: 'halls', density: 0.4, enemies: { wander: 5 }, gift: 'bomb', seconds: 180 },
  { name: 'Pusu', width: 11, height: 13, layout: 'grid', density: 0.4, enemies: { wander: 3, hunter: 1 }, gift: 'kick', seconds: 180 },
  { name: 'Elmas', width: 13, height: 13, layout: 'diamond', density: 0.4, enemies: { wander: 3, hunter: 2 }, gift: 'speed', seconds: 180 },
  { name: 'Sızıntı', width: 11, height: 13, layout: 'pockets', density: 0.5, enemies: { wander: 2, seeper: 2 }, gift: 'remote', seconds: 180 },
  { name: 'Av Sahası', width: 13, height: 15, layout: 'halls', density: 0.42, enemies: { hunter: 4, wander: 2 }, gift: 'bomb', seconds: 200 },
  { name: 'Labirent', width: 13, height: 15, layout: 'pockets', density: 0.5, enemies: { hunter: 3, seeper: 3 }, gift: 'throw', seconds: 200 },
  { name: 'Kazan', width: 13, height: 15, layout: 'diamond', density: 0.45, enemies: { wander: 2, hunter: 4, seeper: 3 }, gift: 'range', seconds: 220 },
];

/** What the player takes along from one level to the next. */
export type Carry = Pick<Player, 'maxBombs' | 'range' | 'speed' | 'kick' | 'throw' | 'remote'> & { lives: number };

/** A fair loadout for starting directly at a level instead of arriving there with collected power-ups. */
export function startingCarry(level: number): Carry {
  const bonus = Math.floor(level / 2);
  return {
    maxBombs: START_BOMBS + bonus,
    range: START_RANGE + bonus,
    speed: BASE_SPEED + SPEED_STEP * Math.min(2, bonus),
    kick: level > 2,
    throw: false,
    remote: false,
    lives: ADVENTURE_LIVES,
  };
}

export function carryFrom(state: GameState): Carry {
  const { maxBombs, range, speed, kick, throw: canThrow, remote } = state.players[0];
  return { maxBombs, range, speed, kick, throw: canThrow, remote, lives: state.lives };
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

  // The exit and the gift each hide under a crate; the exit in the far half of the map.
  const exitSpots = far(Math.floor((w + h) / 2) - 2);
  const [ex, ey] = take(exitSpots);
  state.exit = { x: ex, y: ey };
  state.tiles[idx(w, ex, ey)] = Tile.Block;
  const [gx, gy] = take(far(3).filter(([x, y]) => x !== ex || y !== ey));
  state.tiles[idx(w, gx, gy)] = Tile.Block;
  state.gifts = [{ i: idx(w, gx, gy), kind: def.gift }];

  const dens = far(6).filter(([x, y]) => !(x === ex && y === ey) && !(x === gx && y === gy));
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
  state.lives = lives;
  state.timeLeft = def.seconds * TICK_RATE;
  return state;
}
