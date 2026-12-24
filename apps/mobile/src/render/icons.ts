import type { Painter } from './painter';

export type IconName =
  | 'play' | 'robots' | 'friends' | 'gear' | 'hat' | 'home' | 'back' | 'again' | 'next' | 'star' | 'starEmpty'
  | 'heart' | 'lock' | 'pause' | 'dice' | 'share' | 'music' | 'sound' | 'buzz' | 'clock' | 'grownup' | 'key'
  | 'bomb' | 'range' | 'speed' | 'kick' | 'throw' | 'remote' | 'door' | 'plus' | 'chick' | 'moon' | 'shield' | 'fuse';

export function starPoints(cx: number, cy: number, r: number, inner = 0.52): number[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const k = i % 2 === 0 ? r : r * inner;
    return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
  }).flat();
}

/** Hand-drawn icons in an `s` x `s` box: `c` is the main colour, `d` the detail colour. */
export function drawIcon(p: Painter, name: IconName, s: number, c: string, d: string): void {
  const P = (...v: number[]) => v.map((n) => n * s);
  const line = (x0: number, y0: number, x1: number, y1: number, w = 0.12, col = c) => p.line(x0 * s, y0 * s, x1 * s, y1 * s, w * s, col);
  const dot = (x: number, y: number, r: number, col = c) => p.circle(x * s, y * s, r * s, col);
  const box = (x: number, y: number, w: number, h: number, r: number, col = c) => p.rrect(x * s, y * s, w * s, h * s, r * s, col);
  switch (name) {
    case 'play':
      p.polygon(P(0.28, 0.16, 0.86, 0.5, 0.28, 0.84), c);
      line(0.28, 0.17, 0.28, 0.83);
      line(0.28, 0.17, 0.85, 0.5);
      line(0.28, 0.83, 0.85, 0.5);
      break;
    case 'next':
      line(0.16, 0.5, 0.78, 0.5, 0.16);
      line(0.54, 0.24, 0.82, 0.5, 0.16);
      line(0.54, 0.76, 0.82, 0.5, 0.16);
      break;
    case 'back':
      line(0.22, 0.5, 0.84, 0.5, 0.16);
      line(0.46, 0.24, 0.18, 0.5, 0.16);
      line(0.46, 0.76, 0.18, 0.5, 0.16);
      break;
    case 'again':
      p.strokeCircle(s * 0.5, s * 0.52, s * 0.29, s * 0.13, c);
      p.polygon(P(0.5, 0.02, 0.82, 0.22, 0.52, 0.42), c);
      break;
    case 'pause':
      box(0.22, 0.18, 0.2, 0.64, 0.08);
      box(0.58, 0.18, 0.2, 0.64, 0.08);
      break;
    case 'robots':
      line(0.5, 0.08, 0.5, 0.24, 0.07);
      dot(0.5, 0.08, 0.07);
      box(0.14, 0.24, 0.72, 0.52, 0.13);
      dot(0.35, 0.46, 0.08, d);
      dot(0.65, 0.46, 0.08, d);
      line(0.38, 0.63, 0.62, 0.63, 0.06, d);
      box(0.24, 0.79, 0.18, 0.13, 0.05);
      box(0.58, 0.79, 0.18, 0.13, 0.05);
      break;
    case 'friends':
      dot(0.3, 0.42, 0.23);
      dot(0.7, 0.42, 0.23);
      dot(0.23, 0.4, 0.04, d);
      dot(0.36, 0.4, 0.04, d);
      dot(0.64, 0.4, 0.04, d);
      dot(0.77, 0.4, 0.04, d);
      line(0.24, 0.52, 0.36, 0.52, 0.04, d);
      line(0.64, 0.52, 0.76, 0.52, 0.04, d);
      line(0.3, 0.8, 0.7, 0.8, 0.13);
      line(0.3, 0.8, 0.18, 0.72, 0.1);
      line(0.7, 0.8, 0.82, 0.72, 0.1);
      break;
    case 'gear':
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * i) / 4;
        line(0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24, 0.5 + Math.cos(a) * 0.38, 0.5 + Math.sin(a) * 0.38, 0.15);
      }
      dot(0.5, 0.5, 0.3);
      dot(0.5, 0.5, 0.12, d);
      break;
    case 'hat':
      p.oval(s * 0.5, s * 0.58, s * 0.3, s * 0.32, c);
      p.oval(s * 0.5, s * 0.58, s * 0.1, s * 0.32, d);
      line(0.12, 0.8, 0.88, 0.8, 0.13);
      line(0.5, 0.26, 0.5, 0.14, 0.05);
      line(0.28, 0.13, 0.72, 0.13, 0.09);
      break;
    case 'home':
      p.polygon(P(0.5, 0.1, 0.92, 0.5, 0.08, 0.5), c);
      box(0.2, 0.44, 0.6, 0.44, 0.07);
      box(0.41, 0.6, 0.18, 0.28, 0.05, d);
      break;
    case 'star':
    case 'starEmpty':
      p.polygon(starPoints(s * 0.5, s * 0.54, s * 0.48), d);
      p.polygon(starPoints(s * 0.5, s * 0.54, s * 0.35), c);
      if (name === 'star') dot(0.41, 0.45, 0.05, '#ffffff');
      break;
    case 'heart':
      dot(0.33, 0.38, 0.22);
      dot(0.67, 0.38, 0.22);
      p.polygon(P(0.14, 0.48, 0.5, 0.56, 0.86, 0.48, 0.5, 0.9), c);
      p.rect(s * 0.33, s * 0.36, s * 0.34, s * 0.24, c);
      dot(0.3, 0.33, 0.06, '#ffffff');
      break;
    case 'lock':
      p.strokeCircle(s * 0.5, s * 0.36, s * 0.18, s * 0.1, c);
      box(0.2, 0.42, 0.6, 0.46, 0.1);
      dot(0.5, 0.62, 0.07, d);
      line(0.5, 0.62, 0.5, 0.74, 0.07, d);
      break;
    case 'dice':
      box(0.14, 0.14, 0.72, 0.72, 0.16);
      for (const [x, y] of [[0.33, 0.33], [0.67, 0.33], [0.5, 0.5], [0.33, 0.67], [0.67, 0.67]]) dot(x, y, 0.07, d);
      break;
    case 'share':
      line(0.28, 0.5, 0.72, 0.24, 0.08);
      line(0.28, 0.5, 0.72, 0.76, 0.08);
      dot(0.26, 0.5, 0.15);
      dot(0.74, 0.23, 0.15);
      dot(0.74, 0.77, 0.15);
      break;
    case 'music':
      line(0.36, 0.72, 0.36, 0.2, 0.08);
      line(0.78, 0.62, 0.78, 0.12, 0.08);
      line(0.36, 0.22, 0.78, 0.13, 0.13);
      p.oval(s * 0.26, s * 0.76, s * 0.14, s * 0.11, c);
      p.oval(s * 0.68, s * 0.66, s * 0.14, s * 0.11, c);
      break;
    case 'sound':
      p.polygon(P(0.1, 0.36, 0.28, 0.36, 0.52, 0.14, 0.52, 0.86, 0.28, 0.64, 0.1, 0.64), c);
      line(0.66, 0.38, 0.66, 0.62, 0.08);
      line(0.82, 0.26, 0.82, 0.74, 0.08);
      break;
    case 'buzz':
      box(0.32, 0.12, 0.36, 0.76, 0.08);
      box(0.38, 0.22, 0.24, 0.48, 0.03, d);
      line(0.18, 0.34, 0.18, 0.66, 0.07);
      line(0.82, 0.34, 0.82, 0.66, 0.07);
      break;
    case 'clock':
      dot(0.5, 0.52, 0.38);
      dot(0.5, 0.52, 0.28, d);
      line(0.5, 0.52, 0.5, 0.34, 0.07);
      line(0.5, 0.52, 0.64, 0.58, 0.07);
      break;
    case 'grownup':
      dot(0.36, 0.26, 0.16);
      box(0.18, 0.44, 0.36, 0.46, 0.14);
      dot(0.74, 0.5, 0.11);
      box(0.63, 0.63, 0.22, 0.27, 0.09);
      line(0.5, 0.62, 0.68, 0.72, 0.08);
      break;
    case 'key':
      p.strokeCircle(s * 0.3, s * 0.5, s * 0.16, s * 0.1, c);
      line(0.46, 0.5, 0.88, 0.5, 0.1);
      line(0.72, 0.5, 0.72, 0.66, 0.09);
      line(0.86, 0.5, 0.86, 0.64, 0.09);
      break;
    case 'bomb':
      dot(0.45, 0.6, 0.32);
      dot(0.34, 0.5, 0.07, d);
      line(0.63, 0.34, 0.74, 0.22, 0.08);
      p.polygon(starPoints(s * 0.8, s * 0.17, s * 0.15), '#ff9f1a');
      break;
    case 'range':
      p.polygon(P(0.52, 0.06, 0.82, 0.5, 0.76, 0.8, 0.5, 0.94, 0.24, 0.8, 0.18, 0.5, 0.36, 0.42), c);
      p.polygon(P(0.5, 0.5, 0.64, 0.7, 0.5, 0.87, 0.36, 0.7), d);
      break;
    case 'speed':
      p.polygon(P(0.6, 0.06, 0.2, 0.56, 0.46, 0.56, 0.38, 0.94, 0.8, 0.4, 0.54, 0.4), c);
      break;
    case 'kick':
      p.polygon(P(0.2, 0.14, 0.52, 0.14, 0.52, 0.5, 0.86, 0.62, 0.86, 0.82, 0.2, 0.82), c);
      line(0.22, 0.84, 0.84, 0.84, 0.08, d);
      break;
    case 'throw':
      line(0.14, 0.8, 0.28, 0.44, 0.1);
      line(0.28, 0.44, 0.62, 0.34, 0.1);
      p.polygon(P(0.56, 0.12, 0.92, 0.42, 0.52, 0.58), c);
      break;
    case 'remote':
      line(0.5, 0.3, 0.66, 0.06, 0.08);
      box(0.3, 0.3, 0.4, 0.62, 0.1);
      dot(0.5, 0.52, 0.11, d);
      break;
    case 'door':
      dot(0.5, 0.5, 0.42);
      dot(0.5, 0.5, 0.3, d);
      dot(0.5, 0.5, 0.18);
      break;
    case 'plus':
      line(0.5, 0.2, 0.5, 0.8, 0.18);
      line(0.2, 0.5, 0.8, 0.5, 0.18);
      break;
    case 'chick':
      dot(0.46, 0.56, 0.32, '#ffe14d');
      p.oval(s * 0.3, s * 0.6, s * 0.12, s * 0.16, '#f7c325');
      dot(0.56, 0.46, 0.055, c);
      p.polygon(P(0.74, 0.44, 0.96, 0.54, 0.74, 0.64), '#f08a24');
      line(0.38, 0.86, 0.38, 0.94, 0.06, '#f08a24');
      line(0.54, 0.86, 0.54, 0.94, 0.06, '#f08a24');
      break;
    case 'moon':
      dot(0.48, 0.5, 0.38);
      dot(0.64, 0.4, 0.31, d);
      break;
    case 'shield':
      p.polygon(P(0.5, 0.06, 0.88, 0.2, 0.82, 0.62, 0.5, 0.95, 0.18, 0.62, 0.12, 0.2), c);
      line(0.34, 0.48, 0.47, 0.62, 0.1, d);
      line(0.47, 0.62, 0.68, 0.34, 0.1, d);
      break;
    case 'fuse':
      line(0.16, 0.86, 0.34, 0.6, 0.16);
      line(0.34, 0.6, 0.58, 0.56, 0.16);
      line(0.58, 0.56, 0.7, 0.34, 0.16);
      p.polygon(starPoints(s * 0.76, s * 0.24, s * 0.22), '#ff9f1a');
      break;
  }
}
