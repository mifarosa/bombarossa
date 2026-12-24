import type { Dir, EnemyKind, PowerUpKind, RenderBoss, RenderFrame } from '@bombarossa/game-core';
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

/** Interface colours. Everything clickable has a thick `ink` outline. */
export interface ThemeUi {
  /** Menu background, a shade for its floor and patterns, and text on it. */
  bg: string;
  bgDeep: string;
  text: string;
  ink: string;
  panel: string;
  panelText: string;
  muted: string;
  primary: string;
  primaryText: string;
  secondary: string;
  secondaryText: string;
  star: string;
  heart: string;
  /** Calmer background behind the board. */
  play: string;
  playText: string;
}

export interface HeroLook {
  color: string;
  hat: number;
  facing: Dir;
  moving: boolean;
  /** Big smile, for menus and winning. */
  happy?: boolean;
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
  /** Single characters for menus. (x, y) is the centre in cells. */
  drawHero(p: Painter, look: HeroLook, x: number, y: number, t: number, o: DrawOptions): void;
  /** Gümbür, about three cells wide. `asleep` is for the map, before he is reached. */
  drawBoss(p: Painter, boss: RenderBoss, t: number, o: DrawOptions, asleep?: boolean): void;
  drawFoe(p: Painter, kind: EnemyKind, x: number, y: number, t: number, o: DrawOptions): void;
}
