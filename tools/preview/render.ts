/**
 * Renders theme previews to PNG with the software rasteriser (no phone needed).
 *   npx tsx tools/preview/render.ts <outDir>
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  UNIT,
  HATS,
  POWERUP_KINDS,
  LEVELS,
  SHRINK_START,
  createAdventure,
  createEnemy,
  createPlayer,
  renderBomb,
  worldPart,
  createGame,
  botInput,
  step,
  type GameState,
  type Input,
  type RenderFrame,
  Tile,
} from '@bombarossa/game-core';
import { cartoonTheme } from '../../apps/mobile/src/render/cartoon';
import { classicTheme } from '../../apps/mobile/src/render/classic';
import type { QualityLevel, Theme } from '../../apps/mobile/src/render/theme';
import { Effects } from '../../apps/mobile/src/render/effects';
import { RasterPainter } from './raster';

const out = process.argv[2] ?? 'preview-out';
mkdirSync(out, { recursive: true });

function frameFrom(s: GameState, timeMs: number): RenderFrame {
  return {
    ...worldPart(s, 0),
    tilesVersion: 0,
    players: s.players.map((p) => ({
      id: p.id,
      x: p.x / UNIT,
      y: p.y / UNIT,
      alive: p.alive,
      facing: p.facing,
      moving: p.moving,
      name: `P${p.id}`,
      hat: p.id % HATS.length,
      shielded: false,
    })),
    bombs: s.bombs.map((b) => renderBomb(b, 0)),
    enemies: s.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x / UNIT, y: e.y / UNIT, facing: e.facing, sleep: e.sleep / 45 })),
    timeMs,
  };
}

/** A busy mid-game moment: several bombs, flames and power-ups at once. */
function midGame(players: number, seed: number): GameState {
  const s = createGame(seed, players);
  let best = s;
  let bestScore = -1;
  for (let i = 0; i < 2500 && !s.over; i++) {
    const inputs: Record<number, Input> = {};
    for (const p of s.players) inputs[p.id] = botInput(s, p.id);
    step(s, inputs);
    const score = s.flames.length * 2 + s.bombs.length * 3 + s.powerUps.length + s.players.filter((p) => p.moving).length;
    if (i > 200 && score > bestScore) {
      bestScore = score;
      best = JSON.parse(JSON.stringify(s));
    }
  }
  // make sure every power-up kind is visible
  const free: Array<[number, number]> = [];
  for (let y = 1; y < best.height - 1; y++) for (let x = 1; x < best.width - 1; x++) {
    if (best.tiles[y * best.width + x] === Tile.Empty && !best.powerUps.some((u) => u.x === x && u.y === y)) free.push([x, y]);
  }
  best.powerUps = [
    { x: free[3][0], y: free[3][1], kind: 'bomb' },
    { x: free[9][0], y: free[9][1], kind: 'range' },
    { x: free[15][0], y: free[15][1], kind: 'speed' },
  ];
  return best;
}

function renderBoard(theme: Theme, s: GameState, cell: number, quality: QualityLevel, name: string, t = 1234): void {
  const f = frameFrom(s, t);
  const p = new RasterPainter(f.width * cell, f.height * cell);
  p.clear('#000000');
  theme.drawStatic(p, f, { cell, quality });
  theme.drawDynamic(p, f, { cell, quality });
  p.save_png(join(out, `${name}.png`));
}

/** Large close-up of every entity in every state, for checking details. */
function renderSheet(theme: Theme, name: string, quality: QualityLevel): void {
  const cell = 120;
  const s = createGame(1, 6);
  const w = 9;
  const h = 5;
  s.width = w;
  s.height = h;
  s.tiles = new Array(w * h).fill(Tile.Empty);
  for (let x = 0; x < w; x++) s.tiles[x] = Tile.Wall;
  s.tiles[1 * w + 8] = Tile.Block;
  const rest = { owner: 0, range: 2, pass: [], remote: false, dir: null, off: 0, air: 0, flight: 0 };
  s.bombs = [
    { ...rest, id: 1, x: 0, y: 1, timer: 80 },
    { ...rest, id: 2, x: 1, y: 1, timer: 20 },
    { ...rest, id: 3, x: 6, y: 3, timer: 80, remote: true },
    { ...rest, id: 4, x: 8, y: 4, timer: 80, dir: 'right', air: 6, flight: 3 },
  ];
  s.flames = [{ x: 2, y: 1, ttl: 8 }];
  s.powerUps = POWERUP_KINDS.map((kind, i) => ({ x: (3 + i) % 9, y: i < 5 ? 1 : 3, kind }));
  s.powerUps[5] = { x: 5, y: 3, kind: 'remote' };
  const faces = ['down', 'left', 'right', 'up'] as const;
  s.players = Array.from({ length: 8 }, (_, i) => ({
    ...createPlayer(i, i, 2),
    facing: faces[i >> 1],
    moving: i % 2 === 1,
  }));
  s.enemies = [createEnemy(0, 'wander', 0, 3), createEnemy(1, 'wander', 1, 3), createEnemy(2, 'hunter', 2, 3), createEnemy(3, 'seeper', 3, 3), createEnemy(4, 'seeper', 4, 3)];
  s.enemies[0].facing = 'right';
  s.enemies[2].facing = 'left';
  s.exit = { x: 1, y: 4 };
  const f = frameFrom(s, 300);
  f.you = 0;
  const p = new RasterPainter(w * cell, h * cell, 2);
  p.clear('#000000');
  theme.drawStatic(p, f, { cell, quality });
  theme.drawDynamic(p, f, { cell, quality });
  p.save_png(join(out, `${name}.png`));
  // same sheet a moment later (animation frame 2)
  const p2 = new RasterPainter(w * cell, h * cell, 2);
  p2.clear('#000000');
  const f2 = { ...f, timeMs: 300 + 140, exit: f.exit && { ...f.exit, open: true } };
  theme.drawStatic(p2, f2, { cell, quality });
  theme.drawDynamic(p2, f2, { cell, quality });
  p2.save_png(join(out, `${name}-b.png`));
}

/** The moment of a blast: particles from an explosion, debris, a pickup and a death. */
function renderEffects(theme: Theme, s: GameState, cell: number, name: string): void {
  const f = frameFrom(s, 2000);
  const fx = new Effects();
  const evs = [
    { type: 'explosion', x: 5, y: 5 },
    { type: 'blockDestroyed', x: 6, y: 5 },
    { type: 'powerUpTaken', playerId: 0, kind: 'range', x: 3, y: 3 },
    { type: 'playerDied', playerId: 1, x: 8, y: 7 },
  ] as const;
  for (const e of evs) fx.onEvent(e as never, 2, theme.playerColors);
  fx.update(110);
  const p = new RasterPainter(f.width * cell, f.height * cell);
  p.clear('#000000');
  theme.drawStatic(p, f, { cell, quality: 2 });
  theme.drawDynamic(p, f, { cell, quality: 2 });
  fx.draw(p, cell, theme.particleShape);
  p.save_png(join(out, `${name}.png`));
}

/** One moment from each kind of mission. */
function missionScenes(): Array<[string, GameState]> {
  const rescue = createAdventure(12, 2);
  rescue.players[0].x = 5500;
  rescue.players[0].y = 7500;
  rescue.trail = Array.from({ length: 30 }, (_, i) => ({ x: 5500 - Math.min(i, 8) * 170, y: 7500 - Math.max(0, i - 8) * 170 }));
  rescue.chicks.forEach((c, i) => {
    rescue.tiles[c.i] = Tile.Empty;
    if (i < 2) Object.assign(c, { line: i, x: rescue.trail[(i + 1) * 5].x, y: rescue.trail[(i + 1) * 5].y });
  });
  const dark = createAdventure(3, 4);
  dark.players[0].x = 5500;
  dark.bombs.push({ id: 1, owner: 0, x: 3, y: 7, timer: 60, range: 2, pass: [], remote: false, dir: null, off: 0, air: 0, flight: 0 });
  dark.players[0].y = 5500;
  const boss = createAdventure(4, LEVELS.length - 1);
  for (let i = 0; i < 200; i++) step(boss);
  boss.flames = [{ x: boss.boss!.x + 1, y: boss.boss!.y + 1, ttl: 8 }];
  const air = createAdventure(4, LEVELS.length - 1);
  while (air.boss!.mode !== 'air' || air.boss!.timer > 16) step(air);
  return [['rescue', rescue], ['dark', dark], ['boss', boss], ['air', air]];
}

function shrinkScene(): GameState {
  const s = midGame(4, 5);
  s.over = false;
  s.timeLeft = SHRINK_START;
  for (let i = 0; i < 160; i++) step(s);
  return s;
}

for (const theme of [cartoonTheme, classicTheme]) {
  for (const [name, scene] of missionScenes()) renderBoard(theme, scene, 36, 2, `${theme.id}-${name}`);
  renderBoard(theme, shrinkScene(), 44, 2, `${theme.id}-shrink`);
  renderEffects(theme, midGame(4, 5), 56, `${theme.id}-effects`);
  renderBoard(theme, midGame(4, 5), 56, 2, `${theme.id}-board4`);
  renderBoard(theme, midGame(6, 8), 48, 2, `${theme.id}-board6`);
  renderBoard(theme, midGame(4, 5), 28, 2, `${theme.id}-board4-phone`);
  renderBoard(theme, midGame(4, 5), 56, 0, `${theme.id}-board4-low`);
  renderSheet(theme, `${theme.id}-sheet`, 2);
}
console.log('wrote previews to', out);
