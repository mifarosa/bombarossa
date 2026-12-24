import {
  BOMB_TIMER,
  FLAME_TTL,
  Tile,
  type Dir,
  type PowerUpKind,
  type RenderBomb,
  type RenderBoss,
  type RenderChick,
  type RenderEnemy,
  type RenderFrame,
} from '@bombarossa/game-core';
import { darken, lighten } from './color';
import { drawDarkness } from './dark';
import { drawHat } from './hats';
import type { Painter } from './painter';
import { ENEMY_COLORS, POWERUP_COLORS, type DrawOptions, type HeroLook, type Theme } from './theme';

const PLAYER_COLORS = ['#4fc3f7', '#ff6b81', '#7bed9f', '#ffd166', '#c792ea', '#ff9f43'];

/** Visual scale of the player blob (1 = body diameter of 0.66 cells). */
const PLAYER_SCALE = 1.3;

const FLOOR_A = '#c9ecc9';
const FLOOR_B = '#bce4bd';

function drawStatic(p: Painter, f: RenderFrame, o: DrawOptions): void {
  const c = o.cell;
  const fancy = o.quality > 0;
  const { width: w, height: h, tiles } = f;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && tiles[y * w + x] !== Tile.Empty;

  // floor
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      p.rect(x * c, y * c, c, c, (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B);
    }
  }

  // soft shadows cast onto the floor by walls and blocks
  if (fancy) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (tiles[y * w + x] !== Tile.Empty) continue;
        if (solid(x, y - 1)) p.rect(x * c, y * c, c, c * 0.2, { color: '#1b4d2e', alpha: 0.2 });
        if (solid(x - 1, y)) p.rect(x * c, y * c, c * 0.1, c, { color: '#1b4d2e', alpha: 0.12 });
      }
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[y * w + x];
      const px = x * c;
      const py = y * c;
      if (t === Tile.Wall) {
        const m = c * 0.03;
        const s = c - m * 2;
        if (fancy) {
          p.rrect(px + m, py + m, s, s, c * 0.14, {
            linear: { x0: 0, y0: py, x1: 0, y1: py + c, c0: '#9a90bf', c1: '#6a628f' },
          });
          p.rrect(px + c * 0.12, py + c * 0.1, c * 0.76, c * 0.16, c * 0.08, { color: '#ffffff', alpha: 0.25 });
          p.strokeRRect(px + m, py + m, s, s, c * 0.14, c * 0.05, '#4d4670');
        } else {
          p.rect(px, py, c, c, '#756d9b');
        }
      } else if (t === Tile.Block) {
        const m = c * 0.05;
        const s = c - m * 2;
        if (fancy) {
          p.rrect(px + m, py + m, s, s, c * 0.12, {
            linear: { x0: 0, y0: py, x1: 0, y1: py + c, c0: '#f6c07a', c1: '#d98a3d' },
          });
          // planks
          p.line(px + c * 0.12, py + c * 0.36, px + c * 0.88, py + c * 0.36, c * 0.045, '#9c5a1f', 0.45);
          p.line(px + c * 0.12, py + c * 0.64, px + c * 0.88, py + c * 0.64, c * 0.045, '#9c5a1f', 0.45);
          for (const [nx, ny] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
            p.circle(px + c * nx, py + c * ny, c * 0.04, { color: '#8a4d17', alpha: 0.8 });
          }
          p.rrect(px + c * 0.14, py + c * 0.1, c * 0.5, c * 0.1, c * 0.05, { color: '#ffffff', alpha: 0.3 });
          p.strokeRRect(px + m, py + m, s, s, c * 0.12, c * 0.055, '#9c5a1f');
        } else {
          p.rect(px + m, py + m, s, s, '#e0963f');
        }
      }
    }
  }
}

function drawBomb(p: Painter, b: RenderBomb, t: number, o: DrawOptions): void {
  const { x, y, z, timer, remote } = b;
  const c = o.cell;
  const cx = (x + 0.5) * c;
  const cy = (y + 0.5) * c;
  const elapsed = remote ? 0 : 1 - Math.max(0, Math.min(1, timer / BOMB_TIMER));
  const freq = 2.5 + 9 * elapsed * elapsed; // beats faster as it is about to blow
  const pulse = 1 + 0.07 * Math.sin((2 * Math.PI * freq * t) / 1000);
  const hot = timer < 24 && Math.floor(t / 180) % 2 === 0; // under 3 flashes per second

  if (o.quality > 0) p.oval(cx, cy + c * 0.3, c * 0.3, c * 0.09, { color: '#000000', alpha: 0.25 });
  p.save();
  p.translate(cx, cy - z * c);
  const r = c * 0.34 * pulse;
  if (o.quality > 1) {
    p.circle(0, 0, r, {
      radial: { cx: -c * 0.1, cy: -c * 0.12, r: c * 0.5, c0: hot ? '#aa3333' : '#6b7080', c1: hot ? '#440000' : '#0c0d12' },
    });
    p.circle(-c * 0.12, -c * 0.14, c * 0.07, { color: '#ffffff', alpha: 0.55 });
  } else {
    p.circle(0, 0, r, hot ? '#7a1e1e' : '#15161c');
  }
  p.rrect(-c * 0.09, -r - c * 0.04, c * 0.18, c * 0.1, c * 0.03, '#4b4f5c');
  if (remote) {
    // an aerial with a blinking lamp instead of a fuse
    const lit = Math.floor(t / 260) % 2 === 0;
    p.line(0, -r - c * 0.02, 0, -r - c * 0.16, c * 0.04, '#9aa1b5');
    p.circle(0, -r - c * 0.18, c * 0.07, lit ? POWERUP_COLORS.remote : '#2b5561');
    p.restore();
    return;
  }
  p.line(0, -r - c * 0.02, c * 0.12, -r - c * 0.16, c * 0.045, '#8a5a2b');
  // spark
  const flick = 0.75 + 0.25 * Math.sin(t / 45);
  p.circle(c * 0.12, -r - c * 0.17, c * 0.1 * flick, { color: '#ff9f1a', alpha: 0.55 });
  p.circle(c * 0.12, -r - c * 0.17, c * 0.055 * flick, '#ffe066');
  p.restore();
}

function drawPowerUp(p: Painter, x: number, y: number, kind: PowerUpKind, t: number, o: DrawOptions): void {
  const c = o.cell;
  const bob = Math.sin(t / 260 + x * 1.7 + y) * c * 0.04;
  const base = POWERUP_COLORS[kind];
  p.save();
  p.translate((x + 0.5) * c, (y + 0.5) * c + bob);
  if (o.quality > 0) {
    p.oval(0, c * 0.34 - bob, c * 0.22, c * 0.06, { color: '#000000', alpha: 0.2 });
    p.circle(0, 0, c * 0.4, { color: base, alpha: 0.25 });
  }
  p.circle(0, 0, c * 0.31, o.quality > 1 ? { linear: { x0: 0, y0: -c * 0.3, x1: 0, y1: c * 0.3, c0: lighten(base, 0.25), c1: darken(base, 0.15) } } : base);
  p.strokeCircle(0, 0, c * 0.31, c * 0.045, '#ffffff', 0.9);
  const white = '#ffffff';
  if (kind === 'bomb') {
    p.circle(0, c * 0.03, c * 0.12, white);
    p.line(c * 0.05, -c * 0.07, c * 0.12, -c * 0.14, c * 0.04, white);
  } else if (kind === 'range') {
    p.polygon(
      [0, -0.22, 0.13, -0.02, 0.09, 0.2, -0.09, 0.2, -0.13, -0.02].map((v) => v * c),
      white,
    );
    p.polygon([0, -0.02, 0.06, 0.1, 0, 0.18, -0.06, 0.1].map((v) => v * c), base);
  } else if (kind === 'kick') {
    // a boot
    p.polygon([-0.12, -0.17, 0.02, -0.17, 0.02, 0.0, 0.17, 0.06, 0.17, 0.15, -0.12, 0.15].map((v) => v * c), white);
  } else if (kind === 'throw') {
    // an arc with an arrow head
    p.line(-c * 0.15, c * 0.12, -c * 0.07, -c * 0.07, c * 0.05, white);
    p.line(-c * 0.07, -c * 0.07, c * 0.06, -c * 0.09, c * 0.05, white);
    p.polygon([0.03, -0.18, 0.19, -0.03, 0.02, 0.03].map((v) => v * c), white);
  } else if (kind === 'remote') {
    p.rrect(-c * 0.09, -c * 0.06, c * 0.18, c * 0.24, c * 0.04, white);
    p.circle(0, c * 0.03, c * 0.045, base);
    p.line(0, -c * 0.06, c * 0.07, -c * 0.19, c * 0.04, white);
  } else {
    p.polygon(
      [-0.04, -0.22, 0.12, -0.22, 0.03, -0.03, 0.13, -0.03, -0.08, 0.23, -0.02, 0.03, -0.13, 0.03].map((v) => v * c),
      white,
    );
  }
  p.restore();
}

function drawFlames(p: Painter, f: RenderFrame, o: DrawOptions): void {
  if (f.flames.length === 0) return;
  const c = o.cell;
  const t = f.timeMs;
  const has = new Set(f.flames.map((fl) => fl.y * f.width + fl.x));
  const layers: Array<[number, string]> = [
    [0.96, '#ff6a1a'],
    [0.7, '#ffa726'],
    [0.4, '#fff2a8'],
  ];
  for (const [size, color] of layers) {
    for (const fl of f.flames) {
      const prog = 1 - fl.ttl / FLAME_TTL;
      const s = prog < 0.2 ? 0.55 + 0.45 * (prog / 0.2) : prog > 0.7 ? 0.5 + 0.5 * ((1 - prog) / 0.3) : 1;
      const flick = o.quality > 0 ? 0.95 + 0.05 * Math.sin(t / 40 + fl.x * 3 + fl.y * 5) : 1;
      const a = c * size * s * flick;
      const cx = (fl.x + 0.5) * c;
      const cy = (fl.y + 0.5) * c;
      p.rrect(cx - a / 2, cy - a / 2, a, a, a * 0.32, color);
      // bridge to neighbouring flame cells so a blast reads as one shape
      if (has.has(fl.y * f.width + fl.x - 1)) p.rect(cx - c / 2, cy - a / 2, c / 2, a, color);
      if (has.has(fl.y * f.width + fl.x + 1)) p.rect(cx, cy - a / 2, c / 2, a, color);
      if (has.has((fl.y - 1) * f.width + fl.x)) p.rect(cx - a / 2, cy - c / 2, a, c / 2, color);
      if (has.has((fl.y + 1) * f.width + fl.x)) p.rect(cx - a / 2, cy, a, c / 2, color);
    }
  }
}

const EYE_BLINK_EVERY = 3400;

function drawHero(p: Painter, look: HeroLook, x: number, y: number, t: number, o: DrawOptions): void {
  const { color, facing, moving } = look;
  const c = o.cell;
  const fancy = o.quality > 0;
  const cx = x * c;
  const cy = y * c;
  const outline = darken(color, 0.4);
  const stride = moving ? Math.sin(t / 75) : 0;
  const bob = moving ? -Math.abs(stride) * c * 0.06 : Math.sin(t / 500 + x) * c * 0.012;

  if (fancy) p.oval(cx, cy + c * 0.44, c * 0.34, c * 0.1, { color: '#000000', alpha: 0.28 });

  p.save();
  p.translate(cx, cy + bob);
  const squash = moving ? 1 + 0.05 * stride : 1;
  // The character is designed around a 0.33-cell body; scale it up so it fills its cell.
  p.scale(PLAYER_SCALE / squash, PLAYER_SCALE * squash);

  // feet
  const foot = darken(color, 0.25);
  p.oval(-c * 0.13, c * 0.29 + stride * c * 0.03, c * 0.11, c * 0.075, foot);
  p.oval(c * 0.13, c * 0.29 - stride * c * 0.03, c * 0.11, c * 0.075, foot);

  // body
  const r = c * 0.33;
  p.circle(0, 0, r, fancy ? { linear: { x0: 0, y0: -r, x1: 0, y1: r, c0: lighten(color, 0.3), c1: color } } : color);
  p.strokeCircle(0, 0, r, c * 0.045, outline);
  if (fancy) p.oval(-c * 0.11, -c * 0.15, c * 0.12, c * 0.07, { color: '#ffffff', alpha: 0.3 });

  // face
  if (facing !== 'up') {
    const dx = facing === 'left' ? -1 : facing === 'right' ? 1 : 0;
    const eyes = dx === 0 ? [-0.11, 0.11] : [dx * 0.04, dx * 0.22];
    const blinking = (t + x * 700) % EYE_BLINK_EVERY < 140;
    for (const e of eyes) {
      if (blinking) {
        p.line((e - 0.06) * c, -c * 0.02, (e + 0.06) * c, -c * 0.02, c * 0.035, '#1b1b2f');
        continue;
      }
      p.oval(e * c, -c * 0.03, c * 0.085, c * 0.105, '#ffffff');
      p.circle(e * c + dx * c * 0.03, -c * 0.01, c * 0.045, '#1b1b2f');
    }
    if (fancy && dx === 0) {
      p.circle(-c * 0.21, c * 0.09, c * 0.045, { color: '#ff5d7a', alpha: 0.35 });
      p.circle(c * 0.21, c * 0.09, c * 0.045, { color: '#ff5d7a', alpha: 0.35 });
    }
    if (look.happy) {
      p.polygon([-0.1, 0.09, 0.1, 0.09, 0.07, 0.17, 0, 0.21, -0.07, 0.17].map((v, i) => (v + (i % 2 ? 0 : dx * 0.12)) * c), '#1b1b2f');
      p.oval(dx * c * 0.12, c * 0.18, c * 0.045, c * 0.022, '#ff6b81');
    } else {
      p.oval(dx * c * 0.12, c * 0.14, c * 0.06, c * 0.03, '#1b1b2f');
    }
  } else if (fancy) {
    p.oval(0, -c * 0.02, c * 0.16, c * 0.07, { color: '#ffffff', alpha: 0.15 });
  }
  if (look.hat > 0) {
    p.save();
    p.translate(0, -r + c * 0.03);
    drawHat(p, look.hat, c, t);
    p.restore();
  } else if (fancy) {
    // a stubby aerial, when there is no hat
    p.line(0, -r + c * 0.02, 0, -r - c * 0.05, c * 0.05, outline);
    p.circle(0, -r - c * 0.07, c * 0.06, lighten(color, 0.5));
  }
  p.restore();
}

function drawYouMarker(p: Painter, x: number, y: number, hat: number, t: number, c: number): void {
  const top = y - (hat > 0 ? 1.12 : 0.88) + Math.sin(t / 180) * 0.04;
  p.polygon([x - 0.15, top, x + 0.15, top, x, top + 0.22].map((v) => v * c), '#2b2350');
  p.polygon([x - 0.1, top + 0.03, x + 0.1, top + 0.03, x, top + 0.17].map((v) => v * c), '#ffffff');
}

function drawExit(p: Painter, exit: { x: number; y: number; open: boolean }, t: number, o: DrawOptions): void {
  const c = o.cell;
  p.save();
  p.translate((exit.x + 0.5) * c, (exit.y + 0.5) * c);
  p.circle(0, 0, c * 0.45, '#4d4670');
  p.circle(0, 0, c * 0.37, exit.open ? '#1e1b3a' : '#7d759c');
  if (exit.open) {
    for (let i = 0; i < 3; i++) {
      const k = (t / 1400 + i / 3) % 1; // rings falling into the hatch
      p.strokeCircle(0, 0, c * 0.36 * (1 - k), c * 0.05, '#7ef9d6', 0.25 + 0.75 * k);
    }
  } else {
    p.line(-c * 0.24, 0, c * 0.24, 0, c * 0.07, '#4d4670');
    p.line(0, -c * 0.24, 0, c * 0.24, c * 0.07, '#4d4670');
    p.circle(0, 0, c * 0.09, '#c9c3e6');
  }
  p.restore();
}

/** The chicks' nest: twigs around a soft middle, glowing once everyone is there. */
function drawNest(p: Painter, exit: { x: number; y: number; open: boolean }, t: number, o: DrawOptions): void {
  const c = o.cell;
  p.save();
  p.translate((exit.x + 0.5) * c, (exit.y + 0.5) * c);
  if (exit.open) p.circle(0, 0, c * (0.58 + 0.05 * Math.sin(t / 200)), { color: '#ffd23f', alpha: 0.55 });
  p.oval(0, c * 0.06, c * 0.46, c * 0.38, '#9a6233');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    p.line(Math.cos(a) * c * 0.3, c * 0.06 + Math.sin(a) * c * 0.24, Math.cos(a + 0.7) * c * 0.47, c * 0.06 + Math.sin(a + 0.7) * c * 0.38, c * 0.05, i % 2 ? '#c98a4b' : '#7d4c24');
  }
  p.oval(0, c * 0.06, c * 0.29, c * 0.22, '#f6dfae');
  p.restore();
}

function drawChick(p: Painter, chick: RenderChick, i: number, t: number, o: DrawOptions): void {
  const c = o.cell;
  p.save();
  p.translate(chick.x * c, chick.y * c);
  if (o.quality > 0) p.oval(0, c * 0.32, c * 0.2, c * 0.06, { color: '#000000', alpha: 0.25 });
  if (chick.inShell) {
    p.oval(0, c * 0.06, c * 0.22, c * 0.27, '#fff6e0');
    p.oval(-c * 0.07, -c * 0.04, c * 0.05, c * 0.08, '#ffffff');
    for (const [x, y] of [[0.08, 0.08], [-0.06, 0.18], [0.02, -0.1]]) p.circle(x * c, y * c, c * 0.03, '#e8c48a');
    p.restore();
    return;
  }
  const hop = Math.abs(Math.sin(t / (chick.following ? 110 : 260) + i * 1.3)) * c * (chick.following ? 0.09 : 0.05);
  p.line(-c * 0.06, c * 0.2, -c * 0.06, c * 0.31, c * 0.035, '#f08a24');
  p.line(c * 0.06, c * 0.2, c * 0.06, c * 0.31, c * 0.035, '#f08a24');
  p.translate(0, -hop);
  p.circle(0, c * 0.04, c * 0.21, '#ffe14d');
  p.strokeCircle(0, c * 0.04, c * 0.21, c * 0.035, '#c98f10');
  p.oval(-c * 0.15, c * 0.07, c * 0.06, c * 0.09, '#f7c325');
  p.oval(c * 0.15, c * 0.07, c * 0.06, c * 0.09, '#f7c325');
  p.line(0, -c * 0.17, c * 0.03, -c * 0.25, c * 0.035, '#f08a24');
  p.circle(-c * 0.07, 0, c * 0.03, '#2b2350');
  p.circle(c * 0.07, 0, c * 0.03, '#2b2350');
  p.polygon([-0.04, 0.05, 0.04, 0.05, 0, 0.12].map((v) => v * c), '#f08a24');
  p.restore();
}

const PLUM = '#7a4b8f';

/** Gümbür: a patched-up, snaggle-toothed giant with far too much rope on his head. Grumpy only because it burns. */
function drawBoss(p: Painter, b: RenderBoss, t: number, o: DrawOptions, asleep = false): void {
  const c = o.cell;
  const calm = b.mode === 'calm' || asleep;
  const ink = '#2b2350';
  const body = b.hurt && !calm ? '#a868c2' : calm ? '#8a62a0' : PLUM;
  if (b.landing) {
    // where he is about to come down
    const x = (b.landing.x + 0.5) * c;
    const y = (b.landing.y + 0.5) * c;
    p.rrect(x - c * 1.5, y - c * 1.5, c * 3, c * 3, c * 0.4, { color: '#ff3b5c', alpha: 0.28 + 0.12 * Math.sin(t / 90) });
    p.oval(x, y + c * 0.5, c * 1.1, c * 0.6, { color: '#000000', alpha: 0.35 });
  } else {
    p.oval(b.x * c, (b.y + 1.22) * c, c * 1.15, c * 0.28, { color: '#000000', alpha: 0.28 });
  }
  const breathe = b.mode === 'air' ? 1.04 : 1 + 0.025 * Math.sin(t / (calm ? 600 : 230));
  p.save();
  p.translate(b.x * c, (b.y - b.z) * c);
  p.scale(2 - breathe, breathe);

  // stubby boots
  for (const side of [-1, 1]) p.rrect(side * c * 0.55 - c * 0.3, c * 0.95, c * 0.6, c * 0.36, c * 0.16, '#4c3560');
  // body with a dent-proof belly band
  const r = c * 1.18;
  p.circle(0, 0, r, o.quality > 0 ? { linear: { x0: 0, y0: -r, x1: 0, y1: r, c0: lighten(body, 0.22), c1: darken(body, 0.18) } } : body);
  p.strokeCircle(0, 0, r, c * 0.09, ink);
  p.oval(-c * 0.5, -c * 0.62, c * 0.3, c * 0.17, { color: '#ffffff', alpha: 0.25 });
  // patch
  p.save();
  p.translate(c * 0.66, c * 0.5);
  p.rotate(18);
  p.rrect(-c * 0.22, -c * 0.19, c * 0.44, c * 0.38, c * 0.05, '#e8a457');
  for (const [x0, y0, x1, y1] of [[-0.27, -0.1, -0.16, -0.1], [-0.27, 0.08, -0.16, 0.08], [0.16, -0.1, 0.27, -0.1], [0.16, 0.08, 0.27, 0.08]]) p.line(x0 * c, y0 * c, x1 * c, y1 * c, c * 0.045, ink);
  p.restore();

  // face
  for (const side of [-1, 1]) {
    const ex = side * c * 0.4;
    if (calm) {
      p.line(ex - c * 0.17, -c * 0.12, ex, -c * 0.03, c * 0.075, ink);
      p.line(ex, -c * 0.03, ex + c * 0.17, -c * 0.12, c * 0.075, ink);
    } else if (b.hurt) {
      p.line(ex - side * c * 0.17, -c * 0.26, ex + side * c * 0.12, -c * 0.12, c * 0.085, ink);
      p.line(ex - side * c * 0.17, c * 0.02, ex + side * c * 0.12, -c * 0.12, c * 0.085, ink);
    } else {
      p.oval(ex, -c * 0.12, c * 0.21, c * 0.25, '#ffffff');
      p.circle(ex - side * c * 0.03, -c * 0.06, c * 0.1, ink);
      p.line(ex + side * c * 0.24, -c * 0.52, ex - side * c * 0.2, -c * 0.34, c * 0.13, ink); // worried brow
    }
    p.circle(side * c * 0.72, c * 0.2, c * 0.13, { color: '#ff7ba0', alpha: 0.5 });
  }
  if (calm) {
    p.polygon([-0.28, 0.3, 0.28, 0.3, 0.16, 0.5, 0, 0.56, -0.16, 0.5].map((v) => v * c), ink);
  } else {
    p.rrect(-c * 0.33, c * 0.34, c * 0.66, c * 0.24, c * 0.1, ink);
    p.rrect(-c * 0.2, c * 0.22, c * 0.17, c * 0.24, c * 0.04, '#ffffff'); // the tooth
  }

  // cork and rope: one knot per piece of fuse that is left
  p.rrect(-c * 0.3, -r - c * 0.16, c * 0.6, c * 0.32, c * 0.08, '#c98a4b');
  p.strokeRRect(-c * 0.3, -r - c * 0.16, c * 0.6, c * 0.32, c * 0.08, c * 0.06, ink);
  let [x, y] = [0, -r - c * 0.14];
  for (let i = 0; i < b.fuse; i++) {
    const a = -1.45 + 0.5 * i + 0.1 * Math.sin(t / 300 + i);
    const [nx, ny] = [x + Math.cos(a) * c * 0.27, y + Math.sin(a) * c * 0.27];
    p.line(x, y, nx, ny, c * 0.2, ink);
    p.line(x, y, nx, ny, c * 0.12, i % 2 ? '#e39a4f' : '#fff0cf');
    [x, y] = [nx, ny];
  }
  if (b.fuse > 0 && !asleep) {
    const k = 0.85 + 0.15 * Math.sin(t / 90);
    p.circle(x, y, c * 0.34 * k, { color: '#ff9f1a', alpha: 0.4 });
    p.circle(x, y, c * 0.2 * k, '#ff7a2f');
    p.circle(x, y, c * 0.11 * k, '#ffe066');
  } else if (b.fuse === 0) {
    for (let i = 0; i < 3; i++) {
      const k = (t / 1500 + i / 3) % 1;
      p.circle(x + Math.sin(k * 6) * c * 0.1, y - k * c * 0.8, c * (0.09 + 0.1 * k), { color: '#ffffff', alpha: 0.7 * (1 - k) });
    }
  }
  p.restore();
}

function drawDoomed(p: Painter, f: RenderFrame, o: DrawOptions): void {
  const c = o.cell;
  f.doomed.forEach(([x, y], i) => {
    const near = 1 - i / f.doomed.length;
    p.rrect(x * c + c * 0.06, y * c + c * 0.06, c * 0.88, c * 0.88, c * 0.14, {
      color: '#ff3b5c',
      alpha: near * (0.4 + 0.2 * Math.sin(f.timeMs / 60)),
    });
  });
}

function eye(p: Painter, x: number, y: number, r: number, look: number): void {
  p.circle(x, y, r, '#ffffff');
  p.circle(x + look * r * 0.35, y, r * 0.5, '#1b1b2f');
}

function drawEnemy(p: Painter, e: RenderEnemy, t: number, o: DrawOptions): void {
  const c = o.cell;
  const color = ENEMY_COLORS[e.kind];
  const dark = darken(color, 0.35);
  const look = e.facing === 'left' ? -1 : e.facing === 'right' ? 1 : 0;
  const phase = t / 130 + e.id * 2;
  p.save();
  p.translate(e.x * c, e.y * c);
  if (e.sleep > 0) p.scale(1.2 - e.sleep * 0.7, 1 - e.sleep * 0.7); // popping up
  if (o.quality > 0) p.oval(0, c * 0.4, c * 0.28, c * 0.08, { color: '#000000', alpha: 0.25 });

  if (e.kind === 'wander') {
    // Zıpır: a crate-like toy bouncing on a spring
    const hop = Math.abs(Math.sin(phase)) * c * 0.12;
    const top = c * 0.12 - hop;
    for (let i = 0; i < 3; i++) {
      const y = top + ((c * 0.38 - top) * (i + 0.5)) / 3;
      p.line(-c * 0.13, y + c * 0.02, c * 0.13, y - c * 0.02, c * 0.05, '#8d93a8');
    }
    p.rrect(-c * 0.3, top - c * 0.46, c * 0.6, c * 0.48, c * 0.13, color);
    p.strokeRRect(-c * 0.3, top - c * 0.46, c * 0.6, c * 0.48, c * 0.13, c * 0.045, dark);
    eye(p, -c * 0.12 + look * c * 0.05, top - c * 0.25, c * 0.085, look);
    eye(p, c * 0.12 + look * c * 0.05, top - c * 0.25, c * 0.085, look);
    p.line(-c * 0.09, top - c * 0.08, c * 0.09, top - c * 0.08, c * 0.04, dark);
  } else if (e.kind === 'hunter') {
    // Avcı: a tilting spinning top with one big eye
    p.rotate(Math.sin(phase) * 9);
    p.polygon([-0.36, -0.14, 0.36, -0.14, 0, 0.42].map((v) => v * c), color);
    p.polygon([-0.13, -0.14, 0.05, -0.14, 0, 0.42].map((v) => v * c), lighten(color, 0.25));
    p.rrect(-c * 0.4, -c * 0.27, c * 0.8, c * 0.17, c * 0.08, dark);
    p.circle(0, -c * 0.24, c * 0.2, color);
    p.strokeCircle(0, -c * 0.24, c * 0.2, c * 0.04, dark);
    eye(p, look * c * 0.04, -c * 0.24, c * 0.12, look);
  } else {
    // Sızıntı: a flat three-eyed amoeba whose lobes keep swelling, seeping through crates
    const body = { color, alpha: 0.9 };
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const swell = c * (0.13 + 0.035 * Math.sin(phase + i * 2.1));
      p.circle(Math.cos(a) * c * 0.29, c * 0.08 + Math.sin(a) * c * 0.21, swell, body);
    }
    p.oval(0, c * 0.08, c * 0.3, c * 0.22, color);
    p.circle(-c * 0.2, c * 0.17, c * 0.05, { color: dark, alpha: 0.5 });
    p.circle(c * 0.13, c * 0.21, c * 0.065, { color: dark, alpha: 0.5 });
    for (const [x, y] of [[-0.17, 0.04], [0, -0.04], [0.17, 0.04]]) eye(p, x * c + look * c * 0.04, y * c, c * 0.07, look);
  }
  p.restore();
}

function drawDynamic(p: Painter, f: RenderFrame, o: DrawOptions): void {
  const t = f.timeMs;
  if (f.exit) (f.goal === 'rescue' ? drawNest : drawExit)(p, f.exit, t, o);
  drawDoomed(p, f, o);
  for (const u of f.powerUps) drawPowerUp(p, u.x, u.y, u.kind, t, o);
  for (const b of f.bombs) if (b.z === 0) drawBomb(p, b, t, o);
  drawFlames(p, f, o);
  f.chicks.forEach((chick, i) => drawChick(p, chick, i, t, o));
  for (const e of f.enemies) drawEnemy(p, e, t, o);
  if (f.boss && f.boss.mode !== 'air') drawBoss(p, f.boss, t, o);
  const order = f.players.filter((pl) => pl.alive).sort((a, b) => a.y - b.y);
  for (const pl of order) {
    if (pl.shielded && Math.floor(t / 180) % 2 === 0) continue; // blink while nothing can hurt them
    const won = f.over && f.winner === pl.id;
    const look = { color: PLAYER_COLORS[pl.id % PLAYER_COLORS.length], hat: pl.hat, facing: won ? 'down' as const : pl.facing, moving: pl.moving, happy: won };
    drawHero(p, look, pl.x, pl.y, t, o);
    if (pl.id === f.you) drawYouMarker(p, pl.x, pl.y, pl.hat, t, o.cell);
  }
  if (f.boss?.mode === 'air') drawBoss(p, f.boss, t, o);
  for (const b of f.bombs) if (b.z > 0) drawBomb(p, b, t, o);
  drawDarkness(p, f, o.cell);
}

export const cartoonTheme: Theme = {
  id: 'cartoon',
  label: 'Çizgi Film',
  ui: {
    bg: '#ffc93c',
    bgDeep: '#f9b11f',
    text: '#2b2350',
    ink: '#2b2350',
    panel: '#ffffff',
    panelText: '#2b2350',
    muted: '#645a8c',
    primary: '#e5364b',
    primaryText: '#ffffff',
    secondary: '#5cc8f5',
    secondaryText: '#2b2350',
    star: '#ff9630', // must stand out on the yellow background
    heart: '#e5364b',
    play: '#6a5bb5',
    playText: '#ffffff',
  },
  playerColors: PLAYER_COLORS,
  particleShape: 'round',
  drawStatic,
  drawDynamic,
  drawHero,
  drawBoss,
  drawFoe: (p, kind, x, y, t, o) => drawEnemy(p, { id: 0, kind, x, y, facing: 'down', sleep: 0 }, t, o),
};
