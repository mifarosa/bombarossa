import { BOSS_AIR, BOSS_CALM, BOSS_FUSE, BOSS_HURT, BOSS_REST, BOMB_TIMER, THROW_TICKS, UNIT } from './constants';
import { createEnemy } from './enemies';
import { DIRS, DIR_LIST, cellOf, centerOf, idx, isWalkable, tileAt } from './grid';
import { nextRandom } from './rng';
import { Boss, GameState, Player, Tile } from './types';

/** Half of the body that hurts to touch, in sub-units. A little less than the 3x3 cells it covers. */
const TOUCH = 1.25 * UNIT;
const MAX_HELPERS = 2;

/** The five spots Gümbür jumps between. None of them has a pillar underneath or reaches the start corner. */
export function bossSpots(width: number, height: number): Array<[number, number]> {
  return [
    [3, 3],
    [width - 4, 3],
    [(width - 1) / 2, (height - 1) / 2],
    [3, height - 4],
    [width - 4, height - 4],
  ];
}

export function createBoss(x: number, y: number): Boss {
  return { x, y, fromX: x, fromY: y, fuse: BOSS_FUSE, mode: 'rest', timer: BOSS_REST[0], span: BOSS_REST[0], hurt: 0 };
}

/** 0, 1, 2: gets quicker and throws more as the fuse gets shorter. */
export function bossPhase(b: Boss): 0 | 1 | 2 {
  return b.fuse > 4 ? 0 : b.fuse > 2 ? 1 : 2;
}

function covers(b: Boss, x: number, y: number): boolean {
  return Math.abs(x - b.x) <= 1 && Math.abs(y - b.y) <= 1;
}

function enter(b: Boss, mode: Boss['mode'], ticks: number): void {
  b.mode = mode;
  b.timer = b.span = ticks;
}

export function moveBoss(state: GameState): void {
  const b = state.boss;
  if (!b) return;
  if (b.hurt > 0) b.hurt--;
  if (--b.timer > 0) return;
  if (b.mode === 'rest') jump(state, b);
  else if (b.mode === 'air') land(state, b);
  else {
    state.over = true;
    state.winner = 0;
  }
}

function jump(state: GameState, b: Boss): void {
  const spots = bossSpots(state.width, state.height).filter(([x, y]) => x !== b.x || y !== b.y);
  let r: number;
  [r, state.rng] = nextRandom(state.rng);
  let to = spots[Math.floor(r * spots.length)];
  // Later on it goes after the player instead of anywhere.
  const p = state.players[0];
  if (bossPhase(b) > 0 && r < 0.6) {
    const dist = ([x, y]: [number, number]) => Math.abs(centerOf(x) - p.x) + Math.abs(centerOf(y) - p.y);
    to = spots.reduce((best, s) => (dist(s) < dist(best) ? s : best));
  }
  [b.fromX, b.fromY] = [b.x, b.y];
  [b.x, b.y] = to;
  enter(b, 'air', BOSS_AIR[bossPhase(b)]);
}

function land(state: GameState, b: Boss): void {
  enter(b, 'rest', BOSS_REST[bossPhase(b)]);
  for (let y = b.y - 1; y <= b.y + 1; y++) {
    for (let x = b.x - 1; x <= b.x + 1; x++) {
      if (tileAt(state, x, y) === Tile.Block) state.tiles[idx(state.width, x, y)] = Tile.Empty;
    }
  }
  state.bombs = state.bombs.filter((bomb) => !covers(b, bomb.x, bomb.y));
  state.enemies = state.enemies.filter((e) => !covers(b, cellOf(e.x), cellOf(e.y)));
  for (const p of state.players) {
    if (p.alive && p.shield === 0 && covers(b, cellOf(p.x), cellOf(p.y))) p.alive = false;
  }
  tossBombs(state, b);
  if (state.enemies.length < Math.min(MAX_HELPERS, 1 + bossPhase(b))) callHelper(state, b);
}

/** Small bombs fly off in straight lines. Their blast is too short to reach Gümbür unless someone kicks them back. */
function tossBombs(state: GameState, b: Boss): void {
  let r: number;
  [r, state.rng] = nextRandom(state.rng);
  const start = Math.floor(r * 4);
  const count = Math.min(4, 3 + bossPhase(b));
  for (let n = 0; n < count; n++) {
    const dir = DIR_LIST[(start + n) % 4];
    const [dx, dy] = DIRS[dir];
    for (const d of [4, 3, 5]) {
      const x = b.x + dx * d;
      const y = b.y + dy * d;
      if (!isWalkable(state, x, y)) continue;
      state.bombs.push({
        id: state.nextBombId++,
        owner: -1,
        x,
        y,
        timer: BOMB_TIMER,
        range: 1,
        pass: [],
        remote: false,
        dir,
        off: 0,
        air: THROW_TICKS,
        flight: d,
      });
      break;
    }
  }
}

function callHelper(state: GameState, b: Boss): void {
  const p = state.players[0];
  const corners: Array<[number, number]> = [
    [state.width - 2, 1],
    [1, state.height - 2],
    [state.width - 2, state.height - 2],
  ];
  const free = corners.filter(([x, y]) => isWalkable(state, x, y) && !covers(b, x, y));
  if (free.length === 0) return;
  const far = ([x, y]: [number, number]) => Math.abs(centerOf(x) - p.x) + Math.abs(centerOf(y) - p.y);
  const [x, y] = free.reduce((best, c) => (far(c) > far(best) ? c : best));
  const id = 1 + Math.max(-1, ...state.enemies.map((e) => e.id));
  state.enemies.push({ ...createEnemy(id, 'wander', x, y), sleep: 45 });
}

/** A blast under Gümbür burns off one piece of fuse. With the last one gone it calms down. */
export function burnFuse(state: GameState): void {
  const b = state.boss;
  if (!b || b.mode !== 'rest' || b.hurt > 0) return;
  if (!state.flames.some((f) => covers(b, f.x, f.y))) return;
  b.fuse--;
  b.hurt = BOSS_HURT;
  b.timer = Math.min(b.timer, BOSS_HURT); // jumps away once it has recovered
  if (b.fuse > 0) return;
  enter(b, 'calm', BOSS_CALM);
  state.bombs = [];
  state.enemies = [];
}

export function touchesBoss(state: GameState, p: Player): boolean {
  const b = state.boss;
  return !!b && b.mode === 'rest' && Math.abs(centerOf(b.x) - p.x) < TOUCH && Math.abs(centerOf(b.y) - p.y) < TOUCH;
}
