import type { Painter } from './painter';

const scaled = (points: number[], k: number) => points.map((v) => v * k);

/**
 * Cartoon hats. The origin is the top of the head and `c` is one cell; a hat is
 * about half a cell wide. Order matches HATS in game-core.
 */
export function drawHat(p: Painter, hat: number, c: number, t: number): void {
  const ink = '#2b2350';
  switch (hat) {
    case 1: {
      // Pervane: striped cap with a spinning propeller
      p.oval(0, c * 0.03, c * 0.22, c * 0.13, '#ffd23f');
      p.oval(0, c * 0.03, c * 0.08, c * 0.13, '#e5364b');
      p.line(0, -c * 0.1, 0, -c * 0.19, c * 0.035, ink);
      const w = Math.abs(Math.cos(t / 90)) * 0.17 + 0.05;
      p.oval(-c * w * 0.6, -c * 0.2, c * w * 0.6, c * 0.035, '#3fb8f0');
      p.oval(c * w * 0.6, -c * 0.2, c * w * 0.6, c * 0.035, '#43c59e');
      break;
    }
    case 2: // Tencere: an upturned cooking pot
      p.rrect(-c * 0.21, -c * 0.17, c * 0.42, c * 0.24, c * 0.05, '#9fb0c9');
      p.rrect(-c * 0.17, -c * 0.14, c * 0.09, c * 0.17, c * 0.03, { color: '#ffffff', alpha: 0.5 });
      p.line(-c * 0.25, c * 0.06, c * 0.25, c * 0.06, c * 0.05, '#7385a6');
      p.line(c * 0.21, -c * 0.06, c * 0.4, -c * 0.1, c * 0.055, ink);
      break;
    case 3: {
      // Civciv: a chick that bobs along
      const y = -c * 0.12 + Math.sin(t / 220) * c * 0.015;
      p.line(-c * 0.05, c * 0.02, -c * 0.05, y, c * 0.025, '#f08a24');
      p.line(c * 0.05, c * 0.02, c * 0.05, y, c * 0.025, '#f08a24');
      p.circle(0, y - c * 0.05, c * 0.14, '#ffe14d');
      p.oval(-c * 0.11, y - c * 0.03, c * 0.05, c * 0.07, '#f7c325');
      p.circle(c * 0.05, y - c * 0.09, c * 0.022, ink);
      p.polygon(scaled([0.11, -0.09, 0.21, -0.055, 0.11, -0.02], c).map((v, i) => (i % 2 ? v + y : v)), '#f08a24');
      break;
    }
    case 4: // Dondurma: a cone that landed upside down
      p.polygon(scaled([-0.14, -0.06, 0.14, -0.06, 0.02, -0.42], c), '#e8a457');
      p.line(-c * 0.08, -c * 0.12, c * 0.05, -c * 0.27, c * 0.02, '#b9742c');
      p.line(c * 0.09, -c * 0.12, -c * 0.02, -c * 0.27, c * 0.02, '#b9742c');
      p.oval(0, -c * 0.02, c * 0.2, c * 0.09, '#ff9ec4');
      p.circle(-c * 0.15, c * 0.05, c * 0.05, '#ff9ec4');
      p.circle(c * 0.1, c * 0.07, c * 0.04, '#ff9ec4');
      break;
    case 5: // Kaktüs in its pot
      p.line(0, -c * 0.06, 0, -c * 0.3, c * 0.15, '#43a35f');
      p.line(-c * 0.16, -c * 0.17, -c * 0.16, -c * 0.23, c * 0.08, '#43a35f');
      p.line(-c * 0.16, -c * 0.16, -c * 0.04, -c * 0.16, c * 0.07, '#43a35f');
      p.circle(c * 0.02, -c * 0.38, c * 0.05, '#ff7bac');
      for (const [x, y] of [[-0.03, -0.27], [0.03, -0.2], [-0.02, -0.13]]) p.circle(x * c, y * c, c * 0.013, '#d8f5c8');
      p.polygon(scaled([-0.17, -0.08, 0.17, -0.08, 0.12, 0.08, -0.12, 0.08], c), '#d9693a');
      break;
    case 6: // Yanardağ with a puff of smoke
      p.circle(c * 0.02, -c * (0.36 + 0.03 * Math.sin(t / 300)), c * 0.07, { color: '#ffffff', alpha: 0.7 });
      p.circle(-c * 0.05, -c * (0.3 + 0.02 * Math.sin(t / 260)), c * 0.05, { color: '#ffffff', alpha: 0.7 });
      p.polygon(scaled([-0.26, 0.07, -0.08, -0.24, 0.08, -0.24, 0.26, 0.07], c), '#8a5a4a');
      p.polygon(scaled([-0.08, -0.24, 0.08, -0.24, 0.12, -0.12, 0.05, -0.16, 0.01, -0.04, -0.05, -0.15, -0.12, -0.13], c), '#ff6a3d');
      break;
    case 7: // Taç
      p.polygon(scaled([-0.21, 0.05, -0.24, -0.2, -0.1, -0.08, 0, -0.27, 0.1, -0.08, 0.24, -0.2, 0.21, 0.05], c), '#ffd23f');
      p.line(-c * 0.19, c * 0.03, c * 0.19, c * 0.03, c * 0.05, '#f0a51e');
      p.circle(0, -c * 0.06, c * 0.04, '#e5364b');
      p.circle(-c * 0.12, -c * 0.03, c * 0.025, '#3fb8f0');
      p.circle(c * 0.12, -c * 0.03, c * 0.025, '#3fb8f0');
      break;
    case 8: // Minik Gümbür, dozing
      p.circle(0, -c * 0.13, c * 0.17, '#7a4b8f');
      p.oval(-c * 0.06, -c * 0.21, c * 0.045, c * 0.03, { color: '#ffffff', alpha: 0.4 });
      p.line(-c * 0.09, -c * 0.12, -c * 0.03, -c * 0.11, c * 0.02, ink);
      p.line(c * 0.09, -c * 0.12, c * 0.03, -c * 0.11, c * 0.02, ink);
      p.oval(0, -c * 0.05, c * 0.03, c * 0.018, ink);
      p.rrect(-c * 0.05, -c * 0.34, c * 0.1, c * 0.07, c * 0.02, '#c98a4b');
      p.line(0, -c * 0.34, c * 0.08, -c * 0.41, c * 0.035, '#fff0cf');
      break;
  }
}

/** The same hats as 12-pixel-wide sprites; the last row sits on the casing. */
export const PIXEL_HATS: Array<{ rows: string[]; pal: Record<string, string> } | null> = [
  null,
  { rows: ['.bbbb.gggg..', '.....k......', '...yyryyy...', '..yyyrryyy..'], pal: { b: '#3fb8f0', g: '#43c59e', k: '#e7e3f7', y: '#ffd23f', r: '#e5364b' } },
  { rows: ['..ssssssss..', '..swssssss..', '..swsssssskk', '.dddddddddd.'], pal: { s: '#9fb0c9', w: '#ffffff', d: '#7385a6', k: '#14121f' } },
  { rows: ['....yyyy....', '....yyky....', '....yyyyoo..', '...yyyyy....', '....o.o.....'], pal: { y: '#ffe14d', k: '#14121f', o: '#f08a24' } },
  { rows: ['.....cc.....', '.....cd.....', '....cdcc....', '....ccdc....', '...pppppp...', '..pppppppp..'], pal: { c: '#e8a457', d: '#b9742c', p: '#ff9ec4' } },
  { rows: ['.....p......', '..g..gg.....', '..gg.gg.....', '...ggggg....', '...tttttt...', '....tttt....'], pal: { g: '#43a35f', p: '#ff7bac', t: '#d9693a' } },
  { rows: ['....ww......', '.....www....', '....rrrr....', '...brrrbb...', '..bbbrbbbb..', '.bbbbbbbbbb.'], pal: { w: '#e7e3f7', r: '#ff6a3d', b: '#8a5a4a' } },
  { rows: ['..y..y..y...', '..yy.yy.yy..', '..yyyyyyyy..', '..ybyrryby..'], pal: { y: '#ffd23f', r: '#e5364b', b: '#3fb8f0' } },
  { rows: ['......ww....', '.....oo.....', '....pppp....', '...pppppp...', '...kkppkk...', '....pppp....'], pal: { w: '#fff0cf', o: '#c98a4b', p: '#9a63b3', k: '#14121f' } },
];
