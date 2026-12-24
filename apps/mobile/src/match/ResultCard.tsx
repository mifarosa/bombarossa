import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { HATS, type StarCard } from '@bombarossa/game-core';
import { haptics } from '../haptics';
import { useSettings } from '../settings';
import { sounds } from '../sound';
import { Hero, Icon } from '../Sprite';
import { Button, Popup, T } from '../ui';

const REASONS: Array<[keyof Omit<StarCard, 'total'>, string]> = [
  ['done', 'Bitirdin'],
  ['unhurt', 'Hiç can gitmedi'],
  ['bonus', 'Çok hızlıydın'],
];

/** Stars land one after the other, each with its own sound. */
function StarRow({ card, bonusText }: { card: StarCard; bonusText?: string }) {
  const { theme, calm } = useSettings();
  const pops = useRef(REASONS.map(() => new Animated.Value(calm ? 1 : 0))).current;
  useEffect(() => {
    const timers = REASONS.map(([key], i) =>
      setTimeout(() => {
        if (card[key]) {
          sounds.play('star');
          haptics.light();
        }
        Animated.spring(pops[i], { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 20 }).start();
      }, 500 + i * 450),
    );
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <View style={styles.stars}>
      {REASONS.map(([key, reason], i) => (
        <Animated.View key={key} style={[styles.star, { transform: [{ scale: pops[i] }] }]}>
          <Icon name={card[key] ? 'star' : 'starEmpty'} size={i === 0 ? 76 : 64} color={card[key] ? theme.ui.star : '#e8e3f5'} detail={card[key] ? theme.ui.ink : '#b3aad0'} />
          <T size={16} center color={card[key] ? theme.ui.panelText : theme.ui.muted}>
            {key === 'bonus' ? (bonusText ?? reason) : reason}
          </T>
        </Animated.View>
      ))}
    </View>
  );
}

export interface Outcome {
  title: string;
  /** A kind word, never a reproach. */
  text?: string;
  won: boolean;
  stars?: StarCard;
  /** What the third star was for, when it wasn't speed. */
  bonusText?: string;
  /** Index of a hat that was unlocked just now. */
  newHat?: number;
}

interface Props {
  outcome: Outcome;
  main?: { label: string; icon: 'next' | 'again'; onPress: () => void };
  onWear?: (hat: number) => void;
  onHome: () => void;
}

export function ResultCard({ outcome, main, onWear, onHome }: Props) {
  const { settings, theme } = useSettings();
  const { newHat, stars, won } = outcome;
  const text = theme.ui.panelText;
  useEffect(() => {
    if (newHat === undefined) return;
    const timer = setTimeout(() => sounds.play('reward'), 2000);
    return () => clearTimeout(timer);
  }, [newHat]);
  return (
    <Popup>
      <Hero size={104} hat={newHat ?? settings.hat} happy={won} animate style={{ alignSelf: 'center', marginTop: -10 }} />
      <T bold size={32} center color={text}>
        {outcome.title}
      </T>
      {stars && <StarRow card={stars} bonusText={outcome.bonusText} />}
      {newHat !== undefined ? (
        <View style={[styles.hat, { backgroundColor: theme.ui.star, borderColor: theme.ui.ink }]}>
          <T bold size={20} center color="#2b2350">{`Yeni şapka: ${HATS[newHat].name}!`}</T>
          {onWear && settings.hat !== newHat && <Button icon="hat" label="Hemen tak" variant="plain" onPress={() => onWear(newHat)} />}
        </View>
      ) : (
        outcome.text && (
          <T center color={text}>
            {outcome.text}
          </T>
        )
      )}
      {main && <Button variant="primary" icon={main.icon} label={main.label} onPress={main.onPress} />}
      <Button variant="plain" icon="home" label="Çık" onPress={onHome} />
    </Popup>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 6 },
  star: { alignItems: 'center', flex: 1, gap: 2 },
  hat: { borderWidth: 3, borderRadius: 20, padding: 12, gap: 8 },
});
