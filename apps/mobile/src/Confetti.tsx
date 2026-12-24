import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useSettings } from './settings';
import { Moving } from './Sprite';

const PIECES = 46;
const FALL_MS = 3600;

/** One shower of paper bits. Shown once on a win, and not at all when the phone asks for less motion. */
export function Confetti() {
  const { calm, theme } = useSettings();
  const { width, height } = useWindowDimensions();
  const bits = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        x: Math.random() * width,
        delay: Math.random() * 1100,
        sway: 14 + Math.random() * 26,
        spin: 0.2 + Math.random() * 0.4,
        size: 9 + Math.random() * 9,
        color: [...theme.playerColors, theme.ui.star][i % 7],
      })),
    [width, theme],
  );
  if (calm) return null;
  return (
    <Moving
      width={width}
      height={height}
      style={[StyleSheet.absoluteFill, { zIndex: 25 }]}
      draw={(p, t) => {
        for (const b of bits) {
          const k = (t - b.delay) / FALL_MS;
          if (k < 0 || k > 1) continue;
          p.save();
          p.translate(b.x + Math.sin(t / 300 + b.x) * b.sway, -20 + (height + 40) * k);
          p.rotate(t * b.spin);
          p.rrect(-b.size / 2, -b.size / 3, b.size, b.size / 1.5, 2, b.color);
          p.restore();
        }
      }}
    />
  );
}
