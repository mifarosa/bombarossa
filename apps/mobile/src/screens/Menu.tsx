import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { EnemyKind } from '@bombarossa/game-core';
import { useSettings } from '../settings';
import { sounds, type SoundName } from '../sound';
import { Foe, Hero, Icon } from '../Sprite';
import { Button, Chunky, IconButton, Screen, T } from '../ui';

const TITLE = ['BOMBA', 'ROSSA'];
const TILT = [-5, 3, -2, 4, -4, 4, -3, 5, -4, 2];

/** Runs a little jump when tapped. */
function useJump(height: number) {
  const y = useRef(new Animated.Value(0)).current;
  const jump = () => {
    y.stopAnimation();
    Animated.sequence([
      Animated.timing(y, { toValue: -height, duration: 170, useNativeDriver: true }),
      Animated.spring(y, { toValue: 0, speed: 16, bounciness: 18, useNativeDriver: true }),
    ]).start();
  };
  return { y, jump };
}

/** The name of the game is ten crates; each one plays a note. */
function TitleTile({ letter, index, size }: { letter: string; index: number; size: number }) {
  const { theme } = useSettings();
  const { y, jump } = useJump(size * 0.35);
  const tone = [theme.ui.primary, '#f2a154', '#43c59e', '#5cc8f5', '#a98bea'][(index * 3) % 5];
  return (
    <Pressable
      accessible={false}
      onPressIn={() => {
        sounds.play(`note${index}` as SoundName);
        jump();
      }}
    >
      <Animated.View
        style={[
          styles.tile,
          { width: size, height: size, backgroundColor: tone, borderColor: theme.ui.ink, transform: [{ translateY: y }, { rotate: `${TILT[index]}deg` }] },
        ]}
      >
        <T bold size={size * 0.68} color="#ffffff" maxFontSizeMultiplier={1} style={{ lineHeight: size * 0.86 }}>
          {letter}
        </T>
      </Animated.View>
    </Pressable>
  );
}

function Tappable({ children, sound, height }: { children: React.ReactNode; sound: SoundName; height: number }) {
  const { y, jump } = useJump(height);
  return (
    <Pressable
      accessible={false}
      onPressIn={() => {
        sounds.play(sound);
        jump();
      }}
    >
      <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>
    </Pressable>
  );
}

interface Props {
  onPlay: () => void;
  onBots: () => void;
  onFriends: () => void;
  onHats: () => void;
  onSettings: () => void;
}

export function Menu({ onPlay, onBots, onFriends, onHats, onSettings }: Props) {
  const { settings, starCount, theme } = useSettings();
  const { width, height } = useWindowDimensions();
  const tile = Math.min(66, (width - 72) / 5);
  const heroSize = Math.min(180, height * 0.2);
  const foes: EnemyKind[] = ['wander', 'seeper'];
  return (
    <Screen>
      <View style={styles.top}>
        <Chunky label={`Şapkalar. ${starCount} yıldızın var`} onPress={onHats} radius={22} depth={5}>
          <View style={styles.starChip}>
            <Icon name="hat" size={34} />
            <Icon name="star" size={28} color={theme.ui.star} detail={theme.ui.ink} />
            <T bold size={22} color={theme.ui.panelText}>
              {starCount}
            </T>
          </View>
        </Chunky>
        <IconButton icon="gear" label="Ayarlar" onPress={onSettings} />
      </View>

      <View style={styles.title} accessible accessibilityRole="header" accessibilityLabel="Bombarossa">
        {TITLE.map((word, row) => (
          <View key={word} style={styles.titleRow}>
            {[...word].map((letter, i) => (
              <TitleTile key={i} letter={letter} index={row * 5 + i} size={tile} />
            ))}
          </View>
        ))}
      </View>

      <View style={styles.stage}>
        <View style={[styles.floor, { backgroundColor: theme.ui.bgDeep }]} />
        <Tappable sound="boing" height={30}>
          <Foe kind={foes[0]} size={heroSize * 0.55} animate />
        </Tappable>
        <Tappable sound="giggle" height={56}>
          <Hero size={heroSize} hat={settings.hat} happy animate />
        </Tappable>
        <Tappable sound="boing" height={30}>
          <Foe kind={foes[1]} size={heroSize * 0.55} animate />
        </Tappable>
      </View>

      <View style={[styles.buttons, { backgroundColor: theme.ui.bgDeep }]}>
        <Button big variant="primary" icon="play" label="Oyna" onPress={onPlay} />
        <View style={styles.pair}>
          <Button compact icon="robots" label="Botlar" onPress={onBots} style={{ flex: 1 }} />
          {settings.onlineAllowed && <Button compact icon="friends" label="Arkadaşlar" onPress={onFriends} style={{ flex: 1 }} />}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  starChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 54, paddingHorizontal: 14 },
  title: { marginTop: 18, gap: 8, alignItems: 'center' },
  titleRow: { flexDirection: 'row', gap: 6 },
  tile: { borderWidth: 3, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 14, paddingBottom: 14 },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 46, borderTopLeftRadius: 200, borderTopRightRadius: 200 },
  buttons: { paddingHorizontal: 20, paddingBottom: 22, gap: 12 },
  pair: { flexDirection: 'row', gap: 12 },
});
