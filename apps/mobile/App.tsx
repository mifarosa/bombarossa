import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ADVENTURE_LIVES, LEVELS, LocalGame, type Carry, type JoinMode } from '@bombarossa/game-core';
import { Match } from './src/Match';
import { OnlineEntry, OnlineSession } from './src/online';
import { LevelSelect, Menu, SettingsScreen, SoloSetup } from './src/screens';
import { SettingsProvider, useSettings } from './src/settings';
import { sounds } from './src/sound';
import { Screen } from './src/ui';

type Route =
  | { name: 'menu' }
  | { name: 'soloSetup' }
  | { name: 'solo'; bots: number; round: number }
  | { name: 'levelSelect' }
  | { name: 'adventure'; level: number; carry?: Carry; round: number }
  | { name: 'onlineEntry' }
  | { name: 'online'; mode: JoinMode }
  | { name: 'settings' };

/** Where the Android back button leads; everything else goes to the menu. */
const PARENT: Partial<Record<Route['name'], Route>> = {
  online: { name: 'onlineEntry' },
  adventure: { name: 'levelSelect' },
};

function SoloMatch({ bots, onExit, onRestart }: { bots: number; onExit: () => void; onRestart: () => void }) {
  const { settings } = useSettings();
  const [game] = useState(() => new LocalGame({ bots, skill: settings.botSkill, playerName: settings.name.trim() || 'Sen' }));
  return <Match source={game} onExit={onExit} onRestart={bots > 0 ? onRestart : undefined} subtitle={bots === 0 ? 'Antrenman' : undefined} />;
}

interface AdventureProps {
  level: number;
  carry?: Carry;
  onExit: () => void;
  onRestart: () => void;
  onWin: () => void;
  onNext: (carry: Carry) => void;
}

function AdventureMatch({ level, carry, onExit, onRestart, onWin, onNext }: AdventureProps) {
  const { settings } = useSettings();
  const [game] = useState(() => new LocalGame({ adventure: { level, carry }, playerName: settings.name.trim() || 'Sen' }));
  const isLast = level === LEVELS.length - 1;
  return (
    <Match
      source={game}
      onExit={onExit}
      onRestart={onRestart}
      onWin={onWin}
      // Clearing a level gives one life back.
      onNext={isLast ? undefined : () => onNext({ ...game.carry, lives: Math.min(ADVENTURE_LIVES, game.carry.lives + 1) })}
      subtitle={`Bölüm ${level + 1}: ${LEVELS[level].name}`}
    />
  );
}

function Root() {
  const { loaded, settings, update } = useSettings();
  const [route, setRoute] = useState<Route>({ name: 'menu' });

  useEffect(() => {
    sounds.init();
  }, []);

  const goMenu = useCallback(() => setRoute({ name: 'menu' }), []);

  // Android back button: step back instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route.name === 'menu') return false;
      setRoute(PARENT[route.name] ?? { name: 'menu' });
      return true;
    });
    return () => sub.remove();
  }, [route]);

  if (!loaded) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color="white" />
        </View>
      </Screen>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      {route.name === 'menu' && (
        <Menu
          onAdventure={() => setRoute({ name: 'levelSelect' })}
          onSolo={() => setRoute({ name: 'soloSetup' })}
          onOnline={() => setRoute({ name: 'onlineEntry' })}
          onSettings={() => setRoute({ name: 'settings' })}
        />
      )}
      {route.name === 'soloSetup' && <SoloSetup onBack={goMenu} onStart={(bots) => setRoute({ name: 'solo', bots, round: 0 })} />}
      {route.name === 'solo' && (
        <SoloMatch
          key={route.round}
          bots={route.bots}
          onExit={goMenu}
          onRestart={() => setRoute({ name: 'solo', bots: route.bots, round: route.round + 1 })}
        />
      )}
      {route.name === 'levelSelect' && (
        <LevelSelect onBack={goMenu} onStart={(level) => setRoute({ name: 'adventure', level, round: 0 })} />
      )}
      {route.name === 'adventure' && (
        <AdventureMatch
          key={`${route.level}-${route.round}`}
          level={route.level}
          carry={route.carry}
          onExit={() => setRoute({ name: 'levelSelect' })}
          // A retry keeps the power-ups you arrived with but starts with full lives.
          onRestart={() =>
            setRoute({
              ...route,
              carry: route.carry && { ...route.carry, lives: ADVENTURE_LIVES },
              round: route.round + 1,
            })
          }
          onWin={() =>
            update({ unlockedLevel: Math.min(LEVELS.length - 1, Math.max(settings.unlockedLevel, route.level + 1)) })
          }
          onNext={(carry) => setRoute({ name: 'adventure', level: route.level + 1, carry, round: 0 })}
        />
      )}
      {route.name === 'onlineEntry' && (
        <OnlineEntry onBack={goMenu} onJoin={(mode) => setRoute({ name: 'online', mode })} onSettings={() => setRoute({ name: 'settings' })} />
      )}
      {route.name === 'online' && <OnlineSession mode={route.mode} onExit={() => setRoute({ name: 'onlineEntry' })} />}
      {route.name === 'settings' && <SettingsScreen onBack={goMenu} />}
    </>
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
