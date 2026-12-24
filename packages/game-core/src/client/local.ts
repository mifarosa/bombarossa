import { TICK_RATE, UNIT } from '../constants';
import { Carry, carryFrom, createAdventure } from '../adventure';
import { BotSkill, botInput } from '../bot';
import { GameEvent, diffEvents } from '../events';
import { RenderFrame, renderBomb, worldPart } from '../frame';
import { cloneState, createGame, step } from '../game';
import { Dir, GameState, Input } from '../types';
import { NICKNAMES } from '../nicknames';
import { HATS } from '../rewards';
import type { GameSource } from './source';

const TICK_MS = 1000 / TICK_RATE;
const MAX_CATCHUP_TICKS = 5;
const MAX_QUEUED_EVENTS = 200;

export interface LocalOptions {
  seed?: number;
  playerName?: string;
  /** Index into HATS. */
  hat?: number;
  /** Number of bots; 0 is a sandbox where you are alone and the match never ends. */
  bots?: number;
  skill?: BotSkill;
  /** Play an adventure level instead of a battle. */
  adventure?: { level: number; carry?: Carry };
}

/** Single-player: runs the shared engine locally. Player 0 is the human. */
export class LocalGame implements GameSource {
  readonly you = 0;
  readonly state: GameState;
  private prev: GameState;
  private readonly names: string[];
  private readonly hats: number[];
  private readonly skill: BotSkill;
  private dir: Dir | null = null;
  private bomb = false;
  private action = false;
  private acc = 0;
  private lastNow: number | null = null;
  private events: GameEvent[] = [];
  private tilesVersion = 0;

  constructor(opts: LocalOptions) {
    const seed = opts.seed ?? (Math.random() * 2 ** 32) >>> 0;
    this.state = opts.adventure
      ? createAdventure(seed, opts.adventure.level, opts.adventure.carry)
      : createGame(seed, (opts.bots ?? 0) + 1);
    this.prev = cloneState(this.state);
    this.skill = opts.skill ?? 'normal';
    const you = opts.playerName ?? 'Sen';
    const botNames = NICKNAMES.filter((n) => n !== you);
    // Bots get a nickname and a hat too; both follow from the seed.
    this.names = this.state.players.map((_, i) => (i === 0 ? you : botNames[(seed + i * 7) % botNames.length]));
    this.hats = this.state.players.map((_, i) => (i === 0 ? (opts.hat ?? 0) : 1 + ((seed + i * 3) % (HATS.length - 1))));
  }

  /** Power-ups and lives to take along to the next adventure level. */
  get carry(): Carry {
    return carryFrom(this.state);
  }

  setDir(dir: Dir | null): void {
    this.dir = dir;
  }

  pressBomb(): void {
    this.bomb = true;
  }

  pressAction(): void {
    this.action = true;
  }

  update(nowMs: number): void {
    if (this.lastNow === null) this.lastNow = nowMs;
    this.acc += Math.min(nowMs - this.lastNow, 250);
    this.lastNow = nowMs;
    let n = 0;
    while (this.acc >= TICK_MS && n < MAX_CATCHUP_TICKS) {
      this.acc -= TICK_MS;
      this.tickOnce();
      n++;
    }
    if (n === MAX_CATCHUP_TICKS) this.acc = 0; // far behind: drop time instead of spiralling
  }

  private tickOnce(): void {
    const s = this.state;
    if (s.over) return;
    this.prev = cloneState(s);
    const inputs: Record<number, Input> = { 0: { dir: this.dir, bomb: this.bomb, action: this.action } };
    this.bomb = this.action = false;
    for (let id = 1; id < s.players.length; id++) inputs[id] = botInput(s, id, this.skill);
    step(s, inputs);
    const evs = diffEvents(this.prev, s);
    if (evs.some((e) => e.type === 'blockDestroyed' || e.type === 'wallFell')) this.tilesVersion++;
    this.events.push(...evs);
    if (this.events.length > MAX_QUEUED_EVENTS) this.events.splice(0, this.events.length - MAX_QUEUED_EVENTS);
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  getFrame(nowMs: number): RenderFrame {
    const s = this.state;
    const alpha = s.over ? 1 : Math.min(1, this.acc / TICK_MS);
    const between = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
      x: (a.x + (b.x - a.x) * alpha) / UNIT,
      y: (a.y + (b.y - a.y) * alpha) / UNIT,
    });
    const prevEnemies = new Map(this.prev.enemies.map((e) => [e.id, e]));
    return {
      ...worldPart(s, 0, alpha - 1),
      tilesVersion: this.tilesVersion,
      players: s.players.map((p, i) => {
        const before = this.prev.players[i];
        return {
          id: p.id,
          // A respawn is a jump, not a movement.
          ...between(before.alive === p.alive ? before : p, p),
          alive: p.alive,
          facing: p.facing,
          moving: p.moving,
          name: this.names[i],
          hat: this.hats[i],
          shielded: p.shield > 0,
        };
      }),
      bombs: s.bombs.map((b) => renderBomb(b, alpha - 1)),
      enemies: s.enemies.map((e) => ({
        id: e.id,
        kind: e.kind,
        ...between(prevEnemies.get(e.id) ?? e, e),
        facing: e.facing,
        sleep: e.sleep / 45,
      })),
      timeMs: nowMs,
    };
  }
}
