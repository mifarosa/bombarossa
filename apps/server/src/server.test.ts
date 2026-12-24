import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket as WsClient } from 'ws';
import { MAX_NAME_LENGTH, NICKNAMES, OnlineGame, isNickname, UNIT, type JoinMode, type OnlineStatus } from '@bombarossa/game-core';
import { normalizeCode, safeHat, safeName } from './names.js';
import { startServer, type RunningServer } from './server.js';

let server: RunningServer;
const clients: OnlineGame[] = [];

beforeEach(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1', quickLobbyMs: 400, botTakeoverMs: 300 });
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  await server.close();
});

function connect(mode: JoinMode, name = 'Test'): OnlineGame {
  const g = new OnlineGame({ url: `ws://127.0.0.1:${server.port}`, name, mode });
  clients.push(g);
  return g;
}

async function waitFor(cond: () => boolean, what: string, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timeout waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const statusIs = (g: OnlineGame, s: OnlineStatus) => () => g.status === s;

/** Drives the client the way the app does: an update call every ~16 ms. */
function pump(games: OnlineGame[]): () => void {
  const timer = setInterval(() => games.forEach((g) => g.update(performance.now())), 16);
  return () => clearInterval(timer);
}

describe('names', () => {
  it('lets only listed nicknames through', () => {
    expect(safeName('Karpuz')).toBe('Karpuz');
    for (const bad of ['Ali Veli 3-B', '<script>', '', 42, undefined, 'karpuz ']) {
      expect(isNickname(safeName(bad))).toBe(true);
    }
    expect(NICKNAMES.every((n) => n.length <= MAX_NAME_LENGTH)).toBe(true);
    expect(new Set(NICKNAMES).size).toBe(NICKNAMES.length);
  });

  it('checks the hat', () => {
    expect([safeHat(3), safeHat(-1), safeHat(999), safeHat('2'), safeHat(1.5)]).toEqual([3, 0, 0, 0, 0]);
  });

  it('normalizes room codes', () => {
    expect(normalizeCode('abcd')).toBe('ABCD');
    expect(normalizeCode(' a-b c d ')).toBe('ABCD');
    expect(normalizeCode('ABC')).toBeNull();
    expect(normalizeCode('ABCO')).toBeNull(); // O is not used
    expect(normalizeCode(42)).toBeNull();
  });
});

describe('rooms and lobby', () => {
  it('creates a room with a code that a friend can join', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host in lobby');
    expect(host.code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(host.lobby?.host).toBe(true);

    const friend = connect({ kind: 'join', code: host.code.toLowerCase() }, 'Simit');
    await waitFor(statusIs(friend, 'lobby'), 'friend in lobby');
    await waitFor(() => host.lobby?.players.length === 2, 'host sees friend');
    expect(friend.lobby?.host).toBe(false);
    expect(host.lobby?.players.map((p) => p.name)).toEqual(['Karpuz', 'Simit']);
  });

  it('rejects unknown codes', async () => {
    const g = connect({ kind: 'join', code: 'ZZZZ' });
    await waitFor(statusIs(g, 'error'), 'error state');
    expect(g.error?.code).toBe('no_room');
  });

  it('rejects joining a full room', async () => {
    const host = connect({ kind: 'create' }, 'P0');
    await waitFor(statusIs(host, 'lobby'), 'host');
    const others: OnlineGame[] = [];
    for (let i = 1; i < 6; i++) {
      const g = connect({ kind: 'join', code: host.code }, `P${i}`);
      others.push(g);
      await waitFor(statusIs(g, 'lobby'), `player ${i}`);
    }
    const seventh = connect({ kind: 'join', code: host.code }, 'P6');
    await waitFor(statusIs(seventh, 'error'), 'seventh rejected');
    expect(seventh.error?.code).toBe('room_full');
  });

  it('needs two players unless bots are on, and only the host may start', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    host.startMatch();
    await waitFor(() => host.error?.code === 'need_players', 'need_players error');

    const friend = connect({ kind: 'join', code: host.code }, 'Friend');
    await waitFor(statusIs(friend, 'lobby'), 'friend');
    friend.startMatch();
    await waitFor(() => friend.error?.code === 'not_host', 'not_host error');
    expect(host.status).toBe('lobby');
  });

  it('starts a 2-player match without bots and sends snapshots', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    const friend = connect({ kind: 'join', code: host.code }, 'Friend');
    await waitFor(() => host.lobby?.players.length === 2, 'both in lobby');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'host playing');
    await waitFor(statusIs(friend, 'playing'), 'friend playing');
    const stop = pump([host, friend]);
    await new Promise((r) => setTimeout(r, 300));
    stop();
    const f = host.getFrame(performance.now())!;
    expect(f.players).toHaveLength(2);
    expect([f.width, f.height]).toEqual([13, 11]);
    expect(f.tick).toBeGreaterThan(3);
    expect(host.you).toBe(0);
    expect(friend.you).toBe(1);
  });

  it('fills a bot-enabled 6-player room and uses the large arena', async () => {
    const clientsIn: OnlineGame[] = [];
    const host = connect({ kind: 'create' }, 'P0');
    await waitFor(statusIs(host, 'lobby'), 'host');
    clientsIn.push(host);
    for (let i = 1; i < 5; i++) {
      const g = connect({ kind: 'join', code: host.code }, `P${i}`);
      clientsIn.push(g);
      await waitFor(statusIs(g, 'lobby'), `player ${i}`);
    }
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    const f = host.getFrame(performance.now())!;
    expect(f.players).toHaveLength(5);
    expect([f.width, f.height]).toEqual([15, 13]);
  });

  it('quick match fills the match with bots after the lobby timeout', async () => {
    const a = connect({ kind: 'quick' }, 'A');
    const b = connect({ kind: 'quick' }, 'B');
    await waitFor(statusIs(a, 'lobby'), 'a lobby');
    await waitFor(statusIs(b, 'lobby'), 'b lobby');
    expect(a.code).toBe(b.code);
    await waitFor(statusIs(a, 'playing'), 'a playing');
    await waitFor(statusIs(b, 'playing'), 'b playing');
    expect(a.getFrame(performance.now())!.players).toHaveLength(4);
    expect(a.players.filter((p) => p.bot)).toHaveLength(2);
  });

  it('a started match is no longer joinable', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    host.setBots(true);
    await waitFor(() => host.lobby?.bots === true, 'bots enabled');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    const late = connect({ kind: 'join', code: host.code }, 'Late');
    await waitFor(statusIs(late, 'error'), 'late rejected');
    expect(late.error?.code).toBe('started');
  });
});

describe('gameplay over the network', () => {
  it('moves the local player instantly (prediction) and stays in sync with the server', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    const friend = connect({ kind: 'join', code: host.code }, 'Friend');
    await waitFor(() => host.lobby?.players.length === 2, 'both in lobby');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    await waitFor(statusIs(friend, 'playing'), 'friend playing');
    const stop = pump([host, friend]);

    const startX = host.getFrame(performance.now())!.players[0].x;
    host.setDir('right');
    await new Promise((r) => setTimeout(r, 250));
    // predicted position has already advanced, with no wait for the server
    const during = host.getFrame(performance.now())!.players[0].x;
    expect(during).toBeGreaterThan(startX + 0.5);

    host.setDir(null);
    await new Promise((r) => setTimeout(r, 500));
    stop();

    const room = [...server.manager.rooms.values()][0];
    const serverPlayer = room.game!.players[0];
    const clientPlayer = host.getFrame(performance.now())!.players[0];
    expect(Math.abs(clientPlayer.x - serverPlayer.x / UNIT)).toBeLessThan(0.05);
    expect(Math.abs(clientPlayer.y - serverPlayer.y / UNIT)).toBeLessThan(0.05);
    // the other client sees player 0 at the same place (interpolated)
    const seenByFriend = friend.getFrame(performance.now())!.players[0];
    expect(Math.abs(seenByFriend.x - serverPlayer.x / UNIT)).toBeLessThan(0.3);
  });

  it('places a bomb and reports the sound event once', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    host.setBots(true);
    await waitFor(() => host.lobby?.bots === true, 'bots');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    const stop = pump([host]);
    host.pressBomb();
    await new Promise((r) => setTimeout(r, 400));
    stop();
    const events = host.drainEvents().filter((e) => e.type === 'bombPlaced' && e.owner === 0);
    expect(events).toHaveLength(1);
    const room = [...server.manager.rooms.values()][0];
    expect(room.game!.bombs.some((b) => b.owner === 0)).toBe(true);
    expect(host.getFrame(performance.now())!.bombs.filter((b) => !b.predicted).length).toBeGreaterThan(0);
  });

  it('carries the action button and abilities over the wire', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    host.setBots(true, 'hard');
    await waitFor(() => host.lobby?.skill === 'hard', 'bot skill');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    const game = [...server.manager.rooms.values()][0].game!;
    game.players[0].remote = true;
    const stop = pump([host]);
    await waitFor(() => host.getFrame(performance.now())!.loadout.remote, 'ability arrives');
    host.pressBomb();
    await waitFor(() => game.bombs.some((b) => b.owner === 0 && b.remote), 'remote bomb');
    game.players[0].shield = 1000; // standing on it
    host.pressAction();
    await waitFor(() => !game.bombs.some((b) => b.owner === 0), 'detonated');
    stop();
    const f = host.getFrame(performance.now())!;
    expect(f.mode).toBe('battle');
    expect(f.secondsLeft).toBeGreaterThan(100);
  });

  it('lets a client reconnect with its token and continue the same match', async () => {
    const host = connect({ kind: 'create' }, 'Karpuz');
    await waitFor(statusIs(host, 'lobby'), 'host');
    host.setBots(true);
    await waitFor(() => host.lobby?.bots === true, 'bots');
    host.startMatch();
    await waitFor(statusIs(host, 'playing'), 'playing');
    const stop = pump([host]);
    const tokenBefore = host.token;

    // simulate a network drop
    (host as unknown as { ws: { close(): void } }).ws.close();
    await waitFor(statusIs(host, 'reconnecting'), 'reconnecting');
    await waitFor(statusIs(host, 'playing'), 'playing again', 6000);
    stop();
    expect(host.token).toBe(tokenBefore);
    expect(host.you).toBe(0);
    expect(server.manager.rooms.size).toBe(1);
  });

  it('survives garbage and floods without crashing', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
    await new Promise((r) => (ws.onopen = r));
    ws.send('not json');
    ws.send('{"t":42}');
    ws.send(JSON.stringify({ t: 'input', seq: 'x', dir: 'sideways', bomb: 1 }));
    for (let i = 0; i < 2000; i++) ws.send(JSON.stringify({ t: 'ping', c: i }));
    await new Promise((r) => setTimeout(r, 200));
    const res = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect((await res.json()).ok).toBe(true);
    ws.close();
  });
});

describe('connection hygiene', () => {
  /** A raw socket that records every message it receives. */
  async function raw(url = `ws://127.0.0.1:${server.port}`) {
    const ws = new WebSocket(url);
    const inbox: Array<Record<string, unknown>> = [];
    ws.onmessage = (e) => inbox.push(JSON.parse(String(e.data)));
    await new Promise((r) => (ws.onopen = r));
    const next = async (t: string) => {
      await waitFor(() => inbox.some((m) => m.t === t), `message ${t}`);
      return inbox.filter((m) => m.t === t).at(-1)!;
    };
    return { ws, inbox, next };
  }

  it('a rejoin moves the socket out of the room it was in', async () => {
    const a = await raw();
    a.ws.send(JSON.stringify({ t: 'create', name: 'A' }));
    const roomA = await a.next('lobby');

    const b = await raw();
    b.ws.send(JSON.stringify({ t: 'create', name: 'B' }));
    const roomB = await b.next('lobby');
    expect(server.manager.find(roomB.code as string)?.connectedCount).toBe(1);

    // b comes back to the seat it holds in room A (e.g. after an app restart).
    b.inbox.length = 0;
    b.ws.send(JSON.stringify({ t: 'rejoin', token: roomA.token }));
    await b.next('lobby');
    // Room B must not keep a ghost player that points at b's socket.
    expect(server.manager.find(roomB.code as string)?.connectedCount ?? 0).toBe(0);
    a.ws.close();
    b.ws.close();
  });

  it('forgets an address once all its sockets are closed', async () => {
    const a = await raw();
    await waitFor(() => server.connectionsFrom('127.0.0.1') === 1, 'counted');
    a.ws.close();
    await waitFor(() => server.trackedIps() === 0, 'address forgotten');
  });

  it('drops a socket that stops answering pings', async () => {
    await server.close();
    server = await startServer({ port: 0, host: '127.0.0.1', heartbeatMs: 50 });
    const silent = new WsClient(`ws://127.0.0.1:${server.port}`, { autoPong: false });
    let closed = false;
    silent.on('close', () => (closed = true));
    await new Promise((r) => silent.on('open', r));
    await waitFor(() => closed, 'silent socket dropped', 2000);
  });
});
