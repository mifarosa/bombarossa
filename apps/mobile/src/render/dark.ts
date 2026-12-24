import type { RenderFrame } from '@bombarossa/game-core';
import type { Painter } from './painter';

/** Quarter-cell steps are smooth enough and stay cheap. */
const STEP = 0.5;
const SHADES = 12;
const MAX_DARK = 0.93;

/**
 * Lights out. Every light (player, bombs, fire, power-ups, the open exit) clears
 * a soft circle; enemies in the dark are only a pair of glowing eyes.
 */
export function drawDarkness(p: Painter, f: RenderFrame, cell: number): void {
  if (!f.dark || f.over) return;
  const lights: Array<[number, number, number]> = [];
  const me = f.players[f.you];
  lights.push([me.x, me.y, me.alive ? 3.1 : 1.6]);
  for (const b of f.bombs) lights.push([b.x + 0.5, b.y + 0.5, 1.5 + 0.15 * Math.sin(f.timeMs / 200)]);
  for (const fl of f.flames) lights.push([fl.x + 0.5, fl.y + 0.5, 2.4]);
  for (const u of f.powerUps) lights.push([u.x + 0.5, u.y + 0.5, 1]);
  if (f.exit) lights.push([f.exit.x + 0.5, f.exit.y + 0.5, f.exit.open ? 2.2 : 1]);

  /** 0 = fully lit, 1 = black. */
  const darkness = (x: number, y: number) => {
    let best = 1;
    for (const [lx, ly, r] of lights) {
      const d = Math.hypot(x - lx, y - ly) / r;
      best = Math.min(best, d <= 0.55 ? 0 : (d - 0.55) / 0.45);
    }
    return best;
  };

  const shade = (k: number) => Math.round(k * SHADES) / SHADES;
  for (let y = 0; y < f.height; y += STEP) {
    // merge equal neighbours into one rectangle per run
    let from = 0;
    let run = shade(darkness(STEP / 2, y + STEP / 2));
    for (let x = STEP; x <= f.width; x += STEP) {
      const next = x < f.width ? shade(darkness(x + STEP / 2, y + STEP / 2)) : -1;
      if (next === run) continue;
      if (run > 0) p.rect(from * cell, y * cell, (x - from) * cell, STEP * cell, { color: '#0d0a24', alpha: run * MAX_DARK });
      from = x;
      run = next;
    }
  }

  for (const e of f.enemies) {
    if (e.sleep > 0 || darkness(e.x, e.y) < 0.5) continue;
    for (const side of [-1, 1]) p.oval((e.x + side * 0.13) * cell, (e.y - 0.12) * cell, cell * 0.07, cell * 0.09, '#ffe066');
  }
}
