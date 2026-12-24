import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { GameEvent, GameSource, RenderFrame } from '@bombarossa/game-core';
import { Confetti } from './Confetti';
import { ads } from './ads/ads';
import { GameCanvas } from './GameCanvas';
import { TouchControls } from './TouchControls';
import { haptics } from './haptics';
import { Coach, type CoachStep } from './match/Coach';
import { Hud, type HudState } from './match/Hud';
import { MissionCard, type Mission } from './match/MissionCard';
import { ResultCard, type Outcome } from './match/ResultCard';
import { CHEERS, Shout, messageDuration, powerUpMessage, type Message } from './match/Shout';
import { POWERUP_COLORS, type QualityLevel } from './render/theme';
import { useSettings } from './settings';
import { sounds } from './sound';
import { Button, Popup, T } from './ui';

interface Props {
  source: GameSource;
  onExit: () => void;
  /** Called by "play again". Omit to hide the button (e.g. waiting for the host online). */
  onRestart?: () => void;
  restartLabel?: string;
  /** Online matches keep running while the pause card is open. */
  online?: boolean;
  /** Short line in the HUD, e.g. the room code. */
  note?: string;
  /** Show the first-time lesson. */
  teach?: boolean;
  onTaught?: () => void;
  /** Called once when the match ends. */
  onOver?: (won: boolean) => void;
  /** Adventure: replaces the default result with stars and rewards. */
  outcome?: Outcome;
  /** Adventure: go on to the next level. Offered after winning, instead of a restart. */
  onNext?: () => void;
  /** Shown when there is no restart button (e.g. only the host can restart). */
  overHint?: string;
  /** Mission card shown before the clock starts. */
  intro?: Mission;
}

const pick = <V,>(list: V[]): V => list[Math.floor(Math.random() * list.length)];

function battleOutcome(hud: HudState, you: number): Outcome {
  if (hud.winner === you) return { title: 'Kazandın!', text: 'Sona sen kaldın. Süpersin!', won: true };
  if (hud.winner === null) return { title: 'Berabere!', text: 'Aynı anda patladınız. Bir daha?', won: false };
  const name = hud.players.find((p) => p.id === hud.winner)?.name ?? 'Rakibin';
  return { title: 'Güzel oyundu!', text: `Bu sefer ${name} kazandı. Rövanş ister misin?`, won: false };
}

/** One running match: canvas, touch controls, HUD, sound/haptics, first-time lesson and the result card. */
export function Match(props: Props) {
  useKeepAwake();
  const { source, onExit, onRestart, restartLabel = 'Bir daha', online, note, teach, onTaught, onOver, outcome, onNext, overHint, intro } = props;
  const { settings, theme, calm, update } = useSettings();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(false);
  const [briefing, setBriefing] = useState(!!intro);
  const [message, setMessage] = useState<Message | null>(null);
  const [lesson, setLesson] = useState<CoachStep | null>(teach ? 'move' : null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const messageKey = useRef(0);
  const chickTotal = useRef(intro?.chicks ?? 0);

  useEffect(() => {
    ads.prepare();
  }, []);

  const say = useCallback((m: Omit<Message, 'key'>) => setMessage({ ...m, key: ++messageKey.current }), []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), messageDuration(message));
    return () => clearTimeout(timer);
  }, [message]);

  const handleEvents = useCallback(
    (events: GameEvent[], frame: RenderFrame) => {
      const you = frame.you;
      const me = frame.players[you];
      const count = (type: GameEvent['type']) => events.filter((e) => e.type === type).length;
      let exploded = false;
      for (const ev of events) {
        switch (ev.type) {
          case 'bombPlaced':
            sounds.play('place', ev.owner === you ? 0.9 : 0.5);
            if (ev.owner === you) {
              haptics.light();
              setLesson((l) => (l === null ? l : 'run'));
            }
            break;
          case 'explosion': {
            if (exploded) break;
            exploded = true;
            const dist = me ? Math.hypot(me.x - (ev.x + 0.5), me.y - (ev.y + 0.5)) : 99;
            sounds.play('explosion', Math.max(0.3, Math.min(1, 1.1 - dist / 14)));
            if (dist < 4) haptics.medium();
            setLesson((l) => {
              if (l !== 'run') return l;
              onTaught?.();
              say({ text: 'Harika! Şimdi hepsini yakala, kapıyı bul!', icon: 'door', color: '#43a35f' });
              return null;
            });
            break;
          }
          case 'powerUpTaken':
            if (ev.playerId === you) {
              sounds.play('pickup');
              haptics.light();
              say(powerUpMessage(ev.kind, 0));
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
            if (frame.goal === 'rescue') say({ text: 'Hepsi burada! Yuvaya götür!', icon: 'chick' });
            else say({ text: 'Kapı açıldı, içine koş!', icon: 'door', color: '#43a35f' });
            break;
          case 'chickFound':
            sounds.play('peep');
            haptics.light();
            if (ev.found < ev.total) say({ text: ev.total - ev.found === 1 ? 'Cik! Bir tane kaldı.' : `Cik cik! ${ev.total - ev.found} tane kaldı.` });
            break;
          case 'enemyArrived':
            sounds.play('boing', 0.5);
            break;
          case 'bossLanded':
            sounds.play('thud');
            haptics.medium();
            break;
          case 'bossHit':
            sounds.play('snip');
            haptics.success();
            say({ text: ev.left === 0 ? 'Ohh, söndü!' : ev.left === 1 ? 'Son parça!' : 'Fitil kısaldı!' });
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
            if (ev.winner === you) haptics.success();
            ads.matchFinished();
            onOver?.(ev.winner === you);
            break;
        }
      }
      if (frame.mode === 'adventure') {
        const foes = count('enemyDied');
        const quiet = count('exitOpened') + count('chickFound') + count('bossHit') > 0;
        if (quiet) return;
        if (foes > 0) say({ text: pick(foes > 1 ? CHEERS.foes : CHEERS.foe) });
        else if (count('blockDestroyed') >= 3 && count('powerUpTaken') === 0) say({ text: pick(CHEERS.crates) });
      }
    },
    [onOver, onTaught, say],
  );

  const handleFrame = useCallback((frame: RenderFrame, fps: number, level: QualityLevel) => {
    const me = frame.players[frame.you];
    start.current ??= { x: me.x, y: me.y };
    const walked = Math.abs(me.x - start.current.x) + Math.abs(me.y - start.current.y) > 0.9;
    if (walked) setLesson((l) => (l === 'move' ? 'bomb' : l));
    setHud({
      players: frame.players.map(({ id, name, hat, alive }) => ({ id, name, hat, alive })),
      mode: frame.mode,
      secondsLeft: frame.secondsLeft,
      shrinking: frame.shrinking,
      lives: frame.lives,
      foes: frame.enemies.map((e) => e.kind),
      goal: frame.goal,
      chicks: { found: frame.chicks.filter((c) => c.following).length, total: chickTotal.current },
      fuse: frame.boss?.fuse ?? null,
      exitOpen: frame.exit?.open ?? false,
      loadout: frame.loadout,
      over: frame.over,
      winner: frame.winner,
      fps,
      level,
    });
  }, []);

  const result = hud?.over ? (outcome ?? (hud.mode === 'adventure' ? null : battleOutcome(hud, source.you))) : null;
  // With both abilities the button shows what it would do right now.
  const { loadout } = hud ?? {};
  const throws = loadout?.throw && (loadout.bombAtHand || !loadout.remote);
  const action = throws
    ? ({ icon: 'throw', color: POWERUP_COLORS.throw } as const)
    : loadout?.remote
      ? ({ icon: 'remote', color: POWERUP_COLORS.remote } as const)
      : null;
  // The only place for a full-screen ad: after the result, on the way out. Never after a lost
  // level (straight back in), and never before an online rematch (the others are waiting).
  const adAllowed = hud?.mode !== 'adventure' || result?.won;
  const goOn = (go: () => void) => () => {
    if (adAllowed && !online) ads.show().then(go);
    else go();
  };
  const goHome = () => {
    onExit();
    if (adAllowed) ads.show();
  };
  const main =
    result?.won && onNext
      ? ({ label: 'Devam', icon: 'next', onPress: goOn(onNext) } as const)
      : onRestart
        ? ({ label: restartLabel, icon: 'again', onPress: goOn(onRestart) } as const)
        : undefined;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.ui.play }]}>
      <Hud hud={hud} you={source.you} note={note} onPause={() => setPaused(true)} />
      {settings.showFps && hud && (
        <T size={13} center color={theme.ui.playText}>{`${Math.round(hud.fps)} fps, kalite ${hud.level}`}</T>
      )}

      <View style={styles.board} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {box.w > 0 && (
          <GameCanvas
            source={source}
            theme={theme}
            quality={settings.quality}
            width={box.w}
            height={box.h}
            paused={briefing || (paused && !online)}
            calm={calm}
            onEvents={handleEvents}
            onFrame={handleFrame}
          />
        )}
        <Shout message={message} />
      </View>

      <View style={styles.controlsSpace} />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchControls
          onDir={source.setDir.bind(source)}
          onBomb={source.pressBomb.bind(source)}
          action={action ? { ...action, onPress: source.pressAction.bind(source) } : undefined}
        />
      </View>
      {briefing && intro && <MissionCard mission={intro} onStart={() => setBriefing(false)} />}
      {lesson && !briefing && !hud?.over && <Coach step={lesson} />}

      {paused && !result && (
        <Popup>
          <T bold size={30} center color={theme.ui.panelText}>
            {online ? 'Oyun sürüyor' : 'Mola!'}
          </T>
          <Button variant="primary" icon="play" label="Devam" onPress={() => setPaused(false)} />
          {!online && onRestart && <Button icon="again" label="Baştan başla" onPress={onRestart} />}
          <Button variant="plain" icon="home" label="Çık" onPress={onExit} />
        </Popup>
      )}
      {result && (
        <>
          <ResultCard outcome={main || !overHint ? result : { ...result, text: overHint }} main={main} onWear={(hat) => update({ hat })} onHome={goHome} />
          {result.won && <Confetti />}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  board: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  controlsSpace: { height: 172 },
});
