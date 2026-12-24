import { describe, expect, it } from 'vitest';
import { arena, bomb } from './test-utils';
import {
  BATTLE_TICKS,
  BotSkill,
  GameState,
  HATS,
  HALF,
  Input,
  LEVELS,
  LocalGame,
  REMOTE_TIMER,
  RESPAWN_TICKS,
  SHRINK_START,
  THROW_TICKS,
  Tile,
  UNIT,
  applySnapshot,
  botInput,
  carryFrom,
  cellOf,
  centerOf,
  changedTiles,
  cloneState,
  createAdventure,
  createEnemy,
  createGame,
  diffEvents,
  idx,
  isExitOpen,
  makeSnapshot,
  shrinkOrder,
  startingCarry,
  starsFor,
  hatsUnlocked,
  withHelp,
  step,
} from './index';

const put = (s: GameState, id: number, x: number, y: number) => {
  s.players[id].x = centerOf(x);
  s.players[id].y = centerOf(y);
};
const run = (s: GameState, ticks: number, input: Partial<Input> = {}) => {
  for (let i = 0; i < ticks; i++) step(s, { 0: { dir: null, bomb: false, ...input } });
};

describe('kick', () => {
  function kickSetup() {
    const s = arena(2);
    put(s, 0, 3, 5);
    put(s, 1, 1, 1);
    s.players[0].kick = true;
    s.bombs.push(bomb({ x: 4, y: 5, timer: 80 }));
    return s;
  }

  it('sends a bomb sliding until something stops it, and it stays on the grid', () => {
    const s = kickSetup();
    s.tiles[idx(s.width, 9, 5)] = Tile.Block;
    run(s, 40, { dir: 'right' });
    expect(s.bombs[0]).toMatchObject({ x: 8, y: 5, off: 0, dir: null });
  });

  it('needs the ability', () => {
    const s = kickSetup();
    s.players[0].kick = false;
    run(s, 40, { dir: 'right' });
    expect(s.bombs[0].x).toBe(4);
    expect(s.players[0].x).toBe(4 * UNIT - HALF);
  });

  it('does not push a bomb into a player', () => {
    const s = kickSetup();
    put(s, 1, 5, 5);
    run(s, 20, { dir: 'right' });
    expect(s.bombs[0].x).toBe(4);
  });
});

describe('remote bombs', () => {
  it('wait for the button', () => {
    const s = arena(2);
    s.players[0].remote = true;
    put(s, 0, 3, 5);
    run(s, 1, { bomb: true });
    put(s, 0, 9, 9);
    put(s, 1, 1, 1);
    run(s, 120);
    expect(s.bombs).toHaveLength(1);
    run(s, 1, { action: true });
    expect(s.bombs).toHaveLength(0);
    expect(s.flames.some((f) => f.x === 3 && f.y === 5)).toBe(true);
  });

  it('go off by themselves eventually', () => {
    const s = arena(2);
    s.players[0].remote = true;
    run(s, 1, { bomb: true });
    put(s, 0, 9, 5);
    run(s, REMOTE_TIMER);
    expect(s.bombs).toHaveLength(0);
  });

  it('only react to their owner having the ability', () => {
    const s = arena(2);
    s.bombs.push(bomb({ owner: 1, remote: true, x: 5, y: 5 }), bomb({ id: 2, owner: 0, x: 7, y: 7 }));
    run(s, 1, { action: true });
    expect(s.bombs).toHaveLength(2);
  });
});

describe('throw', () => {
  it('lobs the bomb over obstacles onto a free cell, pausing its fuse', () => {
    const s = arena(2);
    s.players[0].throw = true;
    s.players[0].facing = 'right';
    put(s, 0, 2, 5);
    put(s, 1, 1, 1);
    s.tiles[idx(s.width, 3, 5)] = Tile.Wall;
    s.tiles[idx(s.width, 5, 5)] = Tile.Block; // 3 cells away is taken, so it lands one further
    s.bombs.push(bomb({ x: 2, y: 5, timer: 50, pass: [0] }));
    run(s, 1, { action: true });
    expect(s.bombs[0].air).toBe(THROW_TICKS - 1);
    run(s, THROW_TICKS - 1);
    expect(s.bombs[0]).toMatchObject({ x: 6, y: 5, air: 0, dir: null });
    expect(s.bombs[0].timer).toBeGreaterThanOrEqual(48);
  });

  it('does nothing without a landing spot', () => {
    const s = arena(2);
    s.players[0].throw = true;
    s.players[0].facing = 'left';
    put(s, 0, 2, 5);
    s.bombs.push(bomb({ x: 2, y: 5, pass: [0] }));
    run(s, 1, { action: true });
    expect(s.bombs[0]).toMatchObject({ x: 2, y: 5, air: 0 });
  });
});

describe('shrinking arena', () => {
  it.each([[13, 11], [15, 13]])('covers every open cell of %ix%i exactly once, ending in the middle', (w, h) => {
    const order = shrinkOrder(w, h);
    expect(new Set(order.map((c) => c.join())).size).toBe(order.length);
    expect(order).toHaveLength((w - 2) * (h - 2) - ((w - 3) / 2) * ((h - 3) / 2));
    const [x, y] = order[order.length - 1];
    expect(Math.abs(x - (w - 1) / 2) + Math.abs(y - (h - 1) / 2)).toBeLessThanOrEqual(3);
  });

  it.each([2, 6])('always ends a battle between %i passive players before the clock runs out', (n) => {
    const s = createGame(4, n);
    for (let i = 0; i < BATTLE_TICKS && !s.over; i++) step(s);
    expect(s.over).toBe(true);
  });

  it('crushes players inside and pushes out those only touching', () => {
    const s = arena(3);
    s.timeLeft = SHRINK_START;
    const [x, y] = shrinkOrder(s.width, s.height)[0];
    put(s, 0, x, y);
    put(s, 1, x + 1, y);
    s.players[1].x -= 400; // leaning over the first cell, centre still outside
    put(s, 2, 9, 9);
    for (let i = 0; i < 12; i++) step(s);
    expect(s.players[0].alive).toBe(false);
    expect(s.players[1].alive).toBe(true);
    expect(s.players[1].x).toBe((x + 1) * UNIT + HALF);
  });

  it('is replayed by clients: walls, clock and abilities survive the snapshot', () => {
    const s = createGame(4, 4);
    const client = cloneState(s);
    s.players[2].kick = s.players[2].remote = true;
    s.timeLeft = SHRINK_START + 1;
    s.bombs.push(bomb({ x: 5, y: 5, remote: true, dir: 'left', off: -200 }));
    let before = s.tiles.slice();
    for (let i = 0; i < 100; i++) {
      step(s);
      applySnapshot(client, JSON.parse(JSON.stringify(makeSnapshot(s, changedTiles(before, s.tiles)))));
      before = s.tiles.slice();
    }
    expect(s.shrunk).toBeGreaterThan(5);
    expect(client.tiles).toEqual(s.tiles);
    expect(client.players).toEqual(s.players);
    expect(client.bombs).toEqual(s.bombs);
    expect([client.timeLeft, client.shrunk]).toEqual([s.timeLeft, s.shrunk]);
  });
});

describe('adventure', () => {
  const clear = (level = 0) => {
    const s = createAdventure(5, level);
    s.enemies = [];
    s.tiles = s.tiles.map((t) => (t === Tile.Block ? Tile.Empty : t));
    return s;
  };

  it.each(LEVELS.map((l, i) => [i, l.name]))('level %i (%s) is valid for many seeds', (level) => {
    for (let seed = 0; seed < 40; seed++) {
      const s = createAdventure(seed, level as number);
      const def = LEVELS[level as number];
      const at = (x: number, y: number) => s.tiles[idx(s.width, x, y)];
      expect(at(s.exit!.x, s.exit!.y)).toBe(Tile.Block); // hidden
      expect(s.gifts[0].i).not.toBe(idx(s.width, s.exit!.x, s.exit!.y));
      expect(s.tiles[s.gifts[0].i]).toBe(Tile.Block);
      expect(s.enemies).toHaveLength(Object.values(def.enemies).reduce((a, b) => a + b, 0));
      for (const e of s.enemies) {
        expect(at(e.tx, e.ty)).toBe(Tile.Empty);
        expect(Math.abs(e.tx - 1) + Math.abs(e.ty - 1)).toBeGreaterThanOrEqual(6);
      }
      // everything that isn't a wall can be reached by blasting through crates
      const seen = new Set(['1,1']);
      const todo = [[1, 1]];
      while (todo.length) {
        const [x, y] = todo.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${x + dx},${y + dy}`;
          if (at(x + dx, y + dy) === Tile.Wall || seen.has(k)) continue;
          seen.add(k);
          todo.push([x + dx, y + dy]);
        }
      }
      expect(seen.size).toBe(s.tiles.filter((t) => t !== Tile.Wall).length);
    }
  });

  it('is won on the exit only after all enemies are gone', () => {
    const s = clear();
    s.enemies = [createEnemy(0, 'wander', 9, 1)];
    s.exit = { x: 1, y: 2 };
    put(s, 0, 1, 2);
    run(s, 1);
    expect(isExitOpen(s)).toBe(false);
    expect(s.over).toBe(false);
    s.enemies = [];
    run(s, 1);
    expect(s).toMatchObject({ over: true, winner: 0 });
  });

  it('costs a life to touch an enemy, then respawns with a shield; the last life ends it', () => {
    const s = clear();
    const lives = s.lives;
    s.enemies = [createEnemy(0, 'wander', 4, 1)];
    put(s, 0, 4, 1);
    run(s, 1);
    expect(s.players[0].alive).toBe(false);
    expect(s.lives).toBe(lives - 1);
    run(s, RESPAWN_TICKS);
    expect(s.players[0].alive).toBe(true);
    expect([cellOf(s.players[0].x), cellOf(s.players[0].y)]).toEqual([1, 1]);
    s.enemies = [createEnemy(0, 'wander', 1, 1)];
    run(s, 1);
    expect(s.players[0].alive).toBe(true); // shielded
    s.lives = 1;
    s.players[0].shield = 0;
    s.enemies = [createEnemy(0, 'wander', 1, 1)];
    run(s, 1);
    expect(s).toMatchObject({ over: true, winner: null, lives: 0 });
  });

  it('takes a life when the clock runs out and hands out more time', () => {
    const s = clear();
    s.timeLeft = 1;
    const lives = s.lives;
    run(s, RESPAWN_TICKS + 2);
    expect(s.lives).toBe(lives - 1);
    expect(s.players[0].alive).toBe(true);
    expect(s.timeLeft).toBeGreaterThan(1000);
  });

  it('hunters close in, seepers walk through crates, wanderers never enter one', () => {
    const s = clear();
    s.enemies = [createEnemy(0, 'hunter', 7, 1)];
    run(s, 45);
    expect(cellOf(s.enemies[0]?.x ?? 0)).toBeLessThan(5);

    const wall = clear();
    for (let y = 1; y < wall.height - 1; y++) wall.tiles[idx(wall.width, 3, y)] = Tile.Block;
    wall.enemies = [createEnemy(0, 'seeper', 5, 1), createEnemy(1, 'wander', 7, 5), createEnemy(2, 'hunter', 5, 5)];
    let seeperInCrate = false;
    for (let i = 0; i < 400; i++) {
      run(wall, 1);
      for (const e of wall.enemies) {
        const inCrate = wall.tiles[idx(wall.width, cellOf(e.x), cellOf(e.y))] === Tile.Block;
        if (e.kind === 'seeper') seeperInCrate ||= inCrate;
        else expect(inCrate).toBe(false);
      }
    }
    expect(seeperInCrate).toBe(true);
  });

  it('burns enemies and reports it, and reveals the gift', () => {
    const s = clear();
    s.enemies = [createEnemy(0, 'hunter', 5, 5)];
    s.tiles[idx(s.width, 5, 7)] = Tile.Block;
    s.gifts = [{ i: idx(s.width, 5, 7), kind: 'kick' }];
    s.exit = { x: 9, y: 9 };
    s.bombs.push(bomb({ x: 5, y: 5, timer: 1, range: 2 }));
    const before = cloneState(s);
    run(s, 1);
    const types = diffEvents(before, s).map((e) => e.type);
    expect(types).toContain('enemyDied');
    expect(types).toContain('exitOpened');
    expect(s.powerUps).toEqual([{ x: 5, y: 7, kind: 'kick' }]);
  });

  it('carries power-ups and lives into the next level', () => {
    const s = createAdventure(1, 0, { ...startingCarry(0), maxBombs: 4, kick: true, lives: 2 });
    const next = new LocalGame({ adventure: { level: 1, carry: carryFrom(s) } });
    expect(next.state.players[0]).toMatchObject({ maxBombs: 4, kick: true });
    expect(next.state.lives).toBe(2);
    expect(next.getFrame(0)).toMatchObject({ mode: 'adventure', lives: 2, exit: null });
  });
});

describe('rewards and help', () => {
  const finished = (over: Partial<GameState>) => Object.assign(createAdventure(1, 0), { over: true, winner: 0, lives: 3 }, over);

  it('always gives a star for finishing, more for unhurt and quick', () => {
    const full = LEVELS[0].seconds * 30;
    expect(starsFor(finished({ tick: 300, timeLeft: full - 300 }), 0, 3).total).toBe(3);
    expect(starsFor(finished({ tick: full - 300, timeLeft: 300 }), 0, 3)).toMatchObject({ unhurt: true, quick: false, total: 2 });
    expect(starsFor(finished({ lives: 1, tick: full * 2, timeLeft: 100 }), 0, 3)).toMatchObject({ unhurt: false, quick: false, total: 1 });
    expect(starsFor(finished({ winner: null, lives: 0 }), 0, 3).total).toBe(0);
  });

  it('every hat can be reached and the first one comes right away', () => {
    expect(hatsUnlocked(0)).toBe(1);
    expect(hatsUnlocked(1)).toBe(2);
    expect(hatsUnlocked(LEVELS.length * 3)).toBe(HATS.length);
  });

  it('makes a level easier after failed tries, up to a limit', () => {
    const base = startingCarry(0);
    expect(withHelp(base, 0)).toEqual(base);
    expect(withHelp(base, 1).lives).toBe(base.lives + 1);
    expect(withHelp(base, 3)).toMatchObject({ lives: base.lives + 2, maxBombs: base.maxBombs + 1, range: base.range + 1 });
    expect(withHelp(base, 50)).toEqual(withHelp(base, 3));
  });
});

describe('bot skills', () => {
  /** One bot of `skill` against three easy ones; returns its share of decided matches. */
  function winRate(skill: BotSkill, games: number): number {
    let wins = 0;
    let decided = 0;
    for (let seed = 0; seed < games; seed++) {
      const seat = seed % 4;
      const s = createGame(seed + 100, 4);
      while (!s.over) {
        const inputs: Record<number, Input> = {};
        for (const p of s.players) inputs[p.id] = botInput(s, p.id, p.id === seat ? skill : 'easy');
        step(s, inputs);
      }
      if (s.winner === null) continue;
      decided++;
      if (s.winner === seat) wins++;
    }
    return wins / decided;
  }

  it('hard bots beat easy ones more often than chance', () => {
    expect(winRate('hard', 80)).toBeGreaterThan(0.33);
  }, 30_000); // 80 full matches: slow on a busy machine

  it('pick up power-ups', () => {
    const s = arena(2);
    put(s, 0, 5, 5);
    put(s, 1, 11, 9);
    s.powerUps.push({ x: 5, y: 8, kind: 'kick' });
    for (let i = 0; i < 40; i++) step(s, { 0: botInput(s, 0) });
    expect(s.players[0].kick).toBe(true);
  });
});
