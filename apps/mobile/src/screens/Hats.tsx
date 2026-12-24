import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { HATS, hatsUnlocked, randomNickname } from '@bombarossa/game-core';
import { useSettings } from '../settings';
import { sounds } from '../sound';
import { Hero, Icon } from '../Sprite';
import { Chunky, IconButton, Screen, T } from '../ui';

/** Nickname with a dice to roll another one. */
export function NicknameRow() {
  const { settings, update, theme } = useSettings();
  return (
    <View style={styles.nickname}>
      <View style={[styles.name, { backgroundColor: theme.ui.panel, borderColor: theme.ui.ink }]}>
        <T bold size={26} center color={theme.ui.panelText} numberOfLines={1} adjustsFontSizeToFit>
          {settings.name}
        </T>
      </View>
      <IconButton icon="dice" label="Başka bir isim seç" color={theme.ui.star} onPress={() => update({ name: randomNickname(settings.name) })} />
    </View>
  );
}

export function Hats({ onBack }: { onBack: () => void }) {
  const { settings, update, starCount, theme } = useSettings();
  const { width } = useWindowDimensions();
  const unlocked = hatsUnlocked(settings.stars);
  const cell = Math.min(100, (width - 32 - 3 * 10) / 4);
  return (
    <Screen
      title="Şapkalık"
      onBack={onBack}
      right={
        <View style={styles.count}>
          <Icon name="star" size={30} color={theme.ui.star} detail={theme.ui.ink} />
          <T bold size={22}>
            {starCount}
          </T>
        </View>
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Hero size={170} hat={settings.hat} happy animate />
        <NicknameRow />
        <View style={styles.grid}>
          {HATS.map((hat, i) => {
            const locked = !unlocked.includes(i);
            const isPresent = 'boss' in hat;
            return (
              <Chunky
                key={hat.name}
                label={locked ? isPresent ? `${hat.name}, Gümbür verecek` : `${hat.name}, ${hat.stars} yıldızla açılır` : hat.name}
                quiet
                selected={settings.hat === i}
                color={settings.hat === i ? theme.ui.secondary : locked ? theme.ui.bgDeep : theme.ui.panel}
                radius={20}
                depth={5}
                onPress={() => {
                  if (locked) return sounds.play('boing');
                  sounds.play('giggle');
                  update({ hat: i });
                }}
                faceStyle={{ width: cell, height: cell * 1.32 }}
              >
                <Hero size={cell * 0.7} hat={i} faded={locked} style={{ marginTop: -6 }} />
                {locked && (
                  <View style={styles.price}>
                    <Icon name={isPresent ? 'fuse' : 'star'} size={24} color={isPresent ? theme.ui.text : theme.ui.star} detail={theme.ui.ink} />
                    {!isPresent && (
                      <T bold size={20}>
                        {hat.stars}
                      </T>
                    )}
                  </View>
                )}
              </Chunky>
            );
          })}
        </View>
        <T center>Macerada yıldız topla, yeni şapkalar açılsın. Sonuncusu Gümbür'de!</T>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, alignItems: 'center' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  nickname: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch', justifyContent: 'center' },
  name: { flex: 1, maxWidth: 240, borderWidth: 3, borderRadius: 20, paddingVertical: 11, paddingHorizontal: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  price: { position: 'absolute', bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 2 },
});
