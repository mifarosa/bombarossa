import { describe, expect, it } from 'vitest';
import { arena, bomb } from './test-utils';
import {
  BATTLE_TICKS,
  BOMB_TIMER,
  BOSS_AIR,
  BOSS_FUSE,
  BOSS_REST,
  CATCH_BONUS,
  Goal,
  bestCarry,
  bossSpots,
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
    const def = LEVELS[level as number];
    for (let seed = 0; seed < 40; seed++) {
      const s = createAdventure(seed, level as number);
      const at = (x: number, y: number) => s.tiles[idx(s.width, x, y)];
      const hidden = [...s.gifts.map((g) => g.i), ...s.chicks.map((c) => c.i)];
      if (s.exit) hidden.push(idx(s.width, s.exit.x, s.exit.y));
      expect(new Set(hidden).size).toBe(hidden.length); // nothing shares a crate
      for (const i of hidden) {
        const isNest = def.goal === 'rescue' && i === idx(s.width, s.exit!.x, s.exit!.y);
        expect(s.tiles[i]).toBe(isNest ? Tile.Empty : Tile.Block);
      }
      expect(!!s.exit).toBe(def.goal === 'clear' || def.goal === 'rescue');
      expect(s.chicks).toHaveLength(def.chicks ?? 0);
      expect(!!s.boss).toBe(def.goal === 'boss');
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
    s.enemies = [createEnemy(0, 'hunter', 5, 1)]; // just within sight
    run(s, 30);
    expect(cellOf(s.enemies[0].x)).toBeLessThan(4);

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

describe('missions', () => {
  const levelOf = (goal: Goal) => LEVELS.findIndex((l) => l.goal === goal);
  /** An empty version of a level: no enemies, no crates except the ones hiding chicks. */
  const calm = (goal: Goal) => {
    const s = createAdventure(5, levelOf(goal));
    const keep = new Set(s.chicks.map((c) => c.i));
    s.enemies = [];
    s.tiles = s.tiles.map((t, i) => (t === Tile.Block && !keep.has(i) ? Tile.Empty : t));
    return s;
  };

  it('rescue: chicks come out of their crate, follow in line, and open the nest together', () => {
    const s = calm('rescue');
    const { exit } = s;
    const events: string[] = [];
    s.chicks.forEach((c, n) => {
      const [x, y] = [c.i % s.width, Math.floor(c.i / s.width)];
      put(s, 0, x, y);
      run(s, 1);
      expect(c.line).toBe(-1); // still under the crate
      const before = cloneState(s);
      s.tiles[c.i] = Tile.Empty;
      run(s, 1);
      events.push(...diffEvents(before, s).map((e) => e.type));
      expect(c.line).toBe(n);
    });
    expect(events.filter((e) => e === 'chickFound')).toHaveLength(3);
    expect(events).toContain('exitOpened');
    s.tiles.fill(Tile.Empty);
    put(s, 0, 2, 2);
    s.trail = [];
    run(s, 25, { dir: 'right' });
    const xs = s.chicks.map((c) => c.x);
    expect(s.players[0].x).toBeGreaterThan(xs[0]);
    expect(xs[0]).toBeGreaterThan(xs[1]);
    expect(xs[1]).toBeGreaterThan(xs[2]);
    put(s, 0, exit!.x, exit!.y);
    run(s, 1);
    expect(s).toMatchObject({ over: true, winner: 0 });
  });

  it('rescue: fire does not hurt chicks and a fall does not lose them', () => {
    const s = calm('rescue');
    s.chicks.forEach((c, n) => (c.line = n));
    s.flames = s.chicks.map((c) => ({ x: cellOf(c.x), y: cellOf(c.y), ttl: 9 }));
    s.flames.push({ x: 1, y: 1, ttl: 9 });
    run(s, 1);
    expect(s.players[0].alive).toBe(false);
    run(s, RESPAWN_TICKS + 2);
    expect(s.players[0].alive).toBe(true);
    expect(s.chicks.every((c) => c.line >= 0)).toBe(true);
    expect(s.chicks.every((c) => cellOf(c.x) === 1 && cellOf(c.y) === 1)).toBe(true);
  });

  it('survive: newcomers arrive asleep, never on top of the player, and lasting wins', () => {
    const s = calm('survive');
    let arrivals = 0;
    while (!s.over) {
      const before = cloneState(s);
      s.players[0].shield = 5;
      run(s, 1);
      for (const e of diffEvents(before, s)) {
        if (e.type !== 'enemyArrived') continue;
        arrivals++;
        expect(Math.abs(e.x - cellOf(s.players[0].x)) + Math.abs(e.y - cellOf(s.players[0].y))).toBeGreaterThanOrEqual(5);
      }
      expect(s.enemies.length).toBeLessThanOrEqual(LEVELS[s.level].wave!.crowd);
    }
    expect(s).toMatchObject({ winner: 0, timeLeft: 0 });
    expect(arrivals).toBeGreaterThanOrEqual(4);
  });

  it('a sleeping enemy does not hurt', () => {
    const s = calm('clear');
    s.enemies = [{ ...createEnemy(0, 'hunter', 1, 1), sleep: 20 }];
    run(s, 10);
    expect(s.players[0].alive).toBe(true);
    run(s, 12);
    expect(s.players[0].alive).toBe(false);
  });
});

describe('Gümbür', () => {
  const bossLevel = () => {
    const s = createAdventure(5, LEVELS.length - 1);
    s.tiles = s.tiles.map((t) => (t === Tile.Block ? Tile.Empty : t));
    return s;
  };
  const blast = (s: GameState) => s.flames.push({ x: s.boss!.x, y: s.boss!.y, ttl: 5 });

  it('gives a fair warning before it lands and stays long enough for a bomb', () => {
    expect(Math.min(...BOSS_AIR)).toBeGreaterThanOrEqual(30); // a second
    expect(Math.min(...BOSS_REST)).toBeGreaterThan(BOMB_TIMER);
  });

  it('only ever lands on its spots, clears them, and never next to the start corner', () => {
    const s = bossLevel();
    const spots = bossSpots(s.width, s.height).map((c) => c.join());
    for (let i = 0; i < 30 * 120; i++) {
      s.players[0].shield = 5;
      if (i % 700 === 699) blast(s);
      run(s, 1);
      if (s.boss!.mode !== 'rest') continue;
      const { x, y } = s.boss!;
      expect(spots).toContain(`${x},${y}`);
      expect(Math.max(Math.abs(x - 1), Math.abs(y - 1))).toBeGreaterThan(1);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(s.tiles[idx(s.width, x + dx, y + dy)]).toBe(Tile.Empty);
    }
  });

  it('loses one piece of fuse per blast, then calms down and the level is won', () => {
    const s = bossLevel();
    let hits = 0;
    for (let i = 0; i < 30 * 200 && !s.over; i++) {
      s.players[0].shield = 5;
      const before = cloneState(s);
      if (s.boss!.mode === 'rest') blast(s);
      run(s, 1);
      hits += diffEvents(before, s).filter((e) => e.type === 'bossHit').length;
    }
    expect(hits).toBe(BOSS_FUSE);
    expect(s).toMatchObject({ over: true, winner: 0 });
    expect(s.enemies).toHaveLength(0);
  });

  it('does not burn its own fuse with the bombs it throws', () => {
    const s = bossLevel();
    for (let i = 0; i < 30 * 200; i++) {
      s.players[0].shield = 5;
      s.lives = 3;
      run(s, 1);
    }
    expect(s.boss!.fuse).toBe(BOSS_FUSE);
  });

  it('hurts to touch and crushes whoever stands on its shadow', () => {
    const touch = bossLevel();
    put(touch, 0, touch.boss!.x + 1, touch.boss!.y);
    run(touch, 1);
    expect(touch.players[0].alive).toBe(false);

    const crushed = bossLevel();
    while (crushed.boss!.mode !== 'air') run(crushed, 1);
    put(crushed, 0, crushed.boss!.x, crushed.boss!.y);
    while (crushed.boss!.mode === 'air') run(crushed, 1);
    expect(crushed.players[0].alive).toBe(false);
  });
});

describe('rewards and help', () => {
  const finished = (over: Partial<GameState>, level = 0) => Object.assign(createAdventure(1, level), { over: true, winner: 0, lives: 3 }, over);

  it('always gives a star for finishing, more for unhurt and quick', () => {
    const full = LEVELS[0].seconds * 30;
    expect(starsFor(finished({ tick: 300 }), 3).total).toBe(3);
    expect(starsFor(finished({ tick: full - 300 }), 3)).toMatchObject({ unhurt: true, bonus: false, total: 2 });
    expect(starsFor(finished({ lives: 1, tick: full * 2 }), 3)).toMatchObject({ unhurt: false, bonus: false, total: 1 });
    expect(starsFor(finished({ winner: null, lives: 0 }), 3).total).toBe(0);
  });

  it('rewards catching instead of speed when the task is to hold out', () => {
    const level = LEVELS.findIndex((l) => l.goal === 'survive');
    expect(starsFor(finished({ caught: CATCH_BONUS }, level), 3).bonus).toBe(true);
    expect(starsFor(finished({ caught: 1, tick: 10 }, level), 3).bonus).toBe(false);
  });

  it('every hat can be earned, the first right away and the last from Gümbür', () => {
    expect(hatsUnlocked([])).toEqual([0]);
    expect(hatsUnlocked([1])).toEqual([0, 1]);
    expect(hatsUnlocked(LEVELS.map(() => 3))).toHaveLength(HATS.length);
    const onlyBoss = LEVELS.map((_, i) => (i === LEVELS.length - 1 ? 1 : 0));
    expect(hatsUnlocked(onlyBoss)).toEqual([0, 1, HATS.length - 1]);
  });

  it('keeps the best of what was collected', () => {
    const a = { ...startingCarry(0), maxBombs: 4, kick: true };
    const b = { ...startingCarry(0), range: 5, remote: true };
    expect(bestCarry(a, b)).toMatchObject({ maxBombs: 4, range: 5, kick: true, remote: true, throw: false });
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
