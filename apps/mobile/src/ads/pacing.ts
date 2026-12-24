/** Quiet time after opening the app and after every full-screen ad. */
export const MIN_GAP_MS = 4 * 60_000;
/** Matches that must have been finished since the last ad. */
export const MIN_MATCHES = 2;

/** Decides when a full-screen ad is acceptable. Rare on purpose: the players are children. */
export class AdPacing {
  private finished = 0;
  private quietSince: number;

  constructor(now: number) {
    this.quietSince = now;
  }

  matchFinished(): void {
    this.finished++;
  }

  adShown(now: number): void {
    this.finished = 0;
    this.quietSince = now;
  }

  isDue(now: number): boolean {
    return this.finished >= MIN_MATCHES && now - this.quietSince >= MIN_GAP_MS;
  }
}
