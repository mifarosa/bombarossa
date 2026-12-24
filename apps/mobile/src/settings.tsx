import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { isNickname, randomNickname, type BotSkill, type Carry } from '@bombarossa/game-core';
import { DEFAULT_SERVER_URL } from './config';
import { haptics } from './haptics';
import { cartoonTheme } from './render/cartoon';
import { classicTheme } from './render/classic';
import type { Theme, ThemeId } from './render/theme';
import { music, sounds } from './sound';

export type QualitySetting = 'auto' | 'high' | 'low';

export interface Settings {
  /** One of NICKNAMES; never typed in. */
  name: string;
  /** Index into HATS. */
  hat: number;
  theme: ThemeId;
  sound: boolean;
  music: boolean;
  haptics: boolean;
  quality: QualitySetting;
  showFps: boolean;
  serverUrl: string;
  botSkill: BotSkill;
  /** Highest adventure level that may be started (0-based). */
  unlockedLevel: number;
  /** Best stars and failed tries since the last win, per adventure level. */
  stars: number[];
  fails: number[];
  tutorialDone: boolean;
  /** Best power-ups collected so far; they stay with the player on every level. */
  powers: Carry | null;
  /** Grown-ups' section: online play, and a friendly break reminder (0 = off). */
  onlineAllowed: boolean;
  breakMinutes: number;
}

const DEFAULTS: Settings = {
  name: '',
  hat: 0,
  theme: 'cartoon',
  sound: true,
  music: true,
  haptics: true,
  quality: 'auto',
  showFps: false,
  serverUrl: DEFAULT_SERVER_URL,
  botSkill: 'easy',
  unlockedLevel: 0,
  stars: [],
  fails: [],
  tutorialDone: false,
  powers: null,
  onlineAllowed: true,
  breakMinutes: 20,
};

const KEY = 'bombarossa.settings.v1';
export const THEMES: Record<ThemeId, Theme> = { cartoon: cartoonTheme, classic: classicTheme };

interface Ctx {
  settings: Settings;
  loaded: boolean;
  theme: Theme;
  /** All stars collected in the adventure. */
  starCount: number;
  /** The phone asks for less movement: no shaking, confetti or idle animation. */
  calm: boolean;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [calm, setCalm] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
        setSettings({
          ...DEFAULTS,
          ...saved,
          serverUrl: saved.serverUrl || DEFAULTS.serverUrl,
          name: isNickname(saved.name) ? saved.name : randomNickname(),
        });
      })
      .catch(() => setSettings({ ...DEFAULTS, name: randomNickname() }))
      .finally(() => setLoaded(true));
    AccessibilityInfo.isReduceMotionEnabled().then(setCalm, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setCalm);
    return () => sub.remove();
  }, []);

  // Keep the singletons in sync with the settings.
  useEffect(() => {
    sounds.enabled = settings.sound;
    haptics.enabled = settings.haptics;
  }, [settings.sound, settings.haptics]);
  useEffect(() => {
    if (loaded) music.setEnabled(settings.music);
  }, [loaded, settings.music]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      settings,
      loaded,
      calm,
      theme: THEMES[settings.theme] ?? cartoonTheme,
      starCount: settings.stars.reduce((a, b) => a + (b ?? 0), 0),
      update,
    }),
    [settings, loaded, calm, update],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
