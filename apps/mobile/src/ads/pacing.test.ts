import { describe, expect, it } from 'vitest';
import { AdPacing, MIN_GAP_MS, MIN_MATCHES } from './pacing';

const play = (pacing: AdPacing, matches: number) => {
  for (let i = 0; i < matches; i++) pacing.matchFinished();
};

describe('AdPacing', () => {
  it('stays quiet after the app was opened, however many matches are played', () => {
    const pacing = new AdPacing(0);
    expect(pacing.isDue(0)).toBe(false);
    play(pacing, 20);
    expect(pacing.isDue(MIN_GAP_MS - 1)).toBe(false);
    expect(pacing.isDue(MIN_GAP_MS)).toBe(true);
  });

  it('needs finished matches, not just time', () => {
    const pacing = new AdPacing(0);
    play(pacing, MIN_MATCHES - 1);
    expect(pacing.isDue(MIN_GAP_MS * 10)).toBe(false);
    play(pacing, 1);
    expect(pacing.isDue(MIN_GAP_MS * 10)).toBe(true);
  });

  it('starts over after an ad', () => {
    const pacing = new AdPacing(0);
    play(pacing, 5);
    pacing.adShown(MIN_GAP_MS);
    expect(pacing.isDue(MIN_GAP_MS * 5)).toBe(false);
    play(pacing, MIN_MATCHES);
    expect(pacing.isDue(MIN_GAP_MS * 2 - 1)).toBe(false);
    expect(pacing.isDue(MIN_GAP_MS * 2)).toBe(true);
  });
});
