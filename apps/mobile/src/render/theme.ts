import type { EnemyKind, PowerUpKind, RenderFrame } from '@bombarossa/game-core';
import type { Painter } from './painter';

export type ThemeId = 'cartoon' | 'classic';
/** 0 = low (flat, no effects), 1 = medium, 2 = high. */
export type QualityLevel = 0 | 1 | 2;

/** Shared by both themes and the particle effects so a power-up is recognisable everywhere. */
export const POWERUP_COLORS: Record<PowerUpKind, string> = {
  bomb: '#3b82f6',
  range: '#ef4444',
  speed: '#f5b301',
  kick: '#22a55e',
  throw: '#a855f7',
  remote: '#0fb5c9',
};

export const ENEMY_COLORS: Record<EnemyKind, string> = {
  wander: '#ffb347',
  hunter: '#f0506e',
  seeper: '#2fc4b2',
};

export interface DrawOptions {
  /** Cell size in px. */
  cell: number;
  quality: QualityLevel;
}

export interface ThemeUi {
  bg: string;
  panel: string;
  panelBorder: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  danger: string;
}

export interface Theme {
  id: ThemeId;
  label: string;
  ui: ThemeUi;
  playerColors: string[];
  particleShape: 'round' | 'square';
  /** Floor, walls and blocks: only redrawn when blocks break. */
  drawStatic(p: Painter, frame: RenderFrame, o: DrawOptions): void;
  /** Power-ups, bombs, flames, players. Drawn every frame. */
  drawDynamic(p: Painter, frame: RenderFrame, o: DrawOptions): void;
}
