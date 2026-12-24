import { Platform } from 'react-native';
import mobileAds, { AdEventType, AgeRestrictedTreatment, InterstitialAd, MaxAdContentRating, TestIds } from 'react-native-google-mobile-ads';
import config from '../../ads.json';
import { music } from '../sound';
import { AdPacing } from './pacing';

const unit = Platform.OS === 'ios' ? config.ios : config.android;
export const BANNER_ID = config.useTestAds ? TestIds.BANNER : unit.banner;
const INTERSTITIAL_ID = config.useTestAds ? TestIds.INTERSTITIAL : unit.interstitial;

/** Every request says the same thing: no personal ads. */
export const REQUEST = { requestNonPersonalizedAdsOnly: true };

/** A loaded ad goes stale after an hour. */
const MAX_AGE_MS = 55 * 60_000;
/** If the ad hasn't opened by then, the game goes on without it. */
const OPEN_TIMEOUT_MS = 3000;

/** Full-screen ads between matches. Without a connection or an ad the game simply goes on. */
class Ads {
  private pacing = new AdPacing(Date.now());
  private ready: Promise<boolean> | null = null;
  private next: { ad: InterstitialAd; since: number } | null = null;
  private showing: Promise<void> | null = null;

  /** Resolves to whether ads can be requested. The child settings always come before the first request. */
  init(): Promise<boolean> {
    this.ready ??= this.start().catch(() => false);
    return this.ready;
  }

  private async start(): Promise<boolean> {
    if (!unit.enabled) return false;
    await mobileAds().setRequestConfiguration({
      ageRestrictedTreatment: AgeRestrictedTreatment.CHILD,
      maxAdContentRating: MaxAdContentRating.G,
      publisherPrivacyPersonalizationState: 'disabled',
    });
    await mobileAds().initialize();
    return true;
  }

  /** Call when a match starts, so an ad has time to load while the child plays. */
  async prepare(): Promise<void> {
    if (!(await this.init()) || this.showing) return;
    if (this.next && Date.now() - this.next.since < MAX_AGE_MS) return;
    this.next?.ad.destroy();
    const ad = InterstitialAd.createForAdRequest(INTERSTITIAL_ID, REQUEST);
    this.next = { ad, since: Date.now() };
    ad.addAdEventListener(AdEventType.ERROR, () => {
      if (this.next?.ad === ad) this.next = null; // the next match tries again
    });
    ad.load();
  }

  matchFinished(): void {
    this.pacing.matchFinished();
  }

  /** Shows an ad if one is due and loaded. Resolves once the player is back, at once if there is nothing to show. */
  show(): Promise<void> {
    this.showing ??= this.run().finally(() => (this.showing = null));
    return this.showing;
  }

  private async run(): Promise<void> {
    const ad = this.next?.ad;
    if (!ad?.loaded || !this.pacing.isDue(Date.now())) return;
    this.next = null;
    music.hold(true);
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, OPEN_TIMEOUT_MS);
      ad.addAdEventListener(AdEventType.OPENED, () => {
        clearTimeout(timer);
        this.pacing.adShown(Date.now());
      });
      ad.addAdEventListener(AdEventType.CLOSED, () => resolve());
      ad.addAdEventListener(AdEventType.ERROR, () => resolve());
      ad.show().catch(() => resolve());
    });
    this.pacing.adShown(Date.now()); // the quiet time counts from closing
    ad.destroy();
    music.hold(false);
  }
}

export const ads = new Ads();
