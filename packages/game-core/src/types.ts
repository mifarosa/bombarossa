export type Dir = 'up' | 'down' | 'left' | 'right';

export const Tile = { Empty: 0, Wall: 1, Block: 2 } as const;
export type TileType = (typeof Tile)[keyof typeof Tile];

export type PowerUpKind = 'bomb' | 'range' | 'speed' | 'kick' | 'throw' | 'remote';
export const POWERUP_KINDS: PowerUpKind[] = ['bomb', 'range', 'speed', 'kick', 'throw', 'remote'];

/** battle: last one standing. sandbox: alone, never ends. adventure: clear the enemies and reach the exit. */
export type GameMode = 'battle' | 'sandbox' | 'adventure';

export interface Player {
  id: number;
  /** Center of the player's box in sub-units (UNIT per cell). */
  x: number;
  y: number;
  alive: boolean;
  maxBombs: number;
  range: number;
  /** Sub-units moved per tick while a direction is held. */
  speed: number;
  facing: Dir;
  /** True if the player actually moved during the last tick (for animation). */
  moving: boolean;
  /** Walking into a bomb sends it sliding. */
  kick: boolean;
  /** The action button throws the bomb under or in front of the player. */
  throw: boolean;
  /** Bombs wait for the action button. */
  remote: boolean;
  /** Ticks during which nothing can hurt the player (after a respawn). */
  shield: number;
}

export interface Bomb {
  id: number;
  owner: number;
  /** Cell coordinates. */
  x: number;
  y: number;
  timer: number;
  range: number;
  /** Players who may still walk through this bomb (they were standing on it when it was placed). */
  pass: number[];
  remote: boolean;
  /** Direction it is sliding or flying in, or null when at rest. */
  dir: Dir | null;
  /** Sliding: signed distance from the centre of its cell along `dir`, in sub-units. */
  off: number;
  /** Ticks left in the air (0 = on the ground). While airborne `x`/`y` is the landing cell. */
  air: number;
  /** Cells covered by the current throw, to draw the arc. */
  flight: number;
}

/**
 * clear: catch every enemy, then find the exit. rescue: lead the lost chicks to their nest.
 * survive: last until the clock runs out. boss: put out Gümbür's fuse.
 */
export type Goal = 'clear' | 'rescue' | 'survive' | 'boss';

/** A lost chick. Hidden while a crate covers it; once touched it trots along behind the player. */
export interface Chick {
  x: number;
  y: number;
  /** Tile it is hidden under. */
  i: number;
  /** Place in the line behind the player, or -1 when not following. */
  line: number;
}

/** Gümbür, the giant bomb. Covers 3x3 cells around (x, y) while resting. */
export interface Boss {
  x: number;
  y: number;
  /** Cell it jumped off from, for drawing the arc. */
  fromX: number;
  fromY: number;
  /** Pieces of fuse left. */
  fuse: number;
  mode: 'rest' | 'air' | 'calm';
  /** Ticks left in this mode, and how long the mode lasts in total. */
  timer: number;
  span: number;
  /** Ticks during which it can't lose another piece. */
  hurt: number;
}

/** wander: roams. hunter: chases when it can reach you. seeper: chases straight through crates. */
export type EnemyKind = 'wander' | 'hunter' | 'seeper';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  /** Cell it is walking to. */
  tx: number;
  ty: number;
  facing: Dir;
  speed: number;
  /** Ticks until it wakes up; asleep it neither moves nor hurts. */
  sleep: number;
}

export interface Flame {
  x: number;
  y: number;
  ttl: number;
}

export interface PowerUp {
  x: number;
  y: number;
  kind: PowerUpKind;
}

/** Plain JSON-serializable state. */
export interface GameState {
  tick: number;
  width: number;
  height: number;
  tiles: number[]; // flat, row-major, values of Tile
  players: Player[];
  bombs: Bomb[];
  flames: Flame[];
  powerUps: PowerUp[];
  rng: number;
  nextBombId: number;
  mode: GameMode;
  /** Ticks left on the clock, or -1 without a limit. */
  timeLeft: number;
  /** How many cells of the shrink spiral have already dropped. */
  shrunk: number;
  enemies: Enemy[];
  /** Adventure only from here on. Level index, mission, and how many enemies were caught. */
  level: number;
  goal: Goal;
  caught: number;
  chicks: Chick[];
  /** Where the player has walked lately, newest first; chicks follow it. */
  trail: Array<{ x: number; y: number }>;
  boss: Boss | null;
  /** Where the exit (or the nest) is. Hidden while a crate covers it. */
  exit: { x: number; y: number } | null;
  /** Power-ups guaranteed to be under a given crate (tile index). */
  gifts: Array<{ i: number; kind: PowerUpKind }>;
  lives: number;
  /** Ticks until the dead player comes back (0 = not waiting). */
  respawnIn: number;
  over: boolean;
  winner: number | null; // player id, or null for a draw / not over
}

export interface Input {
  dir: Dir | null;
  bomb: boolean;
  /** Second button: throw or detonate. */
  action?: boolean;
}

export const NO_INPUT: Input = { dir: null, bomb: false };
