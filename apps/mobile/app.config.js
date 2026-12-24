// Everything static lives in app.json; this only adds the ads plugin, fed from ads.json.
const ads = require('./ads.json');

const GOOGLE_SAMPLE = 'ca-app-pub-3940256099942544';

// Real ads need real ids. Better a failed build than a release that earns nothing.
if (!ads.useTestAds) {
  for (const os of ['ios', 'android']) {
    if (!ads[os].enabled) continue;
    for (const key of ['app', 'interstitial', 'banner']) {
      const id = ads[os][key];
      if (!id || id.startsWith(GOOGLE_SAMPLE)) throw new Error(`ads.json: "${os}.${key}" needs your own AdMob id when useTestAds is false`);
    }
  }
}

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-google-mobile-ads',
      {
        iosAppId: ads.ios.app,
        androidAppId: ads.android.app,
        // Nothing is measured before the child settings have been applied.
        delayAppMeasurementInit: true,
        skAdNetworkItems: ['cstr6suwn9.skadnetwork'],
      },
    ],
  ],
});
