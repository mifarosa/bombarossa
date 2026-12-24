import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { PowerUpKind } from '@bombarossa/game-core';
import type { IconName } from '../render/icons';
import { POWERUP_COLORS } from '../render/theme';
import { useSettings } from '../settings';
import { Icon } from '../Sprite';
import { T } from '../ui';

export interface Message {
  key: number;
  text: string;
  /** With an icon it is a tip that stays long enough to read, otherwise a quick cheer. */
  icon?: IconName;
  color?: string;
}

export const CHEERS = {
  crates: ['Bum bum bum!', 'Şahane!', 'Vay canına!'],
  foe: ['Yakaladın!', 'Hop, gitti!', 'Bravo!'],
  foes: ['İkisi birden!'],
};

/** What a power-up does, told in the moment it is picked up. */
export const POWERUP_TIPS: Record<PowerUpKind, string> = {
  bomb: 'Bir bomba daha!',
  range: 'Patlaman büyüdü!',
  speed: 'Daha hızlısın!',
  kick: 'Bombaya yürü, kayıp gitsin!',
  throw: 'Mor düğme bombayı fırlatır!',
  remote: 'Mavi düğme bombanı patlatır!',
};

export function messageDuration(m: Message): number {
  return m.icon ? 2600 : 1100;
}

export function powerUpMessage(kind: PowerUpKind, key: number): Message {
  return { key, text: POWERUP_TIPS[kind], icon: kind, color: POWERUP_COLORS[kind] };
}

/** One message at a time, popping up over the top of the board. */
export function Shout({ message }: { message: Message | null }) {
  const { theme, calm } = useSettings();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!message) return;
    pop.setValue(calm ? 1 : 0.3);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 18 }).start();
  }, [message?.key]);
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.wrap} accessibilityLiveRegion="polite">
      <Animated.View
        style={[
          styles.bubble,
          { backgroundColor: message.icon ? theme.ui.panel : theme.ui.star, borderColor: theme.ui.ink, transform: [{ scale: pop }, { rotate: message.icon ? '0deg' : '-4deg' }] },
        ]}
      >
        {message.icon && <Icon name={message.icon} size={34} color={message.color} detail={theme.ui.panel} />}
        <T bold size={message.icon ? 19 : 30} color={message.icon ? theme.ui.panelText : '#2b2350'} style={{ flexShrink: 1 }}>
          {message.text}
        </T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: 4, alignItems: 'center', paddingHorizontal: 16 },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 4, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 8, maxWidth: 340 },
});
