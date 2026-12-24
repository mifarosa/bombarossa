import type { BotSkill } from './bot';
import { Dir } from './types';
import { Snapshot } from './snapshot';

export const MAX_NAME_LENGTH = 12;
export const CODE_LENGTH = 4;

/** Messages sent by clients. */
export type ClientMessage =
  | { t: 'quick'; name: string; hat?: number }
  | { t: 'create'; name: string; hat?: number }
  | { t: 'join'; code: string; name: string; hat?: number }
  | { t: 'bots'; on: boolean; skill?: BotSkill }
  | { t: 'start' }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'rejoin'; token: string }
  | { t: 'input'; seq: number; dir: Dir | null; bomb: boolean; action?: boolean }
  | { t: 'ping'; c: number };

export interface LobbyPlayer {
  name: string;
  hat: number;
  connected: boolean;
}

export type ErrorCode =
  | 'no_room'
  | 'room_full'
  | 'started'
  | 'need_players'
  | 'not_host'
  | 'bad_token'
  | 'rate_limited'
  | 'busy';

export interface PlayerInfo {
  name: string;
  hat: number;
  bot: boolean;
}

/** Messages sent by the server. */
export type ServerMessage =
  | {
      t: 'lobby';
      code: string;
      quick: boolean;
      you: number;
      host: boolean;
      token: string;
      players: LobbyPlayer[];
      bots: boolean;
      skill: BotSkill;
      max: number;
      /** Quick match only: ms until the match starts anyway. */
      startsInMs: number | null;
    }
  | {
      t: 'start';
      you: number;
      token: string;
      code: string;
      width: number;
      height: number;
      tiles: number[];
      players: PlayerInfo[];
      snap: Snapshot;
    }
  | ({ t: 'snap' } & Snapshot)
  | { t: 'error'; code: ErrorCode; message: string }
  | { t: 'pong'; c: number };
