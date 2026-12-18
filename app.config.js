// app.json holds everything. This only adds what iPhone builds need on top, and only when APP_PLATFORM=ios is set (or
// on EAS's iOS build machines). Why not in app.json: its iOS part also counts for the Android fingerprint (the runtime
// version), so a change there would cut installed APKs off from over-the-air updates. With the next APK that has native
// changes anyway, this can move into app.json.
module.exports = ({ config }) => {
  if (process.env.APP_PLATFORM !== 'ios' && process.env.EAS_BUILD_PLATFORM !== 'ios') return config;
  return {
    ...config,
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios.infoPlist,
        UIBackgroundModes: ['audio'], // a call goes on off screen. "voip" is for CallKit ringing, which the app doesn't have (Apple rejects unused modes)
      },
      entitlements: { 'com.apple.developer.usernotifications.time-sensitive': true }, // calls also show in Focus
    },
  };
};
