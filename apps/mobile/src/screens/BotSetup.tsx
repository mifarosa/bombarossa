import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BotSkill } from '@bombarossa/game-core';
import { useSettings } from '../settings';
import { sounds } from '../sound';
import { Hero } from '../Sprite';
import { Button, Choice, Screen, T } from '../ui';

export const SKILL_OPTIONS: Array<{ value: BotSkill; label: string }> = [
  { value: 'easy', label: 'Kolay' },
  { value: 'normal', label: 'Orta' },
  { value: 'hard', label: 'Zor' },
];

const MAX_BOTS = 5;

export function BotSetup({ onBack, onStart }: { onBack: () => void; onStart: (bots: number) => void }) {
  const { settings, update, theme } = useSettings();
  const { width } = useWindowDimensions();
  const [bots, setBots] = useState(2);
  const size = Math.min(78, (width - 40) / MAX_BOTS);
  return (
    <Screen title="Botlarla oyna" onBack={onBack}>
      <View style={styles.content}>
        <T bold size={24} center>
          Kaç rakip olsun?
        </T>
        <View style={styles.row}>
          {Array.from({ length: MAX_BOTS }, (_, i) => {
            const on = i < bots;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1} rakip`}
                accessibilityState={{ selected: bots === i + 1 }}
                onPressIn={() => {
                  sounds.play(on ? 'boing' : 'giggle');
                  setBots(i + 1);
                }}
                style={styles.rival}
              >
                <Hero size={size - 6} color={theme.playerColors[i + 1]} hat={on ? i + 2 : 0} happy={on} faded={!on} />
                <T bold size={22}>
                  {i + 1}
                </T>
              </Pressable>
            );
          })}
        </View>
        <T bold size={24} center>
          Ne kadar zor olsun?
        </T>
        <Choice value={settings.botSkill} onChange={(botSkill) => update({ botSkill })} options={SKILL_OPTIONS} />
        <View style={{ flex: 1 }} />
        <Button big variant="primary" icon="play" label="Başla" onPress={() => onStart(bots)} />
        <Button variant="plain" icon="bomb" label="Tek başına dene" onPress={() => onStart(0)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, padding: 20, gap: 18 },
  row: { flexDirection: 'row', justifyContent: 'center' },
  rival: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 3 },
});
