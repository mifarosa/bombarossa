import {
  BOMB_TIMER,
  FLAME_TTL,
  Tile,
  type EnemyKind,
  type PowerUpKind,
  type RenderBomb,
  type RenderBoss,
  type RenderChick,
  type RenderEnemy,
  type RenderFrame,
} from '@bombarossa/game-core';
import { darken, lighten } from './color';
import { drawDarkness } from './dark';
import { PIXEL_HATS } from './hats';
import type { Painter } from './painter';
import { ENEMY_COLORS, POWERUP_COLORS, type DrawOptions, type HeroLook, type Theme } from './theme';

/** Retro look: every cell is a 12x12 grid of chunky pixels, flat colours, no smoothing tricks. */
const PLAYER_COLORS = ['#3ba7ff', '#ff4d6d', '#51d36b', '#ffd43b', '#b77cff', '#ff922b'];
const N = 12; // pixels per cell edge

const FLOOR_A = '#3b3560';
const FLOOR_B = '#37315a';
const FLOOR_SHADOW = '#272244';

/** Pixel-snapped rectangle in cell-local pixel units. */
function px(p: Painter, ox: number, oy: number, u: number, x: number, y: number, w: number, h: number, color: string): void {
  const x0 = Math.round(ox + x * u);
  const y0 = Math.round(oy + y * u);
  const x1 = Math.round(ox + (x + w) * u);
  const y1 = Math.round(oy + (y + h) * u);
  p.rect(x0, y0, x1 - x0, y1 - y0, color);
}

/** Draws an ASCII sprite; '.' is transparent and `pal` maps the other characters to colours. */
function sprite(
  p: Painter,
  ox: number,
  oy: number,
  u: number,
  rows: string[],
  pal: Record<string, string>,
  flipX = false,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = flipX ? [...rows[y]].reverse().join('') : rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      if (ch !== '.' && pal[ch]) px(p, ox, oy, u, x, y, run, 1, pal[ch]);
      x += run;
    }
  }
}

function drawStatic(p: Painter, f: RenderFrame, o: DrawOptions): void {
  const c = o.cell;
  const u = c / N;
  const { width: w, height: h, tiles } = f;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && tiles[y * w + x] !== Tile.Empty;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[y * w + x];
      const ox = x * c;
      const oy = y * c;
      if (t === Tile.Empty) {
        px(p, ox, oy, u, 0, 0, N, N, (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B);
        if (solid(x, y - 1)) px(p, ox, oy, u, 0, 0, N, 3, FLOOR_SHADOW);
        if (solid(x - 1, y)) px(p, ox, oy, u, 0, solid(x, y - 1) ? 3 : 0, 2, N, FLOOR_SHADOW);
      } else if (t === Tile.Wall) {
        px(p, ox, oy, u, 0, 0, N, N, '#2f8f9d');
        px(p, ox, oy, u, 0, 0, N, 1, '#7fdbda');
        px(p, ox, oy, u, 0, 0, 1, N, '#7fdbda');
        px(p, ox, oy, u, 0, N - 1, N, 1, '#17505c');
        px(p, ox, oy, u, N - 1, 0, 1, N, '#17505c');
        px(p, ox, oy, u, 1, 1, N - 2, 1, '#4fb3bf');
        for (const [rx, ry] of [[2, 2], [8, 2], [2, 8], [8, 8]]) px(p, ox, oy, u, rx, ry, 2, 2, '#1f6b78');
      } else {
        // brick block
        px(p, ox, oy, u, 0, 0, N, N, '#5c3b1e'); // mortar
        const bands: Array<[number, number[]]> = [
          [0, [0, 6]],
          [4, [3, 9]],
          [8, [0, 6]],
        ];
        for (const [by, starts] of bands) {
          for (const sx of starts) {
            const bx = sx % N;
            const bw = 5;
            const width = Math.min(bw, N - bx);
            px(p, ox, oy, u, bx, by, width, 3, '#c98a4b');
            px(p, ox, oy, u, bx, by, width, 1, '#e8b877');
          }
        }
        // wrap the offset row so brick edges meet the cell edge
        px(p, ox, oy, u, 0, 4, 2, 3, '#c98a4b');
        px(p, ox, oy, u, 0, 4, 2, 1, '#e8b877');
      }
    }
  }
}

const BOMB_PAL = { k: '#15161c', g: '#6b7080', w: '#ffffff', c: '#4b4f5c' };
const BOMB_ROWS = [
  '............',
  '.....cc.....',
  '.....cc.....',
  '....kkkk....',
  '...kkkkkk...',
  '..kwwkkkkk..',
  '..kwgkkkkk..',
  '..kkkkkkkk..',
  '..kkkkkkkk..',
  '...kkkkkk...',
  '....kkkk....',
  '............',
];
const BOMB_ROWS_BIG = [
  '.....cc.....',
  '....kkkk....',
  '...kkkkkk...',
  '..kwwkkkkk..',
  '.kkwgkkkkkk.',
  '.kkkkkkkkkk.',
  '.kkkkkkkkkk.',
  '.kkkkkkkkkk.',
  '.kkkkkkkkkk.',
  '..kkkkkkkk..',
  '...kkkkkk...',
  '....kkkk....',
];

function drawBomb(p: Painter, b: RenderBomb, t: number, o: DrawOptions): void {
  const c = o.cell;
  const u = c / N;
  const ox = b.x * c;
  const ground = b.y * c;
  const oy = ground - b.z * c;
  const elapsed = b.remote ? 0 : 1 - Math.max(0, Math.min(1, b.timer / BOMB_TIMER));
  const period = 520 - 380 * elapsed * elapsed;
  const big = Math.floor(t / period) % 2 === 0;
  const hot = b.timer < 24 && Math.floor(t / 180) % 2 === 0;
  const pal = hot ? { ...BOMB_PAL, k: '#7a1e1e' } : BOMB_PAL;
  px(p, ox, ground, u, 2, 10, 8, 2, FLOOR_SHADOW);
  sprite(p, ox, oy, u, big ? BOMB_ROWS_BIG : BOMB_ROWS, pal);
  // spark
  const lamp = Math.floor(t / 260) % 2 === 0 ? POWERUP_COLORS.remote : '#2b5561';
  const spark = b.remote ? lamp : Math.floor(t / 90) % 2 === 0 ? '#ffe066' : '#ff922b';
  px(p, ox, oy, u, 7, 0, 2, 2, spark);
}

// 8x8 icons, f = foreground, k = dark, r = background colour showing through
const ICONS: Record<PowerUpKind, string[]> = {
  bomb: ['.....f..', '....f...', '..kkkk..', '.kfkkkk.', '.kkkkkk.', '.kkkkkk.', '..kkkk..', '........'],
  range: ['...f....', '..ff....', '.fff..f.', '.ffff.ff', '.ffffff.', '.ffrrff.', '..frrf..', '...ff...'],
  speed: ['....ff..', '...ff...', '..ff....', '.ffffff.', '....ff..', '...ff...', '..ff....', '.f......'],
  kick: ['.fff....', '.fff....', '.fff....', '.ffff...', '.ffffff.', '.fffffff', '.k.k.k.k', '........'],
  throw: ['..fff...', '.f...f..', 'f.....f.', 'f...ffff', '.....fff', '......f.', 'kk......', 'kk......'],
  remote: ['.....f..', '....f...', '..ffff..', '..fkkf..', '..ffff..', '..frrf..', '..ffff..', '........'],
};

function drawPowerUp(p: Painter, x: number, y: number, kind: PowerUpKind, t: number, o: DrawOptions): void {
  const c = o.cell;
  const u = c / N;
  const ox = x * c;
  const oy = y * c + (Math.floor(t / 300) % 2 === 0 ? 0 : -Math.round(u));
  const bg = POWERUP_COLORS[kind];
  px(p, ox, oy, u, 1, 1, N - 2, N - 2, '#ffffff');
  px(p, ox, oy, u, 2, 2, N - 4, N - 4, bg);
  sprite(p, ox + 2 * u, oy + 2 * u, u, ICONS[kind], { f: '#ffffff', k: '#10131a', r: bg });
}

function drawFlame(p: Painter, x: number, y: number, ttl: number, t: number, o: DrawOptions): void {
  const c = o.cell;
  const u = c / N;
  const ox = x * c;
  const oy = y * c;
  const prog = 1 - ttl / FLAME_TTL;
  const inset = prog < 0.2 ? 2 : prog > 0.75 ? 2 : 0;
  const alt = Math.floor(t / 180) % 2 === 0;
  px(p, ox, oy, u, inset, inset, N - inset * 2, N - inset * 2, '#e8590c');
  px(p, ox, oy, u, inset + 1, inset + 1, N - inset * 2 - 2, N - inset * 2 - 2, '#ff922b');
  px(p, ox, oy, u, 3, 3, 6, 6, '#ffd43b');
  px(p, ox, oy, u, 4, 4, 4, 4, '#fff3bf');
  if (alt) {
    px(p, ox, oy, u, 1, 1, 2, 2, '#ffd43b');
    px(p, ox, oy, u, 9, 9, 2, 2, '#ffd43b');
  } else {
    px(p, ox, oy, u, 9, 1, 2, 2, '#ffd43b');
    px(p, ox, oy, u, 1, 9, 2, 2, '#ffd43b');
  }
}

// The players are little box robots, 12x12: h/H/d = casing (player colour, light, dark), g = screen,
// e = eyes on the screen, a = aerial, b = wheels.
const BOT_DOWN = [
  '.....aa.....',
  '.....kk.....',
  '.kkkkkkkkkk.',
  '.kHHhhhhhhk.',
  '.khggggggdk.',
  '.khgeggegdk.',
  '.khgeggegdk.',
  '.khggggggdk.',
  '.khhhhhhddk.',
  '.kkkkkkkkkk.',
  '..bbb..bbb..',
  '..bkb..bkb..',
];
const BOT_SIDE = [
  '.......aa...',
  '.......kk...',
  '.kkkkkkkkkk.',
  '.kHHhhhhhhk.',
  '.kgggggghdk.',
  '.kegegggdhk.',
  '.kegegggdhk.',
  '.kgggggghdk.',
  '.khhhhhhddk.',
  '.kkkkkkkkkk.',
  '..bbb..bbb..',
  '..bkb..bkb..',
];
const BOT_UP = [
  '.....aa.....',
  '.....kk.....',
  '.kkkkkkkkkk.',
  '.kHHhhhhhhk.',
  '.khhhhhhhdk.',
  '.khkkkkkhdk.',
  '.khhhhhhhdk.',
  '.khkkkkkhdk.',
  '.khhhhhhddk.',
  '.kkkkkkkkkk.',
  '..bbb..bbb..',
  '..bkb..bkb..',
];
const WHEELS_B = '..kbk..kbk..';

function drawHero(p: Painter, look: HeroLook, x: number, y: number, t: number, o: DrawOptions): void {
  const { color, facing, moving } = look;
  const c = o.cell;
  const u = c / N;
  const ox = Math.round(x * c - c / 2);
  const oy = Math.round(y * c - c / 2);
  const step = moving && Math.floor(t / 110) % 2 === 1;
  const base = facing === 'up' ? BOT_UP : facing === 'down' ? BOT_DOWN : BOT_SIDE;
  const rows = base.slice();
  if (step) rows[11] = WHEELS_B;
  const pal = {
    k: '#14121f',
    h: color,
    H: lighten(color, 0.45),
    d: darken(color, 0.3),
    g: '#10263a',
    e: '#8dfcff',
    a: Math.floor(t / 400) % 2 === 0 ? '#ffffff' : lighten(color, 0.3),
    b: '#6b7088',
  };
  px(p, ox, oy, u, 2, 11, 8, 1, '#00000040');
  sprite(p, ox, oy - (moving && step ? Math.round(u) : 0), u, rows, pal, facing === 'right');
  const hat = PIXEL_HATS[look.hat];
  if (hat) sprite(p, ox, oy + (3 - hat.rows.length - (moving && step ? 1 : 0)) * u, u, hat.rows, hat.pal, facing === 'left');
}

function drawYouMarker(p: Painter, x: number, y: number, hat: number, t: number, o: DrawOptions): void {
  const u = o.cell / N;
  const ox = Math.round(x * o.cell - o.cell / 2);
  const oy = Math.round(y * o.cell - o.cell / 2) - (hat > 0 ? 4 : 0) * u + (Math.floor(t / 250) % 2) * u;
  px(p, ox, oy, u, 4, -3, 4, 1, '#ffffff');
  px(p, ox, oy, u, 5, -2, 2, 1, '#ffffff');
}

const ENEMY_ROWS: Record<EnemyKind, [string[], string[]]> = {
  // Zıpır, on a spring: stretched and squashed
  wander: [
    ['.kkkkkkkkkk.', '.kcccccccck.', '.kcwwccwwck.', '.kcwkccwkck.', '.kcccccccck.', '.kcckkkkcck.', '.kkkkkkkkkk.', '...ssssss...', '....ssss....', '...ssssss...', '....ssss....', '...ssssss...'],
    ['............', '............', '.kkkkkkkkkk.', '.kcccccccck.', '.kcwwccwwck.', '.kcwkccwkck.', '.kcccccccck.', '.kcckkkkcck.', '.kkkkkkkkkk.', '...ssssss...', '....ssss....', '...ssssss...'],
  ],
  // Avcı, a one-eyed spinning top
  hunter: [
    ['............', '....kkkk....', '...kcccck...', '..kcwwwwck..', '..kcwkkwck..', 'kkkkkkkkkkkk', 'kclcccclccck', '.kclccclcck.', '..kclcclck..', '...kclcck...', '....kcck....', '.....kk.....'],
    ['............', '....kkkk....', '...kcccck...', '..kcwwwwck..', '..kcwkkwck..', 'kkkkkkkkkkkk', 'kcccclcccclk', '.kcccclcclk.', '..kccclclk..', '...kcclck...', '....kcck....', '.....kk.....'],
  ],
  // Sızıntı, a flat three-eyed amoeba
  seeper: [
    ['............', '............', '..cc...cc...', '.cccc.cccc..', '.ccccccccccc', 'ccwkcwkcwkcc', 'ccwwcwwcwwc.', '.cccccccccc.', '.clcccccccc.', 'cccccclccccc', '.cc.cccc.cc.', '.....cc.....'],
    ['............', '............', '...cc...cc..', '..cccc.cccc.', 'ccccccccccc.', 'ccwkcwkcwkcc', '.cwwcwwcwwcc', '.cccccccccc.', '.cccccclccc.', 'ccclcccccccc', 'cc.ccc.cccc.', '....c...cc..'],
  ],
};

function drawEnemy(p: Painter, e: RenderEnemy, t: number, o: DrawOptions): void {
  const c = o.cell;
  const u = c / N;
  const ox = Math.round(e.x * c - c / 2);
  const oy = Math.round(e.y * c - c / 2);
  const color = ENEMY_COLORS[e.kind];
  const pal = { c: color, l: lighten(color, 0.4), k: darken(color, 0.65), w: '#ffffff', s: '#9aa1b5' };
  const frame = Math.floor(t / 170 + e.id) % 2;
  // newcomers rise out of the floor
  const shown = ENEMY_ROWS[e.kind][frame].slice(0, Math.ceil(N * (1 - e.sleep)));
  sprite(p, ox, oy + (N - shown.length) * u, u, shown, pal, e.facing === 'left');
}

function drawExit(p: Painter, exit: { x: number; y: number; open: boolean }, t: number, o: DrawOptions): void {
  const u = o.cell / N;
  const ox = exit.x * o.cell;
  const oy = exit.y * o.cell;
  px(p, ox, oy, u, 1, 1, 10, 10, '#c3cae0');
  px(p, ox, oy, u, 2, 2, 8, 8, exit.open ? '#0b1026' : '#5f6890');
  if (exit.open) {
    const k = Math.floor(t / 160) % 4; // square rings falling into the hatch
    px(p, ox, oy, u, 2 + k, 2 + k, 8 - k * 2, 8 - k * 2, '#7ef9d6');
    if (k < 3) px(p, ox, oy, u, 3 + k, 3 + k, 6 - k * 2, 6 - k * 2, '#0b1026');
  } else {
    px(p, ox, oy, u, 2, 5, 8, 2, '#3a4060');
    px(p, ox, oy, u, 5, 2, 2, 8, '#3a4060');
  }
}

const CHICK_ROWS = ['............', '............', '............', '............', '.....oo.....', '....yyyy....', '...yyyyyy...', '...ykyyky...', '..dyyooyyd..', '...yyyyyy...', '....yyyy....', '....o..o....'];
const EGG_ROWS = ['............', '............', '............', '.....ww.....', '....wwww....', '...wwwwww...', '...wwtwww...', '..wwwwwwww..', '..wtwwwtww..', '..wwwwwwww..', '...wwwwww...', '............'];
const CHICK_PAL = { y: '#ffe14d', d: '#f7c325', o: '#f08a24', k: '#14121f', w: '#fff6e0', t: '#e8c48a' };

function drawChick(p: Painter, chick: RenderChick, i: number, t: number, o: DrawOptions): void {
  const u = o.cell / N;
  const hop = !chick.inShell && Math.floor(t / (chick.following ? 130 : 300) + i) % 2 === 0 ? 1 : 0;
  sprite(p, Math.round((chick.x - 0.5) * o.cell), Math.round((chick.y - 0.5) * o.cell - hop * u), u, chick.inShell ? EGG_ROWS : CHICK_ROWS, CHICK_PAL);
}

function drawNest(p: Painter, exit: { x: number; y: number; open: boolean }, t: number, o: DrawOptions): void {
  const u = o.cell / N;
  const ox = exit.x * o.cell;
  const oy = exit.y * o.cell;
  if (exit.open && Math.floor(t / 300) % 2 === 0) px(p, ox, oy, u, -1, 0, 14, 12, '#ffd23f');
  px(p, ox, oy, u, 1, 3, 10, 8, '#7d4c24');
  px(p, ox, oy, u, 0, 5, 12, 4, '#9a6233');
  px(p, ox, oy, u, 3, 4, 6, 5, '#f6dfae');
  for (const [x, y] of [[1, 4], [9, 4], [0, 7], [10, 7], [4, 10], [7, 2]]) px(p, ox, oy, u, x, y, 2, 1, '#c98a4b');
}

/** Half widths of Gümbür's hull, top to bottom. */
const HULL = [6, 9, 11, 13, 14, 15, 15, 15, 15, 14, 13, 11, 9, 6];

/** Gümbür as a 36-pixel robot-age monument: riveted plum hull, one tooth, a rope of fuse blocks. */
function drawBoss(p: Painter, b: RenderBoss, t: number, o: DrawOptions, asleep = false): void {
  const c = o.cell;
  const u = c / N;
  const calm = b.mode === 'calm' || asleep;
  if (b.landing && (Math.floor(t / 180) % 2 === 0 || b.z < 0.8)) px(p, (b.landing.x - 1) * c, (b.landing.y - 1) * c, u, 1, 1, 34, 34, '#a32a4a');
  const ox = Math.round((b.x - 1.5) * c);
  const oy = Math.round((b.y - 1.5 - b.z) * c);
  const rect = (x: number, y: number, w: number, h: number, color: string) => px(p, ox, oy, u, x, y, w, h, color);
  const hull = b.hurt && !calm ? '#a868c2' : '#7a4b8f';
  const ink = '#14121f';
  rect(6, 31, 9, 5, '#4c3560');
  rect(21, 31, 9, 5, '#4c3560');
  // the hull, one row at a time
  for (let y = 0; y < 28; y += 2) {
    const half = HULL[y / 2];
    rect(18 - half - 1, 5 + y, half * 2 + 2, 2, ink);
    rect(18 - half + 1, 5 + y, half * 2 - 2, 2, y < 5 ? lighten(hull, 0.25) : y > 21 ? darken(hull, 0.25) : hull);
  }
  rect(24, 22, 6, 5, '#e8a457');
  for (const [x, y] of [[23, 23], [30, 23], [23, 25], [30, 25]]) rect(x, y, 1, 1, ink);
  for (const x of [10, 21]) {
    if (calm) {
      rect(x, 17, 5, 1, ink);
      rect(x + 1, 18, 3, 1, ink);
    } else if (b.hurt) {
      rect(x, 15, 2, 2, ink);
      rect(x + 3, 15, 2, 2, ink);
      rect(x + 1, 17, 3, 1, ink);
      rect(x, 18, 2, 2, ink);
      rect(x + 3, 18, 2, 2, ink);
    } else {
      rect(x, 14, 5, 6, '#8dfcff');
      rect(x + (x === 10 ? 2 : 1), 16, 2, 3, ink);
      rect(x, 13, 5, 1, ink);
    }
  }
  rect(12, 24, 11, calm ? 2 : 3, ink);
  if (!calm) rect(14, 22, 3, 3, '#ffffff');
  // cork, then a block of rope per piece of fuse
  rect(14, 2, 8, 4, '#c98a4b');
  const rope: Array<[number, number]> = [[16, -1], [16, -4], [18, -7], [21, -8], [24, -7], [26, -4]];
  rope.slice(0, b.fuse).forEach(([x, y], i) => rect(x, y, 4, 3, i % 2 ? '#e39a4f' : '#fff0cf'));
  if (b.fuse > 0 && !asleep) {
    const [x, y] = rope[Math.min(b.fuse, rope.length) - 1];
    rect(x, y - 3, 4, 4, '#ff7a2f');
    rect(x + 1, y - 2, 2, 2, Math.floor(t / 180) % 2 ? '#ffe066' : '#ffffff');
  }
}

function drawDynamic(p: Painter, f: RenderFrame, o: DrawOptions): void {
  const t = f.timeMs;
  const u = o.cell / N;
  if (f.exit) (f.goal === 'rescue' ? drawNest : drawExit)(p, f.exit, t, o);
  f.doomed.forEach(([x, y], i) => {
    if (i > 0 && Math.floor(t / 180) % 2 === 0) return; // the next one stays lit, the rest blink
    px(p, x * o.cell, y * o.cell, u, 1, 1, N - 2, N - 2, i === 0 ? '#ff3b5c' : '#a32a4a');
  });
  for (const up of f.powerUps) drawPowerUp(p, up.x, up.y, up.kind, t, o);
  for (const b of f.bombs) if (b.z === 0) drawBomb(p, b, t, o);
  for (const fl of f.flames) drawFlame(p, fl.x, fl.y, fl.ttl, t, o);
  f.chicks.forEach((chick, i) => drawChick(p, chick, i, t, o));
  for (const e of f.enemies) drawEnemy(p, e, t, o);
  if (f.boss && f.boss.mode !== 'air') drawBoss(p, f.boss, t, o);
  const order = f.players.filter((pl) => pl.alive).sort((a, b) => a.y - b.y);
  for (const pl of order) {
    if (pl.shielded && Math.floor(t / 180) % 2 === 0) continue; // blink while nothing can hurt them
    drawHero(p, { color: PLAYER_COLORS[pl.id % PLAYER_COLORS.length], hat: pl.hat, facing: pl.facing, moving: pl.moving }, pl.x, pl.y, t, o);
    if (pl.id === f.you) drawYouMarker(p, pl.x, pl.y, pl.hat, t, o);
  }
  if (f.boss?.mode === 'air') drawBoss(p, f.boss, t, o);
  for (const b of f.bombs) if (b.z > 0) drawBomb(p, b, t, o);
  drawDarkness(p, f, o.cell);
}

export const classicTheme: Theme = {
  id: 'classic',
  label: 'Piksel',
  ui: {
    bg: '#3f3870',
    bgDeep: '#332d5e',
    text: '#ffffff',
    ink: '#14112b',
    panel: '#262147',
    panelText: '#ffffff',
    muted: '#b9b1e6',
    primary: '#3fd6c6',
    primaryText: '#14112b',
    secondary: '#ffb347',
    secondaryText: '#14112b',
    star: '#ffd23f',
    heart: '#ff5d7a',
    play: '#1d1938',
    playText: '#ffffff',
  },
  playerColors: PLAYER_COLORS,
  particleShape: 'square',
  drawStatic,
  drawDynamic,
  drawHero,
  drawBoss,
  drawFoe: (p, kind, x, y, t, o) => drawEnemy(p, { id: 0, kind, x, y, facing: 'down', sleep: 0 }, t, o),
};
