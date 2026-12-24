/** Contact sheet of every hat and icon:  npx tsx tools/preview/kit.ts <out.png> */
import { HATS } from '@bombarossa/game-core';
import { cartoonTheme } from '../../apps/mobile/src/render/cartoon';
import { classicTheme } from '../../apps/mobile/src/render/classic';
import { drawIcon, type IconName } from '../../apps/mobile/src/render/icons';
import { RasterPainter } from './raster';

const ICONS: IconName[] = ['play', 'robots', 'friends', 'gear', 'hat', 'home', 'back', 'again', 'next', 'star', 'starEmpty', 'heart', 'lock', 'pause', 'dice', 'share', 'music', 'sound', 'buzz', 'clock', 'grownup', 'key', 'bomb', 'range', 'speed', 'kick', 'throw', 'remote', 'door', 'plus', 'drop'];
const cell = 110;
const p = new RasterPainter(cell * 9, cell * 3.4 + 4 * 80, 2);
p.clear('#ffc93c');
HATS.forEach((_, hat) => {
  cartoonTheme.drawHero(p, { color: cartoonTheme.playerColors[hat % 6], hat, facing: 'down', moving: false, happy: hat % 2 === 1 }, 0.6 + hat * 1.1, 1.1, 600, { cell, quality: 2 });
  classicTheme.drawHero(p, { color: classicTheme.playerColors[hat % 6], hat, facing: hat % 3 === 2 ? 'left' : 'down', moving: false }, 0.6 + hat * 1.1, 2.6, 600, { cell, quality: 2 });
});
ICONS.forEach((name, i) => {
  p.save();
  p.translate(20 + (i % 12) * 80, cell * 3.4 + Math.floor(i / 12) * 80);
  const isStar = name.startsWith('star');
  drawIcon(p, name, 62, isStar ? (name === 'star' ? '#ffd23f' : '#ffffff') : '#2b2350', isStar ? '#2b2350' : '#ffc93c');
  p.restore();
});
p.save_png(process.argv[2] ?? 'kit.png');
