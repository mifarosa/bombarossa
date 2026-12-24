import { KICK_SPEED, THROW_TICKS, TICK_RATE, UNIT } from './constants';
import { LEVELS } from './levels';
import { isChickHidden, isExitOpen } from './missions';
import { DIRS, bombAt, cellOf, tileAt } from './grid';
import { doomedCells, isShrinking } from './shrink';
import { Bomb, Dir, EnemyKind, Flame, GameMode, GameState, Goal, PowerUp, Tile } from './types';

export interface RenderPlayer {
  id: number;
  /** Position in cells (float), centre of the player. */
  x: number;
  y: number;
  alive: boolean;
  facing: Dir;
  moving: boolean;
  name: string;
  /** Index into HATS. */
  hat: number;
  /** Can't be hurt right now (drawn blinking). */
  shielded: boolean;
}

export interface RenderBomb {
  id: number;
  /** Cell position; fractional while the bomb slides or flies. */
  x: number;
  y: number;
  /** Height above the ground in cells, for thrown bombs. */
  z: number;
  /** Ticks until it explodes (can be fractional for predicted bombs). */
  timer: number;
  remote: boolean;
  predicted?: boolean;
}

export interface RenderEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  facing: Dir;
  /** 0 when awake, otherwise how much of its nap is left (1..0). */
  sleep: number;
}

export interface RenderChick {
  x: number;
  y: number;
  following: boolean;
  /** Ducks into its shell while there is fire around. */
  inShell: boolean;
}

export interface RenderBoss {
  /** Centre in cells. */
  x: number;
  y: number;
  /** Height above the ground in cells. */
  z: number;
  fuse: number;
  mode: 'rest' | 'air' | 'calm';
  hurt: boolean;
  /** Middle cell of the spot it is about to land on. */
  landing: { x: number; y: number } | null;
}

/** What the local player currently carries, for the HUD. */
export interface Loadout {
  maxBombs: number;
  range: number;
  speed: number;
  kick: boolean;
  throw: boolean;
  remote: boolean;
  /** There is a bomb the player could throw right now. */
  bombAtHand: boolean;
}

/** Everything a renderer needs to draw one frame. */
export interface RenderFrame {
  tick: number;
  width: number;
  height: number;
  tiles: number[];
  /** Increases whenever `tiles` changed so renderers can re-cache the static layer. */
  tilesVersion: number;
  players: RenderPlayer[];
  bombs: RenderBomb[];
  flames: Flame[];
  powerUps: PowerUp[];
  enemies: RenderEnemy[];
  /** Set once the crate over the exit is gone. */
  exit: { x: number; y: number; open: boolean } | null;
  /** Cells about to be crushed by falling walls, soonest first. */
  doomed: Array<[number, number]>;
  mode: GameMode;
  goal: Goal;
  dark: boolean;
  chicks: RenderChick[];
  boss: RenderBoss | null;
  shrinking: boolean;
  /** Whole seconds left, or null without a clock. */
  secondsLeft: number | null;
  lives: number;
  loadout: Loadout;
  over: boolean;
  winner: number | null;
  you: number;
  /** Local wall-clock time in ms, for animations. */
  timeMs: number;
}

/** Bomb position `ahead` ticks after the state, so slides and throws look smooth between ticks. */
export function renderBomb(b: Bomb, ahead: number): RenderBomb {
  const base = { id: b.id, timer: b.timer - ahead, remote: b.remote };
  if (!b.dir) return { ...base, x: b.x, y: b.y, z: 0 };
  const [dx, dy] = DIRS[b.dir];
  if (b.air > 0) {
    const left = Math.max(0, b.air - ahead) / THROW_TICKS;
    const back = b.flight * left;
    return { ...base, x: b.x - dx * back, y: b.y - dy * back, z: 4 * left * (1 - left) * 1.4 };
  }
  const moved = b.off + KICK_SPEED * ahead;
  // It may stop at the centre of its cell, so never draw it past that before the simulation says so.
  const off = (b.off <= 0 ? Math.min(0, moved) : moved) / UNIT;
  return { ...base, x: b.x + dx * off, y: b.y + dy * off, z: 0 };
}

function renderChicks(s: GameState): RenderChick[] {
  return s.chicks
    .filter((c) => c.line >= 0 || !isChickHidden(s, c.i))
    .map((c) => ({
      x: c.x / UNIT,
      y: c.y / UNIT,
      following: c.line >= 0,
      inShell: s.flames.some((f) => f.x === cellOf(c.x) && f.y === cellOf(c.y)),
    }));
}

function renderBoss(s: GameState, ahead: number): RenderBoss | null {
  const b = s.boss;
  if (!b) return null;
  const { fuse, mode } = b;
  const base = { fuse, mode, hurt: b.hurt > 0 };
  if (mode !== 'air') return { ...base, x: b.x + 0.5, y: b.y + 0.5, z: 0, landing: null };
  const k = Math.min(1, Math.max(0, 1 - (b.timer - ahead) / b.span));
  return {
    ...base,
    x: b.fromX + (b.x - b.fromX) * k + 0.5,
    y: b.fromY + (b.y - b.fromY) * k + 0.5,
    z: 4 * k * (1 - k) * 2.2,
    landing: { x: b.x, y: b.y },
  };
}

type WorldPart = Omit<RenderFrame, 'players' | 'bombs' | 'enemies' | 'tilesVersion' | 'timeMs'>;

/** The parts of a frame that come straight from the state, shared by local and online games. */
export function worldPart(s: GameState, you: number, ahead = 0): WorldPart {
  const me = s.players[you];
  const { maxBombs, range, speed, kick, throw: canThrow, remote } = me;
  const [mx, my] = [cellOf(me.x), cellOf(me.y)];
  const [fx, fy] = DIRS[me.facing];
  const uncovered = s.exit && tileAt(s, s.exit.x, s.exit.y) === Tile.Empty;
  return {
    tick: s.tick,
    width: s.width,
    height: s.height,
    tiles: s.tiles,
    flames: s.flames,
    powerUps: s.powerUps,
    exit: s.exit && uncovered ? { ...s.exit, open: isExitOpen(s) } : null,
    doomed: doomedCells(s),
    mode: s.mode,
    shrinking: isShrinking(s),
    secondsLeft: s.timeLeft < 0 ? null : Math.ceil(s.timeLeft / TICK_RATE),
    lives: s.lives,
    goal: s.goal,
    dark: s.mode === 'adventure' && !!LEVELS[s.level].dark,
    chicks: renderChicks(s),
    boss: renderBoss(s, ahead),
    loadout: { maxBombs, range, speed, kick, throw: canThrow, remote, bombAtHand: !!(bombAt(s, mx, my) ?? bombAt(s, mx + fx, my + fy)) },
    over: s.over,
    winner: s.winner,
    you,
  };
}
