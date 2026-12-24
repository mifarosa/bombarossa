import { useEffect, useMemo, useState } from 'react';
import { Image, PixelRatio, View, type StyleProp, type ViewStyle } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import type { EnemyKind } from '@bombarossa/game-core';
import { drawIcon, type IconName } from './render/icons';
import type { Painter } from './render/painter';
import { SkiaPainter } from './render/skiaPainter';
import type { HeroLook } from './render/theme';
import { useSettings } from './settings';

const FRAME_MS = 33;

/** Milliseconds since mount, updated ~30 times per second while `running`. */
export function useClock(running: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    let last = 0;
    let raf = requestAnimationFrame(function tick(now) {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      last = now;
      setT(performance.now() - start);
    });
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return t;
}

type Draw = (p: Painter, t: number) => void;
/** Moment at which still pictures are drawn. */
const STILL_T = 600;

/**
 * Still pictures are drawn once into a PNG and shown as a normal image. A
 * canvas per icon would mean dozens of GPU surfaces on one screen, which
 * cheap phones (and browsers) can't take.
 */
const stills = new Map<string, string>();

function stillUri(key: string, width: number, height: number, draw: Draw): string | null {
  // Large backdrops get by with less detail; encoding them at full density would stall slow phones.
  const scale = Math.min(width * height > 200_000 ? 1.5 : 3, PixelRatio.get());
  const id = `${key}|${width}x${height}@${scale}`;
  const cached = stills.get(id);
  if (cached) return cached;
  const surface = Skia.Surface.Make(Math.ceil(width * scale), Math.ceil(height * scale));
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  draw(new SkiaPainter(canvas), STILL_T);
  surface.flush();
  const uri = `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64()}`;
  stills.set(id, uri);
  return uri;
}

interface BoxProps {
  width: number;
  height: number;
  draw: Draw;
  style?: StyleProp<ViewStyle>;
}

/** Draws with the same Painter code as the game itself, so menus and game share one look. `id` must describe the drawing. */
export function Still({ id, width, height, draw, style }: BoxProps & { id: string }) {
  const uri = useMemo(() => stillUri(id, width, height, draw), [id, width, height]);
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      {uri && <Image source={{ uri }} style={{ width, height }} fadeDuration={0} />}
    </View>
  );
}

/** Redrawn ~30 times per second with the elapsed time. Use a few per screen at most. */
export function Moving({ width, height, draw, style }: BoxProps) {
  const { calm } = useSettings();
  const t = useClock(!calm);
  const picture = createPicture((canvas) => draw(new SkiaPainter(canvas), calm ? STILL_T : t), { width, height });
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <Canvas style={{ width, height }}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}

export function Icon({ name, size, color, detail, style }: { name: IconName; size: number; color?: string; detail?: string; style?: StyleProp<ViewStyle> }) {
  const { theme } = useSettings();
  const c = color ?? theme.ui.panelText;
  const d = detail ?? theme.ui.panel;
  return <Still id={`icon ${name} ${c} ${d}`} width={size} height={size} draw={(p) => drawIcon(p, name, size, c, d)} style={style} />;
}

/** A player character. `size` is the width; there is headroom for the hat. */
export function Hero({ size, animate, faded, style, ...look }: Partial<HeroLook> & { size: number; animate?: boolean; faded?: boolean; style?: StyleProp<ViewStyle> }) {
  const { theme } = useSettings();
  const full: HeroLook = { color: theme.playerColors[0], hat: 0, facing: 'down', moving: false, ...look };
  const cell = size / 1.12;
  const box = {
    width: size,
    height: cell * 1.5,
    draw: (p: Painter, t: number) => theme.drawHero(p, full, 0.56, 0.95, t, { cell, quality: 2 }),
    style: [faded && { opacity: 0.25 }, style],
  };
  if (animate) return <Moving {...box} />;
  return <Still id={`hero ${theme.id} ${full.color} ${full.hat} ${full.facing} ${!!full.happy}`} {...box} />;
}

export function Foe({ kind, size, animate, style }: { kind: EnemyKind; size: number; animate?: boolean; style?: StyleProp<ViewStyle> }) {
  const { theme } = useSettings();
  const box = {
    width: size,
    height: size,
    draw: (p: Painter, t: number) => theme.drawFoe(p, kind, 0.5, 0.52, t, { cell: size, quality: 2 }),
    style,
  };
  return animate ? <Moving {...box} /> : <Still id={`foe ${theme.id} ${kind}`} {...box} />;
}

export function Stars({ count, size, gap = 2 }: { count: number; size: number; gap?: number }) {
  const { theme } = useSettings();
  return (
    <View style={{ flexDirection: 'row', gap }} accessible accessibilityLabel={`${count} yıldız`}>
      {[0, 1, 2].map((i) => (
        <Icon key={i} name={i < count ? 'star' : 'starEmpty'} size={size} color={i < count ? theme.ui.star : '#ffffff'} detail={theme.ui.ink} />
      ))}
    </View>
  );
}
