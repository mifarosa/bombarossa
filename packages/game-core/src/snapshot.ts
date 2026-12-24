import { Dir, GameState, POWERUP_KINDS, Player } from './types';

const FACINGS: Dir[] = ['up', 'down', 'left', 'right'];
const ABILITIES = ['kick', 'throw', 'remote'] as const;

/**
 * Compact network snapshot of everything that changes during a match. Static
 * data (map layout, names) travels once in the `start` message; changed tiles
 * are sent as they change. Rows are plain number arrays to keep the JSON small.
 *
 *   p: [id, x, y, alive, facing, moving, maxBombs, range, speed, ack, abilityMask]
 *   b: [id, x, y, timer, owner, passMask, range, remote, dir (-1 = none), off, air, flight]
 *   f: [x, y, ttl]
 *   u: [x, y, kind]
 *   d: [tileIndex, tile]
 */
export interface Snapshot {
  k: number;
  p: number[][];
  b: number[][];
  f: number[][];
  u: number[][];
  d: number[][];
  /** Clock and progress of the shrinking arena. */
  l: number;
  s: number;
  o: 0 | 1;
  w: number; // winner id, -1 for none
}

const abilityMask = (p: Player) => ABILITIES.reduce((m, a, i) => (p[a] ? m | (1 << i) : m), 0);

/** `changed` are the tiles that changed since the previous snapshot (see `changedTiles`). */
export function makeSnapshot(state: GameState, changed: number[][], acks: Record<number, number> = {}): Snapshot {
  return {
    k: state.tick,
    p: state.players.map((p) => [
      p.id,
      p.x,
      p.y,
      p.alive ? 1 : 0,
      FACINGS.indexOf(p.facing),
      p.moving ? 1 : 0,
      p.maxBombs,
      p.range,
      p.speed,
      acks[p.id] ?? 0,
      abilityMask(p),
    ]),
    b: state.bombs.map((b) => [
      b.id,
      b.x,
      b.y,
      b.timer,
      b.owner,
      b.pass.reduce((m, id) => m | (1 << id), 0),
      b.range,
      b.remote ? 1 : 0,
      b.dir ? FACINGS.indexOf(b.dir) : -1,
      b.off,
      b.air,
      b.flight,
    ]),
    f: state.flames.map((f) => [f.x, f.y, f.ttl]),
    u: state.powerUps.map((u) => [u.x, u.y, POWERUP_KINDS.indexOf(u.kind)]),
    d: changed,
    l: state.timeLeft,
    s: state.shrunk,
    o: state.over ? 1 : 0,
    w: state.winner ?? -1,
  };
}

/** Applies a snapshot to a client-side copy of the state. Returns the acknowledged input seq per player. */
export function applySnapshot(state: GameState, s: Snapshot): Record<number, number> {
  const acks: Record<number, number> = {};
  state.tick = s.k;
  for (const row of s.p) {
    const p = state.players[row[0]];
    if (!p) continue;
    p.x = row[1];
    p.y = row[2];
    p.alive = row[3] === 1;
    p.facing = FACINGS[row[4]] ?? 'down';
    p.moving = row[5] === 1;
    p.maxBombs = row[6];
    p.range = row[7];
    p.speed = row[8];
    acks[p.id] = row[9];
    ABILITIES.forEach((a, i) => (p[a] = (row[10] & (1 << i)) !== 0));
  }
  state.bombs = s.b.map((r) => {
    const pass: number[] = [];
    for (let id = 0; id < 8; id++) if (r[5] & (1 << id)) pass.push(id);
    return {
      id: r[0],
      x: r[1],
      y: r[2],
      timer: r[3],
      owner: r[4],
      pass,
      range: r[6],
      remote: r[7] === 1,
      dir: FACINGS[r[8]] ?? null,
      off: r[9],
      air: r[10],
      flight: r[11],
    };
  });
  state.flames = s.f.map((r) => ({ x: r[0], y: r[1], ttl: r[2] }));
  state.powerUps = s.u.map((r) => ({ x: r[0], y: r[1], kind: POWERUP_KINDS[r[2]] ?? 'bomb' }));
  for (const [i, tile] of s.d) state.tiles[i] = tile;
  state.timeLeft = s.l;
  state.shrunk = s.s;
  state.over = s.o === 1;
  state.winner = s.w >= 0 ? s.w : null;
  return acks;
}

/** [index, new tile] for every tile that differs between two tile arrays. */
export function changedTiles(before: number[], after: number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) out.push([i, after[i]]);
  return out;
}
