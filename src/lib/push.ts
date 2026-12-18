import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidAudioUsage, AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import CallNotify from '../../modules/call-notify';
import { API_URL, del, post } from './api';
import { getChatPrefs, onChatPrefs } from './chat-prefs';
import { pushBuild } from './push-build';
import { setPushDevice } from './socket';

/**
 * Notifications — ring incoming calls and show new messages when the app is in the background, closed, or the screen
 * is off. The backend sends a push (Expo's push service → Firebase) to every phone that isn't connected:
 *  - calls ring natively, without the app (modules/call-notify CallPush);
 *  - messages and activity wake lib/push-task, which fetches the text and posts the notification.
 * iPhone: iOS shows the server's push by itself, without the app. So the server writes the text, and has to know this
 * phone's choices from Chat settings (`iosPrefs`). A call is a notification that rings for up to 30 seconds.
 * While the app is open it all comes over the socket instead.
 *
 * Needs the Firebase key on the EAS project + google-services.json in the build. Builds without them (see push-build)
 * get no token here and use the background service instead (call-service).
 */
export const CALL_CATEGORY = 'incoming_call';
export const ACCEPT_ACTION = 'accept';
export const DECLINE_ACTION = 'decline';
/**
 * Android fixes a channel's sound and vibration once it exists, so each sound × vibration choice in Chat settings
 * gets its own channel (created when first used): e.g. msg_s1v0 = message, sound on, vibration off.
 */
const channelIds = new Set<string>();
export async function notificationChannel(kind: 'msg' | 'call', sound: boolean, vibrate: boolean): Promise<string> {
  const id = `${kind}_s${sound ? 1 : 0}v${vibrate ? 1 : 0}`;
  if (Platform.OS !== 'android' || channelIds.has(id)) return id;
  const call = kind === 'call';
  const style = sound && vibrate ? '' : sound ? ' (no vibration)' : vibrate ? ' (vibrate only)' : ' (silent)';
  await Notifications.setNotificationChannelAsync(id, {
    name: (call ? 'Incoming calls' : 'Messages') + style,
    description: call ? 'Rings when someone calls you on MinyMask' : 'New messages in your chats',
    importance: call ? AndroidImportance.MAX : AndroidImportance.HIGH,
    lockscreenVisibility: call ? AndroidNotificationVisibility.PUBLIC : AndroidNotificationVisibility.PRIVATE,
    bypassDnd: call,
    sound: sound ? 'default' : null,
    audioAttributes: sound ? { usage: call ? AndroidAudioUsage.NOTIFICATION_RINGTONE : AndroidAudioUsage.NOTIFICATION } : undefined,
    enableVibrate: vibrate,
    vibrationPattern: vibrate ? (call ? [0, 1000, 800, 1000, 800, 1000] : [0, 250, 150, 250]) : null,
    showBadge: !call,
  }).catch(() => {});
  channelIds.add(id);
  return id;
}
export const msgNotificationId = (conversationId: string) => `msg-${conversationId}`;

export interface MessagePushData {
  type: 'message';
  conversationId: string;
}
export const isMessagePush = (d: unknown): d is MessagePushData =>
  !!d && typeof d === 'object' && (d as { type?: unknown }).type === 'message' && typeof (d as { conversationId?: unknown }).conversationId === 'string';

export interface CallPushData {
  type: 'call';
  callId: string;
  conversationId: string;
  kind: 'audio' | 'video';
  /** Group calls: `name` is the group's name. */
  group?: boolean;
  name?: string;
}

/** What the server leaves on an iPhone in place of the ringing one: "Missed call" or "Call ended". */
export const isCallEndPush = (d: unknown): d is { type: 'call_end'; conversationId: string } =>
  !!d && typeof d === 'object' && (d as { type?: unknown }).type === 'call_end' && typeof (d as { conversationId?: unknown }).conversationId === 'string';

export const isCallPush = (d: unknown): d is CallPushData =>
  !!d && typeof d === 'object' && (d as { type?: unknown }).type === 'call' && typeof (d as { callId?: unknown }).callId === 'string';

// While the app is in the foreground the socket already shows the in-app ringing banner — don't double up.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const foreground = AppState.currentState === 'active';
    const d = n.request.content.data;
    const silent = foreground && (isCallPush(d) || isCallEndPush(d) || isMessagePush(d) || (d as { type?: unknown } | undefined)?.type === 'notification'); // in-app banner / badge instead
    return { shouldShowBanner: !silent, shouldShowList: !silent, shouldPlaySound: !silent, shouldSetBadge: false };
  },
});

let setupDone: Promise<void> | null = null;
/** Channels and the call buttons. Android 13+ shows the permission question only once a channel exists. */
export function prepareNotifications() {
  if (!setupDone) {
    setupDone = (async () => {
      if (Platform.OS === 'android') {
        await Notifications.deleteNotificationChannelAsync('calls_v1').catch(() => {}); // old channel (always vibrated)
        await notificationChannel('call', true, false); // default (sound, no vibration) — also used by server pushes
        await Notifications.setNotificationChannelAsync('default', {
          name: 'General',
          importance: AndroidImportance.HIGH,
        });
      }
      await Notifications.setNotificationCategoryAsync(CALL_CATEGORY, [
        { identifier: ACCEPT_ACTION, buttonTitle: 'Answer', options: { opensAppToForeground: true } },
        { identifier: DECLINE_ACTION, buttonTitle: 'Decline', options: { opensAppToForeground: true, isDestructive: true } },
      ]);
    })().catch(() => {
      setupDone = null;
    });
  }
  return setupDone;
}

let registered: string | null = null;
let registeredPrefs = '';

/** iPhone: the choices from Chat settings the server needs, as it writes the notifications. Android follows them itself. */
function iosPrefs() {
  if (Platform.OS !== 'ios') return undefined;
  const { notifyPrivate, notifyGroups, notifyActivity, preview, msgSound, callSound } = getChatPrefs();
  return { notifyPrivate, notifyGroups, notifyActivity, preview, msgSound, callSound };
}

let offPrefs: (() => void) | null = null;

/** Get this device's Expo push token and hand it to the backend. Permission is asked for in lib/setup. Safe to call repeatedly. */
export async function registerForPush() {
  if (Platform.OS === 'web') return;
  try {
    await prepareNotifications();
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const prefs = iosPrefs();
    const choices = JSON.stringify(prefs) ?? '';
    if (token === registered && choices === registeredPrefs) return;
    await post('/account/push-tokens', { token, platform: Platform.OS, ...(prefs ? { prefs } : null) });
    registered = token;
    registeredPrefs = choices;
    setPushDevice(token);
    if (prefs) offPrefs ??= onChatPrefs(() => void registerForPush());
  } catch {
    // No FCM credentials in this build, offline, or permission denied — calls still ring while the app is open
  }
}

/** Signed in: calls may ring from a push, with the sound and vibration chosen in Chat settings. */
export function allowPushCalls() {
  if (!pushBuild) return;
  const apply = () => { const p = getChatPrefs(); CallNotify?.configure?.(true, API_URL, p.callSound, p.callVibrate); };
  apply();
  offPrefs ??= onChatPrefs(apply);
}

/** The session is over: ignore call pushes, and register again for whoever signs in next. Returns the token it had. */
export function forgetPush() {
  const token = registered;
  registered = null;
  setPushDevice(null);
  offPrefs?.();
  offPrefs = null;
  if (pushBuild) CallNotify?.configure?.(false, API_URL, true, false);
  return token;
}

/** Stop pushes to this device (on sign-out). */
export async function unregisterPush() {
  const token = forgetPush();
  if (token) await del('/account/push-tokens', { token }).catch(() => {});
}

/** Clear ringing-call notifications from the tray (all, or all but the call still ringing). */
export async function dismissCallNotifications(keepCallId?: string) {
  if (Platform.OS === 'web') return;
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      shown
        .filter((n) => isCallPush(n.request.content.data) && (n.request.content.data as unknown as CallPushData).callId !== keepCallId)
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
    );
  } catch {
    // nothing to clear
  }
}
