import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  ADVENTURE_LIVES,
  LEVELS,
  LocalGame,
  hatsUnlocked,
  starsFor,
  startingCarry,
  withHelp,
  type Carry,
  type JoinMode,
} from '@bombarossa/game-core';
import { Match } from './src/Match';
import type { Outcome } from './src/match/ResultCard';
import { BotSetup } from './src/screens/BotSetup';
import { Hats } from './src/screens/Hats';
import { LevelMap } from './src/screens/LevelMap';
import { Menu } from './src/screens/Menu';
import { OnlineEntry, OnlineSession } from './src/screens/Online';
import { GrownUpsScreen, SettingsScreen } from './src/screens/SettingsScreens';
import { SettingsProvider, useSettings } from './src/settings';
import { music, sounds } from './src/sound';
import { Hero } from './src/Sprite';
import { Button, FONTS, Popup, T } from './src/ui';

type PlainScreen = 'menu' | 'map' | 'botSetup' | 'friends' | 'hats' | 'settings' | 'grownUps';
type Route =
  | { name: PlainScreen }
  | { name: 'adventure'; level: number; carry?: Carry; round: number }
  | { name: 'bots'; bots: number; round: number }
  | { name: 'online'; mode: JoinMode };

/** Where the Android back button leads; everything else goes to the menu. */
const PARENT: Partial<Record<Route['name'], Route>> = {
  online: { name: 'friends' },
  adventure: { name: 'map' },
  bots: { name: 'botSetup' },
  grownUps: { name: 'settings' },
};
const MATCHES: Array<Route['name']> = ['adventure', 'bots', 'online'];

function BotMatch({ bots, onExit, onRestart }: { bots: number; onExit: () => void; onRestart: () => void }) {
  const { settings } = useSettings();
  const [game] = useState(() => new LocalGame({ bots, skill: settings.botSkill, playerName: settings.name, hat: settings.hat }));
  return <Match source={game} onExit={onExit} onRestart={onRestart} />;
}

interface AdventureProps {
  level: number;
  carry?: Carry;
  onExit: () => void;
  onRestart: () => void;
  onNext: (carry: Carry) => void;
}

function AdventureMatch({ level, carry, onExit, onRestart, onNext }: AdventureProps) {
  const { settings, update } = useSettings();
  const [game] = useState(
    () =>
      new LocalGame({
        adventure: { level, carry: withHelp(carry ?? startingCarry(level), settings.fails[level] ?? 0) },
        playerName: settings.name,
        hat: settings.hat,
      }),
  );
  const [livesAtStart] = useState(game.state.lives);
  const [outcome, setOutcome] = useState<Outcome>();
  const isLast = level === LEVELS.length - 1;

  const handleOver = useCallback(
    (won: boolean) => {
      const put = (list: number[], value: number) => Array.from({ length: LEVELS.length }, (_, i) => (i === level ? value : (list[i] ?? 0)));
      if (!won) {
        update({ fails: put(settings.fails, (settings.fails[level] ?? 0) + 1) });
        setOutcome({ title: 'Az kaldı!', text: 'Olsun, herkes patlar. Bu sefer biraz daha güçlü başlıyorsun.', won });
        return;
      }
      const card = starsFor(game.state, level, livesAtStart);
      const stars = put(settings.stars, Math.max(settings.stars[level] ?? 0, card.total));
      const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
      const hatsBefore = hatsUnlocked(total(settings.stars));
      const hatsNow = hatsUnlocked(total(stars));
      update({ stars, fails: put(settings.fails, 0), unlockedLevel: Math.min(LEVELS.length - 1, Math.max(settings.unlockedLevel, level + 1)) });
      setOutcome({
        title: isLast ? 'Dev bombayı söndürdün!' : 'Başardın!',
        won,
        stars: card,
        newHat: hatsNow > hatsBefore ? hatsNow - 1 : undefined,
      });
    },
    [game, isLast, level, livesAtStart, settings, update],
  );
  const markTaught = useCallback(() => update({ tutorialDone: true }), [update]);

  return (
    <Match
      source={game}
      outcome={outcome}
      teach={level === 0 && !settings.tutorialDone}
      onTaught={markTaught}
      onOver={handleOver}
      onExit={onExit}
      onRestart={onRestart}
      onNext={isLast ? undefined : () => onNext({ ...game.carry, lives: ADVENTURE_LIVES })}
    />
  );
}

/** After a long stretch of play, a friendly nudge to rest. Never in the middle of a match. */
function BreakReminder({ inMatch }: { inMatch: boolean }) {
  const { settings, theme } = useSettings();
  const since = useRef(Date.now());
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (inMatch || settings.breakMinutes === 0) return;
    if (Date.now() - since.current >= settings.breakMinutes * 60_000) setDue(true);
  }, [inMatch, settings.breakMinutes]);
  if (!due) return null;
  return (
    <Popup>
      <Hero size={110} hat={settings.hat} happy animate style={{ alignSelf: 'center' }} />
      <T bold size={28} center color={theme.ui.panelText}>
        Biraz dinlenelim mi?
      </T>
      <T center color={theme.ui.panelText}>
        Su iç, pencereden uzağa bak, üç kere zıpla. Bombalar seni bekler!
      </T>
      <Button
        variant="primary"
        icon="heart"
        label="Tamam"
        onPress={() => {
          since.current = Date.now();
          setDue(false);
        }}
      />
    </Popup>
  );
}

function Root() {
  const { loaded, theme } = useSettings();
  const [fontsLoaded, fontError] = useFonts(FONTS);
  const [route, setRoute] = useState<Route>({ name: 'menu' });
  const inMatch = MATCHES.includes(route.name);

  useEffect(() => {
    sounds.init();
  }, []);
  useEffect(() => {
    music.play(inMatch ? 'play' : 'menu');
  }, [inMatch]);

  const go = useCallback((name: PlainScreen) => setRoute({ name }), []);

  // Android back button: step back instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route.name === 'menu') return false;
      setRoute(PARENT[route.name] ?? { name: 'menu' });
      return true;
    });
    return () => sub.remove();
  }, [route]);

  // A missing font is no reason to keep a child waiting: go on with the system font.
  if (!loaded || (!fontsLoaded && !fontError)) return <View style={{ flex: 1, backgroundColor: '#ffc93c' }} />;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={!inMatch && theme.id === 'cartoon' ? 'dark' : 'light'} />
      {route.name === 'menu' && (
        <Menu onPlay={() => go('map')} onBots={() => go('botSetup')} onFriends={() => go('friends')} onHats={() => go('hats')} onSettings={() => go('settings')} />
      )}
      {route.name === 'map' && <LevelMap onBack={() => go('menu')} onStart={(level) => setRoute({ name: 'adventure', level, round: 0 })} />}
      {route.name === 'adventure' && (
        <AdventureMatch
          key={`${route.level}-${route.round}`}
          level={route.level}
          carry={route.carry}
          onExit={() => go('map')}
          // A retry keeps the power-ups you arrived with.
          onRestart={() => setRoute({ ...route, round: route.round + 1 })}
          onNext={(carry) => setRoute({ name: 'adventure', level: route.level + 1, carry, round: 0 })}
        />
      )}
      {route.name === 'botSetup' && <BotSetup onBack={() => go('menu')} onStart={(bots) => setRoute({ name: 'bots', bots, round: 0 })} />}
      {route.name === 'bots' && (
        <BotMatch key={route.round} bots={route.bots} onExit={() => go('botSetup')} onRestart={() => setRoute({ ...route, round: route.round + 1 })} />
      )}
      {route.name === 'friends' && <OnlineEntry onBack={() => go('menu')} onJoin={(mode) => setRoute({ name: 'online', mode })} />}
      {route.name === 'online' && <OnlineSession mode={route.mode} onExit={() => go('friends')} />}
      {route.name === 'hats' && <Hats onBack={() => go('menu')} />}
      {route.name === 'settings' && <SettingsScreen onBack={() => go('menu')} onGrownUps={() => go('grownUps')} />}
      {route.name === 'grownUps' && <GrownUpsScreen onBack={() => go('settings')} />}
      <BreakReminder inMatch={inMatch} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <Root />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
