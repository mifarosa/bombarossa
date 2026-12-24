import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { GameEvent, GameSource, Loadout, RenderFrame } from '@bombarossa/game-core';
import { GameCanvas } from './GameCanvas';
import { TouchControls } from './TouchControls';
import { haptics } from './haptics';
import { useSettings } from './settings';
import { sounds } from './sound';
import { Button } from './ui';
import { POWERUP_COLORS, type QualityLevel } from './render/theme';

interface Props {
  source: GameSource;
  onExit: () => void;
  /** Called by "play again". Omit to hide the button (e.g. waiting for the host online). */
  onRestart?: () => void;
  restartLabel?: string;
  /** Extra line shown in the HUD, e.g. the room code. */
  subtitle?: string;
  /** Online latency, shown next to the HUD when known. */
  rttMs?: number;
  /** Called once when you win. */
  onWin?: () => void;
  /** Adventure: go on to the next level. Offered after winning, instead of a restart. */
  onNext?: () => void;
  /** Shown under the result when there is no restart button (e.g. only the host can restart). */
  overHint?: string;
}

interface HudPlayer {
  id: number;
  name: string;
  alive: boolean;
}

interface Hud {
  players: HudPlayer[];
  mode: RenderFrame['mode'];
  secondsLeft: number | null;
  shrinking: boolean;
  lives: number;
  enemies: number;
  exitOpen: boolean;
  loadout: Loadout;
  over: boolean;
  winner: number | null;
  fps: number;
  level: QualityLevel;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** What the player carries, e.g. "💣2 🔥3 👟". */
function loadoutText(l: Loadout): string {
  return [`💣${l.maxBombs}`, `🔥${l.range}`, l.kick && '👟', l.throw && '🤾', l.remote && '📡'].filter(Boolean).join('  ');
}

function resultOf(hud: Hud, you: number): { title: string; won: boolean } {
  const won = hud.winner === you;
  if (hud.mode === 'adventure') return { title: won ? 'Bölüm geçildi! 🎉' : 'Canların bitti', won };
  if (won) return { title: 'Kazandın! 🎉', won };
  if (hud.winner === null) return { title: 'Berabere', won };
  return { title: `${hud.players.find((p) => p.id === hud.winner)?.name ?? 'Rakip'} kazandı`, won };
}

/** One running match: canvas, touch controls, HUD, sound/haptics and the result overlay. */
export function Match({ source, onExit, onRestart, restartLabel = 'Tekrar oyna', subtitle, rttMs, onWin, onNext, overHint }: Props) {
  useKeepAwake();
  const { settings, theme } = useSettings();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hud, setHud] = useState<Hud | null>(null);

  const handleEvents = useCallback(
    (events: GameEvent[], frame: RenderFrame) => {
      const you = frame.you;
      const me = frame.players[you];
      let exploded = false;
      for (const ev of events) {
        switch (ev.type) {
          case 'bombPlaced':
            sounds.play('place', ev.owner === you ? 0.9 : 0.5);
            if (ev.owner === you) haptics.light();
            break;
          case 'explosion': {
            if (exploded) break;
            exploded = true;
            const dist = me ? Math.hypot(me.x - (ev.x + 0.5), me.y - (ev.y + 0.5)) : 99;
            sounds.play('explosion', Math.max(0.3, Math.min(1, 1.1 - dist / 14)));
            if (dist < 4) haptics.medium();
            break;
          }
          case 'powerUpTaken':
            if (ev.playerId === you) {
              sounds.play('pickup');
              haptics.light();
            }
            break;
          case 'playerDied':
            sounds.play('death', ev.playerId === you ? 1 : 0.6);
            if (ev.playerId === you) haptics.heavy();
            break;
          case 'enemyDied':
            sounds.play('enemy');
            haptics.light();
            break;
          case 'exitOpened':
            sounds.play('exit');
            haptics.success();
            break;
          case 'shrinkStarted':
            sounds.play('alarm');
            haptics.medium();
            break;
          case 'wallFell':
            sounds.play('wall', 0.5);
            break;
          case 'gameOver':
            sounds.play(ev.winner === you ? 'win' : 'lose');
            if (ev.winner === you) {
              haptics.success();
              onWin?.();
            }
            break;
        }
      }
    },
    [onWin],
  );

  const handleFrame = useCallback((frame: RenderFrame, fps: number, level: QualityLevel) => {
    setHud({
      players: frame.players.map((p) => ({ id: p.id, name: p.name, alive: p.alive })),
      mode: frame.mode,
      secondsLeft: frame.secondsLeft,
      shrinking: frame.shrinking,
      lives: frame.lives,
      enemies: frame.enemies.length,
      exitOpen: frame.exit?.open ?? false,
      loadout: frame.loadout,
      over: frame.over,
      winner: frame.winner,
      fps,
      level,
    });
  }, []);

  const you = source.you;
  const result = hud?.over ? resultOf(hud, you) : null;
  const adventure = hud?.mode === 'adventure';
  const action = hud?.loadout.throw
    ? { icon: '🤾', color: POWERUP_COLORS.throw }
    : hud?.loadout.remote
      ? { icon: '📡', color: POWERUP_COLORS.remote }
      : null;
  const goal = !adventure
    ? null
    : hud.enemies > 0
      ? `👾 ${hud.enemies} düşman`
      : hud.exitOpen
        ? '🚪 Çıkış açık!'
        : '🚪 Çıkışı bul';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.ui.bg }]}>
      <View style={styles.hud}>
        <View style={styles.chips}>
          {adventure && <Text style={[styles.status, { color: theme.ui.text }]}>{'❤️'.repeat(hud.lives)}</Text>}
          {goal && <Text style={[styles.status, { color: theme.ui.text }]}>{goal}</Text>}
          {!adventure && hud?.players.map((p) => (
            <View key={p.id} style={[styles.chip, { backgroundColor: theme.ui.panel, opacity: p.alive ? 1 : 0.4 }]}>
              <View style={[styles.dot, { backgroundColor: theme.playerColors[p.id % theme.playerColors.length] }]} />
              <Text style={[styles.chipText, { color: theme.ui.text, textDecorationLine: p.alive ? 'none' : 'line-through' }]} numberOfLines={1}>
                {p.id === you ? 'Sen' : p.name}
              </Text>
            </View>
          ))}
        </View>
        {hud && hud.secondsLeft !== null && (
          <Text style={[styles.clock, { color: hud.shrinking || hud.secondsLeft <= 20 ? theme.ui.danger : theme.ui.text }]}>
            {clock(hud.secondsLeft)}
          </Text>
        )}
        <Pressable onPress={onExit} hitSlop={14} style={[styles.exit, { backgroundColor: theme.ui.panel }]}>
          <Text style={{ color: theme.ui.text, fontSize: 16, fontWeight: '800' }}>✕</Text>
        </Pressable>
      </View>
      <Text style={[styles.sub, { color: hud?.shrinking ? theme.ui.danger : theme.ui.muted }]}>
        {[
          hud?.shrinking ? '⚠️ Duvarlar düşüyor' : subtitle,
          hud && loadoutText(hud.loadout),
          rttMs ? `${Math.round(rttMs)} ms` : null,
          settings.showFps && hud ? `${Math.round(hud.fps)} fps · kalite ${hud.level}` : null,
        ]
          .filter(Boolean)
          .join('  ·  ')}
      </Text>

      <View style={styles.board} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {box.w > 0 && (
          <GameCanvas
            source={source}
            theme={theme}
            quality={settings.quality}
            width={box.w}
            height={box.h}
            onEvents={handleEvents}
            onFrame={handleFrame}
          />
        )}
      </View>

      <View style={styles.controlsSpace} />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchControls
          onDir={source.setDir.bind(source)}
          onBomb={source.pressBomb.bind(source)}
          action={action ? { ...action, onPress: source.pressAction.bind(source) } : undefined}
          accent={theme.ui.accent}
        />
      </View>

      {result && (
        <View style={styles.overlay}>
          <Text style={[styles.resultTitle, { color: result.won ? theme.ui.accent : theme.ui.text }]}>{result.title}</Text>
          {result.won && onNext ? (
            <Button label="Sonraki bölüm" onPress={onNext} />
          ) : onRestart ? (
            <Button label={restartLabel} onPress={onRestart} />
          ) : overHint ? (
            <Text style={{ color: theme.ui.muted, fontSize: 15 }}>{overHint}</Text>
          ) : null}
          <Button label="Menü" variant="secondary" onPress={onExit} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hud: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 8, zIndex: 5 },
  status: { fontSize: 15, fontWeight: '800', marginRight: 6 },
  clock: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, maxWidth: 110 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chipText: { fontSize: 12, fontWeight: '700' },
  exit: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sub: { textAlign: 'center', fontSize: 12, marginTop: 4 },
  board: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  controlsSpace: { height: 170 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000bb',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    zIndex: 10,
  },
  resultTitle: { fontSize: 34, fontWeight: '900', marginBottom: 12, textAlign: 'center', paddingHorizontal: 20 },
});
