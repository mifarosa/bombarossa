import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { FloatingStick, type Dir } from '@bombarossa/game-core';
import type { IconName } from './render/icons';
import { useSettings } from './settings';
import { Icon } from './Sprite';

interface Props {
  onDir: (dir: Dir | null) => void;
  onBomb: () => void;
  /** Second button. Omit it while the player has nothing to use it for. */
  action?: { icon: IconName; color: string; onPress: () => void };
}

const RADIUS = 60;
const KNOB = 62;
const ACTION = { size: 92, right: 34, bottom: 176 };
/** Taps this close to the action button's centre count as pressing it. */
const ACTION_REACH = 62;

/**
 * Full-area touch layer. Left half: a floating joystick that appears where
 * the thumb lands. Right half: tap anywhere to drop a bomb (the button is just
 * a hint, the whole half responds, which is far easier on a phone), except for
 * the action button above it.
 */
export function TouchControls({ onDir, onBomb, action }: Props) {
  const { theme } = useSettings();
  const stick = useRef(new FloatingStick(RADIUS)).current;
  const stickTouch = useRef<string | null>(null);
  const rightTouches = useRef(new Set<string>()).current;
  const lastDir = useRef<Dir | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [joy, setJoy] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);
  const [bombDown, setBombDown] = useState(false);

  const emitDir = (d: Dir | null) => {
    if (d !== lastDir.current) {
      lastDir.current = d;
      onDir(d);
    }
  };
  const showStick = () => {
    const k = stick.knob();
    setJoy({ ox: stick.originX, oy: stick.originY, kx: k.x, ky: k.y });
  };

  const hitsAction = (x: number, y: number) =>
    Math.hypot(
      x - (size.width - ACTION.right - ACTION.size / 2),
      y - (size.height - ACTION.bottom - ACTION.size / 2),
    ) < ACTION_REACH;

  const start = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      const id = String(t.identifier);
      if (t.locationX < size.width / 2) {
        if (stickTouch.current === null) {
          stickTouch.current = id;
          stick.begin(t.locationX, t.locationY);
          showStick();
        }
      } else if (action && hitsAction(t.locationX, t.locationY)) {
        action.onPress();
      } else {
        rightTouches.add(id);
        setBombDown(true);
        onBomb();
      }
    }
  };

  const move = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      if (String(t.identifier) === stickTouch.current) {
        emitDir(stick.move(t.locationX, t.locationY));
        showStick();
      }
    }
  };

  const end = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      const id = String(t.identifier);
      if (id === stickTouch.current) {
        stickTouch.current = null;
        stick.end();
        emitDir(null);
        setJoy(null);
      } else {
        rightTouches.delete(id);
        if (rightTouches.size === 0) setBombDown(false);
      }
    }
  };

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onTouchStart={start}
      onTouchMove={move}
      onTouchEnd={end}
      onTouchCancel={end}
    >
      {/* resting hint so players know where the stick lives */}
      {!joy && (
        <View pointerEvents="none" style={[styles.ring, styles.hint]}>
          <View style={[styles.knob, { left: RADIUS - KNOB / 2 - 3, top: RADIUS - KNOB / 2 - 3, backgroundColor: theme.ui.secondary, borderColor: theme.ui.ink }]} />
        </View>
      )}
      {joy && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.ring, { left: joy.ox - RADIUS, top: joy.oy - RADIUS }]} />
          <View style={[styles.knob, { left: joy.ox + joy.kx - KNOB / 2, top: joy.oy + joy.ky - KNOB / 2, backgroundColor: theme.ui.secondary, borderColor: theme.ui.ink }]} />
        </View>
      )}
      <View pointerEvents="none" style={[styles.bomb, { backgroundColor: theme.ui.primary, borderColor: theme.ui.ink }, bombDown && styles.bombDown]}>
        <Icon name="bomb" size={78} color={theme.ui.ink} detail="#ffffff" />
      </View>
      {action && (
        <View pointerEvents="none" style={[styles.action, { backgroundColor: action.color, borderColor: theme.ui.ink }]}>
          <Icon name={action.icon} size={58} color="#ffffff" detail={action.color} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    width: RADIUS * 2,
    height: RADIUS * 2,
    borderRadius: RADIUS,
    borderWidth: 3,
    borderColor: '#ffffff66',
    backgroundColor: '#ffffff1a',
  },
  hint: { left: 26, bottom: 40, opacity: 0.75 },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 4 },
  bomb: {
    position: 'absolute',
    right: 20,
    bottom: 36,
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bombDown: { transform: [{ scale: 0.9 }] },
  action: {
    position: 'absolute',
    right: ACTION.right,
    bottom: ACTION.bottom,
    width: ACTION.size,
    height: ACTION.size,
    borderRadius: ACTION.size / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
