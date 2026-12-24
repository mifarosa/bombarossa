import { cellOf } from './grid';
import { isExitOpen } from './missions';
import { isShrinking } from './shrink';
import { EnemyKind, GameState, PowerUpKind, Tile } from './types';

export type GameEvent =
  | { type: 'bombPlaced'; x: number; y: number; owner: number }
  | { type: 'explosion'; x: number; y: number }
  | { type: 'blockDestroyed'; x: number; y: number }
  | { type: 'powerUpTaken'; playerId: number; kind: PowerUpKind; x: number; y: number }
  | { type: 'playerDied'; playerId: number; x: number; y: number }
  | { type: 'playerRespawned'; playerId: number }
  | { type: 'enemyDied'; kind: EnemyKind; x: number; y: number }
  | { type: 'enemyArrived'; x: number; y: number }
  | { type: 'chickFound'; found: number; total: number; x: number; y: number }
  | { type: 'bossLanded'; x: number; y: number }
  | { type: 'bossHit'; left: number; x: number; y: number }
  | { type: 'exitOpened'; x: number; y: number }
  | { type: 'wallFell'; x: number; y: number }
  | { type: 'shrinkStarted' }
  | { type: 'gameOver'; winner: number | null };

/** Derives sound/effect events by comparing two consecutive states (same on server snapshots and local play). */
export function diffEvents(prev: GameState, next: GameState): GameEvent[] {
  const events: GameEvent[] = [];

  const prevBombs = new Map(prev.bombs.map((b) => [b.id, b]));
  const nextBombs = new Set(next.bombs.map((b) => b.id));
  for (const b of next.bombs) {
    if (!prevBombs.has(b.id)) events.push({ type: 'bombPlaced', x: b.x, y: b.y, owner: b.owner });
  }
  for (const b of prev.bombs) {
    // A bomb can also vanish without a bang, when a falling wall buries it.
    const burning = next.flames.some((f) => Math.abs(f.x - b.x) + Math.abs(f.y - b.y) <= 1);
    if (!nextBombs.has(b.id) && burning) events.push({ type: 'explosion', x: b.x, y: b.y });
  }

  for (let i = 0; i < prev.tiles.length; i++) {
    if (prev.tiles[i] === next.tiles[i]) continue;
    const type = next.tiles[i] === Tile.Wall ? 'wallFell' : 'blockDestroyed';
    events.push({ type, x: i % next.width, y: Math.floor(i / next.width) });
  }

  for (const u of prev.powerUps) {
    const stillThere = next.powerUps.some((n) => n.x === u.x && n.y === u.y);
    if (stillThere) continue;
    const taker = next.players.find((p) => p.alive && cellOf(p.x) === u.x && cellOf(p.y) === u.y);
    if (taker) events.push({ type: 'powerUpTaken', playerId: taker.id, kind: u.kind, x: u.x, y: u.y });
  }

  for (const p of next.players) {
    const before = prev.players[p.id];
    if (before && before.alive && !p.alive) {
      events.push({ type: 'playerDied', playerId: p.id, x: cellOf(p.x), y: cellOf(p.y) });
    } else if (before && !before.alive && p.alive) {
      events.push({ type: 'playerRespawned', playerId: p.id });
    }
  }

  for (const e of prev.enemies) {
    if (!next.enemies.some((n) => n.id === e.id)) {
      events.push({ type: 'enemyDied', kind: e.kind, x: cellOf(e.x), y: cellOf(e.y) });
    }
  }
  for (const e of next.enemies) {
    if (!prev.enemies.some((o) => o.id === e.id)) events.push({ type: 'enemyArrived', x: cellOf(e.x), y: cellOf(e.y) });
  }
  next.chicks.forEach((c, i) => {
    if (c.line < 0 || prev.chicks[i].line >= 0) return;
    const found = next.chicks.filter((o) => o.line >= 0).length;
    events.push({ type: 'chickFound', found, total: next.chicks.length, x: cellOf(c.x), y: cellOf(c.y) });
  });
  if (prev.boss && next.boss) {
    const { x, y, fuse, mode } = next.boss;
    if (prev.boss.mode === 'air' && mode === 'rest') events.push({ type: 'bossLanded', x, y });
    if (fuse < prev.boss.fuse) events.push({ type: 'bossHit', left: fuse, x, y });
  }
  if (next.exit && !isExitOpen(prev) && isExitOpen(next)) events.push({ type: 'exitOpened', ...next.exit });
  if (!isShrinking(prev) && isShrinking(next)) events.push({ type: 'shrinkStarted' });

  if (!prev.over && next.over) events.push({ type: 'gameOver', winner: next.winner });
  return events;
}
