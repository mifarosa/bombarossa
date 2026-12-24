import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  CATCH_BONUS,
  LEVELS,
  LocalGame,
  bestCarry,
  hatsUnlocked,
  starsFor,
  startingCarry,
  withHelp,
  type Carry,
  type JoinMode,
} from '@bombarossa/game-core';
import { AdBanner } from './src/ads/AdBanner';
import { Match } from './src/Match';
import { missionOf } from './src/match/MissionCard';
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
  | { name: 'adventure'; level: number; round: number }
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
/** Not on the menu that opens first, not near typing, not in the settings. */
const WITH_BANNER: Array<Route['name']> = ['map', 'botSetup', 'hats'];

function BotMatch({ bots, onExit, onRestart }: { bots: number; onExit: () => void; onRestart: () => void }) {
  const { settings } = useSettings();
  const [game] = useState(() => new LocalGame({ bots, skill: settings.botSkill, playerName: settings.name, hat: settings.hat }));
  return <Match source={game} onExit={onExit} onRestart={onRestart} />;
}

/** Never less than what the level needs, never less than what was already collected. */
const powersFor = (level: number, collected: Carry | null) =>
  collected ? bestCarry(startingCarry(level), collected) : startingCarry(level);

interface AdventureProps {
  level: number;
  onExit: () => void;
  onRestart: () => void;
  onNext: () => void;
}

function AdventureMatch({ level, onExit, onRestart, onNext }: AdventureProps) {
  const { settings, update } = useSettings();
  const [game] = useState(
    () =>
      new LocalGame({
        adventure: { level, carry: withHelp(powersFor(level, settings.powers), settings.fails[level] ?? 0) },
        playerName: settings.name,
        hat: settings.hat,
      }),
  );
  const [livesAtStart] = useState(game.state.lives);
  const [outcome, setOutcome] = useState<Outcome>();
  const [intro] = useState(() => missionOf(level));
  const isLast = level === LEVELS.length - 1;

  const handleOver = useCallback(
    (won: boolean) => {
      const put = (list: number[], value: number) => Array.from({ length: LEVELS.length }, (_, i) => (i === level ? value : (list[i] ?? 0)));
      if (!won) {
        update({ fails: put(settings.fails, (settings.fails[level] ?? 0) + 1) });
        setOutcome({ title: 'Az kaldı!', text: 'Olsun, herkes patlar. Bu sefer biraz daha güçlü başlıyorsun.', won });
        return;
      }
      const card = starsFor(game.state, livesAtStart);
      const stars = put(settings.stars, Math.max(settings.stars[level] ?? 0, card.total));
      const hadHats = hatsUnlocked(settings.stars);
      const newHats = hatsUnlocked(stars).filter((hat) => !hadHats.includes(hat));
      update({
        powers: powersFor(0, settings.powers ? bestCarry(settings.powers, game.carry) : game.carry),
        stars, fails: put(settings.fails, 0), unlockedLevel: Math.min(LEVELS.length - 1, Math.max(settings.unlockedLevel, level + 1)),
      });
      setOutcome({
        title: isLast ? 'Gümbür rahatladı!' : 'Başardın!',
        text: isLast ? 'Fitili söndü, artık arkadaşın. Macerayı bitirdin!' : undefined,
        bonusText: game.state.goal === 'survive' ? `${CATCH_BONUS} tane yakaladın` : undefined,
        won,
        stars: card,
        newHat: newHats[newHats.length - 1],
      });
    },
    [game, isLast, level, livesAtStart, settings, update],
  );
  const markTaught = useCallback(() => update({ tutorialDone: true }), [update]);

  return (
    <Match
      source={game}
      outcome={outcome}
      intro={intro}
      teach={level === 0 && !settings.tutorialDone}
      onTaught={markTaught}
      onOver={handleOver}
      onExit={onExit}
      onRestart={onRestart}
      onNext={isLast ? undefined : onNext}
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
  const isBoss = route.name === 'adventure' && LEVELS[route.level].goal === 'boss';
  const track = isBoss ? 'boss' : inMatch ? 'play' : 'menu';

  useEffect(() => {
    sounds.init();
  }, []);
  useEffect(() => {
    music.play(track);
  }, [track]);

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
      {/* Its own provider: above a banner, the screens don't need room for the home bar. */}
      <SafeAreaProvider style={{ flex: 1 }}>
        {route.name === 'menu' && (
          <Menu onPlay={() => go('map')} onBots={() => go('botSetup')} onFriends={() => go('friends')} onHats={() => go('hats')} onSettings={() => go('settings')} />
        )}
        {route.name === 'map' && <LevelMap onBack={() => go('menu')} onStart={(level) => setRoute({ name: 'adventure', level, round: 0 })} />}
        {route.name === 'adventure' && (
          <AdventureMatch
            key={`${route.level}-${route.round}`}
            level={route.level}
            onExit={() => go('map')}
            onRestart={() => setRoute({ ...route, round: route.round + 1 })}
            onNext={() => setRoute({ name: 'adventure', level: route.level + 1, round: 0 })}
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
      </SafeAreaProvider>
      {WITH_BANNER.includes(route.name) && <AdBanner />}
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
