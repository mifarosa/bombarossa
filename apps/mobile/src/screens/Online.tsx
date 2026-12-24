import { useEffect, useReducer, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { OnlineGame, type JoinMode } from '@bombarossa/game-core';
import { Match } from '../Match';
import { ParentGate } from '../ParentGate';
import { useSettings } from '../settings';
import { Hero, Icon } from '../Sprite';
import { Button, Choice, Field, Screen, Switcher, T } from '../ui';
import { SKILL_OPTIONS } from './BotSetup';
import { NicknameRow } from './Hats';

/** What went wrong and what to do about it. */
const ERRORS: Record<string, string> = {
  no_room: 'Böyle bir oda yok. Harfleri arkadaşınla bir daha kontrol et.',
  room_full: 'Bu oda dolmuş. Yeni bir oda kurabilirsin.',
  started: 'Bu oyun başlamış. Bitince tekrar dene.',
  busy: 'Çok kalabalık! Biraz sonra tekrar dene.',
  bad_token: 'Oyun bitmiş. Yeni bir oyuna gir.',
  need_players: 'Bir arkadaşını bekle ya da botları aç.',
  not_host: 'Bunu odayı kuran yapabilir.',
  network: 'İnternete ulaşamadım. Bağlantıyı kontrol et.',
  rate_limited: 'Yavaş yavaş! Biraz bekle.',
};

export function OnlineEntry({ onBack, onJoin }: { onBack: () => void; onJoin: (mode: JoinMode) => void }) {
  const { settings, theme } = useSettings();
  const [code, setCode] = useState('');
  const hasServer = settings.serverUrl.length > 0;
  return (
    <Screen title="Arkadaşlar" onBack={onBack}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.me}>
          <Hero size={96} hat={settings.hat} happy animate />
          <View style={{ flex: 1 }}>
            <NicknameRow />
          </View>
        </View>
        {!hasServer && (
          <View style={[styles.notice, { backgroundColor: theme.ui.panel, borderColor: theme.ui.ink }]}>
            <T color={theme.ui.panelText}>Oyun sunucusu henüz bağlı değil. Bir büyüğün Ayarlar'da "Büyükler için" bölümünden ekleyebilir.</T>
          </View>
        )}
        <Button big variant="primary" icon="play" label="Hemen oyna" disabled={!hasServer} onPress={() => onJoin({ kind: 'quick' })} />
        <Button icon="plus" label="Oda kur" disabled={!hasServer} onPress={() => onJoin({ kind: 'create' })} />
        <View style={[styles.notice, { backgroundColor: theme.ui.bgDeep, borderColor: theme.ui.ink }]}>
          <Field
            label="Arkadaşının 4 harfini yaz"
            value={code}
            onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))}
            placeholder="ABCD"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={4}
            style={{ letterSpacing: 10, fontSize: 32, textAlign: 'center' }}
          />
          <Button icon="next" label="Gir" disabled={!hasServer || code.length !== 4} onPress={() => onJoin({ kind: 'join', code })} />
        </View>
      </ScrollView>
    </Screen>
  );
}

export function OnlineSession({ mode, onExit }: { mode: JoinMode; onExit: () => void }) {
  const { settings } = useSettings();
  const [game] = useState(() => new OnlineGame({ url: settings.serverUrl, name: settings.name, hat: settings.hat, mode }));
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => game.subscribe(rerender), [game]);
  useEffect(() => () => game.close(), [game]);

  if (game.status === 'error') {
    return (
      <Screen title="Arkadaşlar" onBack={onExit}>
        <View style={styles.center}>
          <Hero size={130} hat={settings.hat} animate />
          <T bold size={22} center>
            {ERRORS[game.error?.code ?? 'network'] ?? ERRORS.network}
          </T>
          <Button variant="primary" icon="back" label="Geri dön" onPress={onExit} />
        </View>
      </Screen>
    );
  }
  if (game.status === 'lobby') return <Lobby game={game} onExit={onExit} />;
  if (game.status === 'playing' || game.status === 'over') {
    return (
      <Match
        source={game}
        online
        onExit={onExit}
        note={game.code ? `Oda ${game.code}` : undefined}
        onRestart={game.you === 0 ? () => game.rematch() : undefined}
        overHint="Odayı kuran yeni oyunu başlatabilir. Bekle!"
      />
    );
  }
  return (
    <Screen title="Arkadaşlar" onBack={onExit}>
      <View style={styles.center}>
        <Hero size={130} hat={settings.hat} moving animate />
        <T bold size={24} center>
          {game.status === 'reconnecting' ? 'Bağlantı koptu, geri dönüyoruz…' : 'Bağlanıyoruz…'}
        </T>
      </View>
    </Screen>
  );
}

function Lobby({ game, onExit }: { game: OnlineGame; onExit: () => void }) {
  const { theme } = useSettings();
  const [sharing, setSharing] = useState(false);
  const lobby = game.lobby!;
  const { players, quick, host } = lobby;
  const problem = game.error && ERRORS[game.error.code];
  return (
    <Screen title={quick ? 'Rakip arıyoruz' : 'Oda'} onBack={onExit}>
      <ScrollView contentContainerStyle={styles.content}>
        {quick ? (
          <View style={{ alignItems: 'center', gap: 10 }}>
            <ActivityIndicator size="large" color={theme.ui.text} />
            {lobby.startsInMs !== null && (
              <T bold size={48} center>
                {Math.ceil(lobby.startsInMs / 1000)}
              </T>
            )}
            <T center>Kimse gelmezse botlarla başlarız.</T>
          </View>
        ) : (
          <View style={[styles.notice, { backgroundColor: theme.ui.panel, borderColor: theme.ui.ink, alignItems: 'center' }]}>
            <T color={theme.ui.panelText}>Bu harfleri arkadaşına söyle</T>
            <T bold size={58} color={theme.ui.primary} style={{ letterSpacing: 12 }}>
              {lobby.code}
            </T>
            <Button variant="plain" icon="share" label="Gönder" onPress={() => setSharing(true)} />
          </View>
        )}

        <View style={styles.seats}>
          {Array.from({ length: lobby.max }, (_, i) => {
            const p = players[i];
            return (
              <View key={i} style={styles.seat}>
                <Hero size={70} color={theme.playerColors[i % theme.playerColors.length]} hat={p?.hat ?? 0} happy={!!p} animate={i === lobby.you} faded={!p} />
                <T bold={i === lobby.you} size={16} center numberOfLines={1}>
                  {!p ? 'Boş' : i === lobby.you ? 'Sen' : p.name}
                </T>
              </View>
            );
          })}
        </View>

        {!quick && host && (
          <>
            <View style={{ flexDirection: 'row' }}>
              <Switcher icon="robots" label="Boş yerlere bot" value={lobby.bots} onChange={(on) => game.setBots(on)} />
            </View>
            {lobby.bots && <Choice value={lobby.skill} onChange={(skill) => game.setBots(true, skill)} options={SKILL_OPTIONS} />}
          </>
        )}
        {problem ? (
          <View style={styles.me}>
            <Icon name="friends" size={34} color={theme.ui.text} detail={theme.ui.bg} />
            <T style={{ flex: 1 }}>{problem}</T>
          </View>
        ) : null}
        {!quick &&
          (host ? (
            <Button big variant="primary" icon="play" label="Başla" disabled={players.length < 2 && !lobby.bots} onPress={() => game.startMatch()} />
          ) : (
            <T bold size={20} center>
              Odayı kuran birazdan başlatacak…
            </T>
          ))}
      </ScrollView>
      {sharing && (
        <ParentGate
          onClose={() => setSharing(false)}
          onPass={() => {
            setSharing(false);
            Share.share({ message: `Bombarossa oda kodum: ${lobby.code}` }).catch(() => {});
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  notice: { borderWidth: 3, borderRadius: 24, padding: 16, gap: 12 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  seat: { width: 96, alignItems: 'center' },
});
