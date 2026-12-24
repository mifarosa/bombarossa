/** Simulation ticks per second (server and clients all run the same rate). */
export const TICK_RATE = 30;

/** Fixed-point: sub-units per grid cell. All positions are integers in these units. */
export const UNIT = 1000;
/** Half the width/height of a player's collision box (box = 0.76 of a cell). */
export const HALF = 380;

export const BOMB_TIMER = 3 * TICK_RATE; // 3 seconds
export const FLAME_TTL = Math.round(0.5 * TICK_RATE); // 0.5 seconds

export const START_BOMBS = 1;
export const START_RANGE = 2;
/** Movement speed in sub-units per tick (170 = 5.1 cells per second at 30 Hz). */
export const BASE_SPEED = 170;
export const SPEED_STEP = 25;
export const MAX_SPEED = 280;
export const MAX_BOMBS = 6;
export const MAX_RANGE = 8;

/** Remote bombs wait for the button, but go off by themselves after this long so nobody can stall. */
export const REMOTE_TIMER = 8 * TICK_RATE;
/** Speed of a kicked bomb in sub-units per tick (9 cells per second). */
export const KICK_SPEED = 300;
/** A thrown bomb is airborne for this many ticks and lands at least this many cells away. */
export const THROW_TICKS = 12;
export const THROW_DISTANCE = 3;

/** Battle length. For the last SHRINK_START ticks walls drop in a spiral from the edge. */
export const BATTLE_TICKS = 150 * TICK_RATE;
export const SHRINK_START = 50 * TICK_RATE;
/** One wall drops every this many ticks. */
export const SHRINK_INTERVAL = 11;
/** How many upcoming cells are shown as about to be crushed. */
export const SHRINK_WARN = 4;

/** Gümbür: pieces of fuse, seconds on the ground (longer than a bomb takes to go off), jump and recovery time. */
export const BOSS_FUSE = 6;
export const BOSS_REST = [160, 135, 115];
export const BOSS_AIR = [40, 36, 32];
export const BOSS_HURT = 45;
export const BOSS_CALM = 80;

export const ADVENTURE_LIVES = 3;
export const RESPAWN_TICKS = 40;
export const INVULNERABLE_TICKS = 3 * TICK_RATE;

export const POWERUP_CHANCE = 0.3;
export const BLOCK_DENSITY = 0.7;

export const MAX_PLAYERS = 6;

export interface MapSize {
  width: number;
  height: number;
}

/** Up to 4 players fit the classic 13x11 arena; 5-6 players get a larger 15x13 one. */
export function mapSizeFor(playerCount: number): MapSize {
  return playerCount <= 4 ? { width: 13, height: 11 } : { width: 15, height: 13 };
}

/** Spawn cells in assignment order: opposite corners first, then the other two, then top/bottom middle. */
export function spawnsFor(width: number, height: number): Array<[number, number]> {
  const mid = (width - 1) / 2;
  return [
    [1, 1],
    [width - 2, height - 2],
    [width - 2, 1],
    [1, height - 2],
    [mid, 1],
    [mid, height - 2],
  ];
}
