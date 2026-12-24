import {
  BASE_SPEED,
  BATTLE_TICKS,
  HALF,
  INVULNERABLE_TICKS,
  MAX_BOMBS,
  MAX_PLAYERS,
  MAX_RANGE,
  MAX_SPEED,
  RESPAWN_TICKS,
  SPEED_STEP,
  START_BOMBS,
  START_RANGE,
  UNIT,
  mapSizeFor,
  spawnsFor,
} from './constants';
import { explodeDueBombs, moveBombs, placeBomb, tryKick, useAction } from './bombs';
import { burnFuse, moveBoss, touchesBoss } from './boss';
import { burnEnemies, moveEnemies, touchesEnemy } from './enemies';
import { DIRS, cellOf, centerOf, isInCell, isSolid, overlapsCell } from './grid';
import { generateTiles } from './map';
import { isExitOpen, leadChicks, sendWave } from './missions';
import { shrinkArena } from './shrink';
import { Dir, GameState, Input, NO_INPUT, Player } from './types';

export function createPlayer(id: number, x: number, y: number): Player {
  return {
    id,
    x: centerOf(x),
    y: centerOf(y),
    alive: true,
    maxBombs: START_BOMBS,
    range: START_RANGE,
    speed: BASE_SPEED,
    facing: 'down',
    moving: false,
    kick: false,
    throw: false,
    remote: false,
    shield: 0,
  };
}

/** A state with everything that varies between modes left at its neutral value. */
export function blankState(width: number, height: number, tiles: number[], rng: number): GameState {
  return {
    tick: 0,
    width,
    height,
    tiles,
    players: [],
    bombs: [],
    flames: [],
    powerUps: [],
    rng,
    nextBombId: 1,
    mode: 'battle',
    timeLeft: -1,
    shrunk: 0,
    enemies: [],
    level: 0,
    goal: 'clear',
    caught: 0,
    chicks: [],
    trail: [],
    boss: null,
    exit: null,
    gifts: [],
    lives: 0,
    respawnIn: 0,
    over: false,
    winner: null,
  };
}

/** Creates a battle for 2..6 players, or a sandbox that never ends for 1. */
export function createGame(seed: number, playerCount: number): GameState {
  if (playerCount < 1 || playerCount > MAX_PLAYERS) {
    throw new Error(`playerCount must be 1..${MAX_PLAYERS}`);
  }
  const { width, height } = mapSizeFor(playerCount);
  const { tiles, rng } = generateTiles(seed, width, height, playerCount);
  const state = blankState(width, height, tiles, rng);
  state.players = spawnsFor(width, height)
    .slice(0, playerCount)
    .map(([x, y], id) => createPlayer(id, x, y));
  if (playerCount === 1) state.mode = 'sandbox';
  else state.timeLeft = BATTLE_TICKS;
  return state;
}

/** A player may walk through a bomb they were standing on until they have fully left its cell. */
function refreshPass(state: GameState, p: Player): void {
  for (const b of state.bombs) {
    if (b.pass.includes(p.id) && !overlapsCell(p, b.x, b.y)) {
      b.pass = b.pass.filter((id) => id !== p.id);
    }
  }
}

/**
 * Moves a player one tick in `dir` with an arcade feel: the player is
 * blocked flush against obstacles, and when only the edge of the box clips a
 * corner they are slid into the free lane ("corner assist"). Returns whether
 * the player moved. Used by the simulation on the server and for client prediction.
 */
export function movePlayer(state: GameState, p: Player, dir: Dir): boolean {
  refreshPass(state, p);
  p.facing = dir;
  const [dx, dy] = DIRS[dir];
  const horizontal = dx !== 0;
  const sign = horizontal ? dx : dy;
  const step = p.speed;

  let a = horizontal ? p.x : p.y; // position along the movement axis
  let q = horizontal ? p.y : p.x; // position across it

  const solid = (ca: number, cq: number) =>
    horizontal ? isSolid(state, ca, cq, p.id) : isSolid(state, cq, ca, p.id);

  const leadNow = sign > 0 ? Math.floor((a + HALF - 1) / UNIT) : Math.floor((a - HALF) / UNIT);
  const leadNext =
    sign > 0 ? Math.floor((a + step + HALF - 1) / UNIT) : Math.floor((a - step - HALF) / UNIT);

  let moved = false;
  if (leadNext === leadNow) {
    a += sign * step;
    moved = true;
  } else {
    const rowLo = Math.floor((q - HALF) / UNIT);
    const rowHi = Math.floor((q + HALF - 1) / UNIT);
    let blocked = false;
    for (let r = rowLo; r <= rowHi; r++) if (solid(leadNext, r)) blocked = true;

    if (!blocked) {
      a += sign * step;
      moved = true;
    } else {
      const lane = Math.floor(q / UNIT);
      if (!solid(leadNext, lane)) {
        // Centre lane is open, only the box edge clips a neighbour: slide toward the lane centre.
        const off = lane * UNIT + UNIT / 2 - q;
        const slide = Math.max(-step, Math.min(step, off));
        if (slide !== 0) {
          q += slide;
          moved = true;
        }
      } else {
        // Truly blocked: stop flush against the obstacle.
        const flush = sign > 0 ? leadNext * UNIT - HALF : (leadNext + 1) * UNIT + HALF;
        const next = sign > 0 ? Math.min(a + step, flush) : Math.max(a - step, flush);
        if (next !== a && (sign > 0 ? next > a : next < a)) {
          a = next;
          moved = true;
        }
      }
    }
  }

  if (horizontal) {
    p.x = a;
    p.y = q;
  } else {
    p.y = a;
    p.x = q;
  }
  p.moving = moved;
  return moved;
}

/**
 * Advances the game by one tick. Mutates `state` in place and returns it.
 * `inputs` maps player id -> input for this tick. Deterministic for a given
 * state + inputs, which lets server, clients (prediction) and tests share it.
 */
export function step(state: GameState, inputs: Record<number, Input> = {}): GameState {
  if (state.over) return state;
  state.tick++;
  if (state.timeLeft > 0) state.timeLeft--;

  for (const p of state.players) {
    if (!p.alive) continue;
    const input = inputs[p.id] ?? NO_INPUT;
    p.moving = false;
    if (p.shield > 0) p.shield--;
    if (input.bomb) placeBomb(state, p);
    if (input.action) useAction(state, p);
    if (input.dir) {
      movePlayer(state, p, input.dir);
      tryKick(state, p, input.dir);
    }
    collectPowerUp(state, p);
  }
  moveEnemies(state);
  moveBoss(state);
  moveBombs(state);

  // Age existing flames before new ones are created this tick.
  for (const f of state.flames) f.ttl--;
  state.flames = state.flames.filter((f) => f.ttl > 0);

  for (const b of state.bombs) if (b.air === 0) b.timer--;
  explodeDueBombs(state);
  shrinkArena(state);

  burnEnemies(state);
  burnFuse(state);
  for (const p of state.players) {
    if (p.alive && p.shield === 0 && isHurt(state, p)) kill(p);
  }

  if (state.mode === 'adventure') updateAdventure(state);
  else if (state.mode === 'battle') checkLastStanding(state);
  return state;
}

function isHurt(state: GameState, p: Player): boolean {
  return state.flames.some((f) => isInCell(p, f.x, f.y)) || touchesEnemy(state, p) || touchesBoss(state, p);
}

function kill(p: Player): void {
  p.alive = false;
  p.moving = false;
}

function collectPowerUp(state: GameState, p: Player): void {
  const i = state.powerUps.findIndex((u) => isInCell(p, u.x, u.y));
  if (i < 0) return;
  const [{ kind }] = state.powerUps.splice(i, 1);
  if (kind === 'bomb') p.maxBombs = Math.min(MAX_BOMBS, p.maxBombs + 1);
  else if (kind === 'range') p.range = Math.min(MAX_RANGE, p.range + 1);
  else if (kind === 'speed') p.speed = Math.min(MAX_SPEED, p.speed + SPEED_STEP);
  else p[kind] = true;
}

function checkLastStanding(state: GameState): void {
  const alive = state.players.filter((p) => p.alive);
  if (alive.length <= 1) {
    state.over = true;
    state.winner = alive.length === 1 ? alive[0].id : null;
  }
}

function updateAdventure(state: GameState): void {
  if (state.over) return; // the boss calmed down this tick
  const p = state.players[0];
  if (state.goal === 'survive') {
    if (state.timeLeft === 0) return finish(state, p.id);
    sendWave(state);
  } else if (state.timeLeft === 0 && p.alive && state.boss?.mode !== 'calm') {
    kill(p);
  }
  if (!p.alive) return loseLifeAndRespawn(state, p);
  leadChicks(state, p);
  if (isExitOpen(state) && isInCell(p, state.exit!.x, state.exit!.y)) finish(state, p.id);
}

function finish(state: GameState, winner: number | null): void {
  state.over = true;
  state.winner = winner;
}

function loseLifeAndRespawn(state: GameState, p: Player): void {
  if (state.respawnIn === 0) {
    state.lives--;
    if (state.lives <= 0) finish(state, null);
    else state.respawnIn = RESPAWN_TICKS;
    return;
  }
  if (--state.respawnIn > 0) return;
  const [x, y] = spawnsFor(state.width, state.height)[p.id];
  p.x = centerOf(x);
  p.y = centerOf(y);
  p.alive = true;
  p.facing = 'down';
  p.shield = INVULNERABLE_TICKS;
  state.trail = []; // the chicks hop straight back to the player
  // Dying to the clock hands out a second, shorter one.
  if (state.timeLeft === 0) state.timeLeft = BATTLE_TICKS / 2;
}

/** Deep copy of a game state without relying on structuredClone (not available everywhere). */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    tiles: s.tiles.slice(),
    players: s.players.map((p) => ({ ...p })),
    bombs: s.bombs.map((b) => ({ ...b, pass: b.pass.slice() })),
    flames: s.flames.map((f) => ({ ...f })),
    powerUps: s.powerUps.map((u) => ({ ...u })),
    enemies: s.enemies.map((e) => ({ ...e })),
    gifts: s.gifts.slice(),
    chicks: s.chicks.map((c) => ({ ...c })),
    trail: s.trail.slice(),
    boss: s.boss && { ...s.boss },
  };
}
