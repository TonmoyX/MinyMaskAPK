// Config plugin: declares the foreground service that runs while a call lasts (react-native-background-actions, see
// lib/call-service holdCall), so the microphone keeps working when the person leaves the app. Android 14+ requires the
// type and its permission. Incoming calls and messages don't need a service: they arrive through Firebase.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'com.asterinet.react.bgactions.RNBackgroundActionsTask';
const PERMISSIONS = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  'android.permission.POST_NOTIFICATIONS',
];

module.exports = function withCallService(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    AndroidConfig.Permissions.ensurePermissions(manifest, PERMISSIONS);
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    app.service = app.service ?? [];
    let svc = app.service.find((s) => s.$['android:name'] === SERVICE);
    if (!svc) {
      svc = { $: { 'android:name': SERVICE } };
      app.service.push(svc);
    }
    svc.$['android:foregroundServiceType'] = 'microphone';
    svc.$['android:exported'] = 'false';
    return cfg;
  });
};
