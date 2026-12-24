import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Tile, createAdventure, renderBomb, worldPart, type RenderFrame } from '@bombarossa/game-core';
import { ParentGate } from '../ParentGate';
import type { ThemeId } from '../render/theme';
import { THEMES, useSettings } from '../settings';
import { Still } from '../Sprite';
import { Button, Choice, Chunky, Field, Screen, Switcher, T } from '../ui';

/** A tiny real board, so the look can be picked without reading. */
const PREVIEW: RenderFrame = (() => {
  const s = createAdventure(7, 0);
  Object.assign(s, { width: 5, height: 4, exit: null, enemies: [], tiles: new Array(20).fill(Tile.Empty) });
  for (const i of [0, 1, 2, 3, 4]) s.tiles[i] = Tile.Wall;
  for (const i of [5, 9, 13, 16]) s.tiles[i] = Tile.Block;
  return {
    ...worldPart(s, 0),
    tilesVersion: 0,
    players: [{ id: 0, x: 1.6, y: 2.4, alive: true, facing: 'down', moving: false, name: '', hat: 0, shielded: false }],
    bombs: [renderBomb({ id: 1, owner: 0, x: 2, y: 1, timer: 80, range: 2, pass: [], remote: false, dir: null, off: 0, air: 0, flight: 0 }, 0)],
    enemies: [{ id: 0, kind: 'wander', x: 3.5, y: 3.4, facing: 'left', sleep: 0 }],
    you: 1, // no marker
    timeMs: 600,
  };
})();

function LookCard({ id }: { id: ThemeId }) {
  const { settings, update, theme } = useSettings();
  const { width } = useWindowDimensions();
  const cell = Math.floor((Math.min(width, 420) - 40 - 12 - 24) / 2 / 5);
  const look = THEMES[id];
  const on = settings.theme === id;
  return (
    <Chunky label={look.label} selected={on} color={on ? theme.ui.secondary : theme.ui.panel} depth={5} onPress={() => update({ theme: id })} style={{ flex: 1 }}>
      <View style={{ padding: 6, alignItems: 'center', gap: 4 }}>
        <View style={{ borderRadius: 12, overflow: 'hidden' }}>
          <Still
            id={`board ${id}`}
            width={cell * 5}
            height={cell * 4}
            draw={(p) => {
              look.drawStatic(p, PREVIEW, { cell, quality: 2 });
              look.drawDynamic(p, PREVIEW, { cell, quality: 2 });
            }}
          />
        </View>
        <T bold size={18} color={on ? theme.ui.secondaryText : theme.ui.panelText}>
          {look.label}
        </T>
      </View>
    </Chunky>
  );
}

export function SettingsScreen({ onBack, onGrownUps }: { onBack: () => void; onGrownUps: () => void }) {
  const { settings, update } = useSettings();
  const [asking, setAsking] = useState(false);
  return (
    <Screen title="Ayarlar" onBack={onBack}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          <Switcher icon="sound" label="Sesler" value={settings.sound} onChange={(sound) => update({ sound })} />
          <Switcher icon="music" label="Müzik" value={settings.music} onChange={(music) => update({ music })} />
          <Switcher icon="buzz" label="Titreşim" value={settings.haptics} onChange={(haptics) => update({ haptics })} />
        </View>
        <T bold size={22}>
          Oyun nasıl görünsün?
        </T>
        <View style={styles.row}>
          <LookCard id="cartoon" />
          <LookCard id="classic" />
        </View>
        <View style={{ height: 12 }} />
        <Button variant="plain" icon="grownup" label="Büyükler için" onPress={() => setAsking(true)} />
      </ScrollView>
      {asking && <ParentGate onClose={() => setAsking(false)} onPass={onGrownUps} />}
    </Screen>
  );
}

const YES_NO = [
  { value: 1, label: 'Açık' },
  { value: 0, label: 'Kapalı' },
];

/** Behind the parental gate: everything technical, and what a parent may want to limit. */
export function GrownUpsScreen({ onBack }: { onBack: () => void }) {
  const { settings, update } = useSettings();
  const [cleared, setCleared] = useState(false);
  return (
    <Screen title="Büyükler için" onBack={onBack}>
      <ScrollView contentContainerStyle={styles.content}>
        <T size={16}>
          Oyunda satın alma ve sohbet yok. Çocuklar online oyunda gerçek adlarını yazamaz, listeden bir takma ad seçer.
        </T>
        <T size={16}>
          Maç aralarında ve bazı ekranların altında reklam çıkar. Reklamlar Google AdMob'dan gelir, kişiye özel değildir ve genel izleyiciye uygun olanlarla sınırlıdır. Uygunsuz bir reklam görürsen köşesindeki işaretten bildirebilirsin.
        </T>
        <T size={17}>Online oyun (internetteki başka oyuncularla)</T>
        <Choice small value={Number(settings.onlineAllowed)} onChange={(v) => update({ onlineAllowed: v === 1 })} options={YES_NO} />
        <T size={17}>Mola hatırlatması</T>
        <Choice
          small
          value={settings.breakMinutes}
          onChange={(breakMinutes) => update({ breakMinutes })}
          options={[
            { value: 0, label: 'Kapalı' },
            { value: 20, label: '20 dk' },
            { value: 40, label: '40 dk' },
          ]}
        />
        <T size={17}>Grafik kalitesi</T>
        <Choice
          small
          value={settings.quality}
          onChange={(quality) => update({ quality })}
          options={[
            { value: 'auto', label: 'Otomatik' },
            { value: 'high', label: 'Yüksek' },
            { value: 'low', label: 'Düşük' },
          ]}
        />
        <T size={17}>FPS göstergesi</T>
        <Choice small value={Number(settings.showFps)} onChange={(v) => update({ showFps: v === 1 })} options={YES_NO} />
        <Field
          label="Sunucu adresi"
          value={settings.serverUrl}
          onChangeText={(serverUrl) => update({ serverUrl: serverUrl.trim() })}
          placeholder="wss://oyun.ornek.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Button
          variant="plain"
          icon="again"
          label={cleared ? 'İlerleme silindi' : 'İlerlemeyi sil'}
          disabled={cleared}
          onPress={() => {
            update({ stars: [], fails: [], unlockedLevel: 0, hat: 0, tutorialDone: false, powers: null });
            setCleared(true);
          }}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  row: { flexDirection: 'row', gap: 12 },
});
