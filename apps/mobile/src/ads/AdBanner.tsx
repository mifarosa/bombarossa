import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../settings';
import { T } from '../ui';
import { BANNER_ID, REQUEST, ads } from './ads';

/**
 * A small strip under a menu screen, labelled and set apart so nobody mistakes it for a button.
 * Its height is fixed: nothing jumps under a finger when the ad arrives.
 */
export function AdBanner() {
  const { theme } = useSettings();
  const { bottom } = useSafeAreaInsets();
  const [state, setState] = useState<'starting' | 'on' | 'off'>('starting');
  useEffect(() => {
    let mounted = true;
    ads.init().then((ok) => mounted && setState(ok ? 'on' : 'off'));
    return () => {
      mounted = false;
    };
  }, []);
  if (state === 'off') return null;
  return (
    <View style={[styles.strip, { paddingBottom: bottom + 6, backgroundColor: theme.ui.bgDeep, borderColor: theme.ui.ink }]}>
      <T size={12} center>
        Reklam
      </T>
      <View style={styles.ad}>
        {state === 'on' && <BannerAd unitId={BANNER_ID} size={BannerAdSize.BANNER} requestOptions={REQUEST} onAdFailedToLoad={() => setState('off')} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { borderTopWidth: 3, paddingTop: 4, alignItems: 'center', gap: 4 },
  ad: { width: 320, height: 50 },
});
