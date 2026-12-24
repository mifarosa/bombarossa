import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { Painter } from '../render/painter';
import { useSettings } from '../settings';
import { Still } from '../Sprite';
import { T } from '../ui';

export type CoachStep = 'move' | 'bomb' | 'run';

const TEXT: Record<CoachStep, string> = {
  move: 'Parmağını kaydır, yürü!',
  bomb: 'Buraya bas, bomba bırak!',
  run: 'Kaç! Patlamadan uzaklaş!',
};

function drawHand(p: Painter, s: number): void {
  // outline pass, then the glove itself
  for (const [grow, color] of [[0.07, '#2b2350'], [0, '#ffffff']] as const) {
    const line = (x0: number, y0: number, x1: number, y1: number, w: number) => p.line(x0 * s, y0 * s, x1 * s, y1 * s, (w + grow) * s, color);
    line(0.42, 0.14, 0.42, 0.6, 0.15);
    line(0.56, 0.46, 0.56, 0.62, 0.14);
    line(0.69, 0.5, 0.69, 0.64, 0.13);
    line(0.24, 0.56, 0.4, 0.74, 0.14);
    p.rrect((0.33 - grow / 2) * s, (0.5 - grow / 2) * s, (0.44 + grow) * s, (0.38 + grow) * s, 0.15 * s, color);
  }
}

/** First-level lesson: an animated hand shows each control until the child has used it once. */
export function Coach({ step }: { step: CoachStep }) {
  const { theme, calm } = useSettings();
  const swing = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (calm) return;
    swing.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(swing, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [step, calm, swing]);

  const slide = step === 'bomb' ? [{ translateY: swing.interpolate({ inputRange: [0, 1], outputRange: [-18, 6] }) }] : [{ translateX: swing.interpolate({ inputRange: [0, 1], outputRange: [-34, 34] }) }];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.hand, step === 'bomb' ? styles.overBomb : styles.overStick, { transform: slide }]}>
        <Still id="hand" width={92} height={92} draw={(p) => drawHand(p, 92)} />
      </Animated.View>
      <View style={[styles.bubble, { backgroundColor: theme.ui.star, borderColor: theme.ui.ink }]}>
        <T bold size={21} center color="#2b2350">
          {TEXT[step]}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hand: { position: 'absolute' },
  overStick: { left: 50, bottom: 14 },
  overBomb: { right: 26, bottom: 26 },
  bubble: { position: 'absolute', bottom: 186, alignSelf: 'center', borderWidth: 4, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 10, maxWidth: 330 },
});
