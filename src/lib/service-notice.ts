import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { pushBuild } from './push-build';

/**
 * The service's permanent "Ready for calls and messages" notification (call-service). Android makes every app with a
 * background service show one, and an app can't hide it itself (it raises the channel's importance again): only the
 * person can, by switching this one channel off. The service keeps running, and calls and messages have channels of
 * their own.
 */

/** The channel react-native-background-actions posts the service's own notification on; nothing else uses it. */
const SERVICE_CHANNEL = 'RN_BACKGROUND_ACTIONS_CHANNEL';
export const SERVICE_NOTICE_TITLE = 'Ready for calls and messages'; // also the channel's name in the phone's settings

/** `null`: no such notification here (web, builds with Firebase, or the service hasn't run yet). */
export async function serviceNoticeHidden(): Promise<boolean | null> {
  if (Platform.OS !== 'android' || pushBuild) return null;
  const channel = await Notifications.getNotificationChannelAsync(SERVICE_CHANNEL).catch(() => null);
  return channel ? channel.importance === AndroidImportance.NONE : null;
}

/** Makes sure the channel exists, so it can be switched off before the service has ever run. */
export async function prepareServiceNotice() {
  if (Platform.OS !== 'android' || (await serviceNoticeHidden()) !== null) return;
  await Notifications.setNotificationChannelAsync(SERVICE_CHANNEL, { name: SERVICE_NOTICE_TITLE, importance: AndroidImportance.LOW }).catch(() => {});
}

/** Opens that channel's switch in the phone's settings; resolves when the person comes back. */
export async function openServiceNoticeSettings() {
  if (Platform.OS !== 'android') return;
  await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.CHANNEL_NOTIFICATION_SETTINGS, {
    extra: { 'android.provider.extra.APP_PACKAGE': 'com.minymask.app', 'android.provider.extra.CHANNEL_ID': SERVICE_CHANNEL },
  }).catch(() => Linking.openSettings());
}
