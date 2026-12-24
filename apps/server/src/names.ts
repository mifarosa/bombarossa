import { CODE_LENGTH, HATS, isNickname, randomNickname } from '@bombarossa/game-core';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O (look like 1 and 0)

/** Only listed nicknames reach other players; anything else is replaced by a random one. */
export function safeName(raw: unknown): string {
  return isNickname(raw) ? raw : randomNickname();
}

export function safeHat(raw: unknown): number {
  return Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) < HATS.length ? (raw as number) : 0;
}

/** Returns the normalised room code or null if it is not a valid code. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

export function randomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return s;
}
