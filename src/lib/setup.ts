import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Alert, AppState, Platform } from 'react-native';
import CallNotify from '../../modules/call-notify';
import { openServiceNoticeSettings, prepareServiceNotice, serviceNoticeHidden } from './service-notice';
import { prepareNotifications } from './push';
import { pushBuild } from './push-build';

/**
 * First open after installing: one screen (components/setup-screen) that asks for everything the app needs, one after
 * another, instead of a surprise in the middle of a call. Only what's still missing is listed. Registering for pushes
 * waits for this (`setupFinished`). Battery and "Ready for calls" are only asked in older builds, which need a
 * background service (push-build).
 */
export type SetupStep = 'notifications' | 'microphone' | 'camera' | 'battery' | 'lockscreen' | 'notice';

const LATER_KEY = 'ds_setup_later'; // "Not now": when it was tapped
const LATER_MS = 3 * 24 * 60 * 60_000;
const DONE_KEY = 'ds_setup_done'; // went through all of it: what was refused isn't asked for again here
const BATTERY_ASKED_KEY = 'ds_battery_asked';

let finish: () => void = () => {};
/** Resolves when the setup screen is closed, or at once when there's nothing to ask. */
export const setupFinished = new Promise<void>((r) => { finish = r; });
export const finishSetup = () => finish();

const granted = (p: Promise<{ granted: boolean }>) => p.then((r) => r.granted, () => true); // can't tell → don't ask

/** What to ask for now; empty when everything is set (or the person said "not now" recently). */
export async function missingSteps(): Promise<SetupStep[]> {
  try {
    if (await SecureStore.getItemAsync(DONE_KEY)) return [];
    if (Date.now() - Number((await SecureStore.getItemAsync(LATER_KEY)) ?? 0) < LATER_MS) return [];
    const android = Platform.OS === 'android';
    const [notifications, microphone, camera, batteryAsked, hidden] = await Promise.all([
      granted(Notifications.getPermissionsAsync()),
      granted(getRecordingPermissionsAsync()),
      granted(ImagePicker.getCameraPermissionsAsync()),
      android && !pushBuild ? SecureStore.getItemAsync(BATTERY_ASKED_KEY) : '1',
      android && !pushBuild && Number(Platform.Version) >= 26 ? serviceNoticeHidden() : true,
    ]);
    const steps: SetupStep[] = [];
    if (!notifications) steps.push('notifications');
    if (!microphone) steps.push('microphone');
    if (!camera) steps.push('camera');
    if (!batteryAsked) steps.push('battery');
    if (android && CallNotify && !CallNotify.canUseFullScreenIntent()) steps.push('lockscreen');
    if (!hidden) steps.push('notice');
    return steps;
  } catch {
    return [];
  }
}

/** Waits until the app is on screen again after a settings page was opened (or it never opened). */
async function backInApp(openingMs = 800) {
  await new Promise((r) => setTimeout(r, openingMs));
  if (AppState.currentState === 'active') return;
  await new Promise<void>((r) => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { sub.remove(); r(); } });
  });
}

/** One sentence before a settings page: those open full screen and don't say what to do there. */
const explain = (title: string, text: string) =>
  new Promise<boolean>((r) => Alert.alert(title, text, [{ text: 'Skip', style: 'cancel', onPress: () => r(false) }, { text: 'Continue', onPress: () => r(true) }], { cancelable: false }));

const ask: Record<SetupStep, () => Promise<unknown>> = {
  notifications: async () => { await prepareNotifications(); await Notifications.requestPermissionsAsync(); },
  microphone: () => requestRecordingPermissionsAsync(),
  camera: () => ImagePicker.requestCameraPermissionsAsync(),
  battery: async () => {
    await SecureStore.setItemAsync(BATTERY_ASKED_KEY, '1');
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, { data: 'package:com.minymask.app' });
  },
  lockscreen: async () => {
    if (!(await explain('Show calls on the lock screen', 'On the next screen, allow full-screen notifications so you can answer while the phone is locked.'))) return;
    CallNotify?.openFullScreenIntentSettings();
    await backInApp();
  },
  notice: async () => {
    await prepareServiceNotice();
    if (!(await explain('Hide “Ready for calls”', 'On the next screen, switch this one notification off. Calls and messages still arrive.'))) return;
    await openServiceNoticeSettings();
    await backInApp();
  },
};

/** Asks for each step in turn. A refusal or a phone without that screen never stops the next one. */
export async function runSetup(steps: SetupStep[], onStep: (s: SetupStep | null) => void) {
  for (const s of steps) {
    onStep(s);
    await ask[s]().catch(() => {});
  }
  await backInApp(0); // the background service may only be started while the app is on screen
  onStep(null);
  await SecureStore.setItemAsync(DONE_KEY, '1').catch(() => {});
}

export const setupLater = () => SecureStore.setItemAsync(LATER_KEY, String(Date.now())).catch(() => {});
