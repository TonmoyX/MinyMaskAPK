import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';
import CallNotify from '../../modules/call-notify';
import { notifyActivity } from './activity-notify';
import { hasSession, loadTokens, post } from './api';
import { notifyWaiting } from './message-notify';
import { pushBuild } from './push-build';
import type { ChatMessage, Conversation } from './types';

/**
 * Runs for every push that isn't a call (those ring natively, see modules/call-notify CallPush), also when Android
 * starts the app just for this, without a screen. The push only says which chat or which activity: the text is fetched
 * from our own server, so it never passes through Google. Loaded first thing by index.ts, as Android needs it.
 *
 * Careful: without a screen, JavaScript timers (setTimeout) don't run. Nothing here may wait on one.
 */
const TASK = 'minymask-push';

interface PushData { type?: string; conversationId?: string; id?: string }

/** Exported for tests. */
export async function onPush(dataString: string) {
  const d = JSON.parse(dataString) as PushData;
  if (d.type === 'call' || d.type === 'call_end') { CallNotify?.handlePush?.(dataString); return; } // normally taken before it gets here
  if (AppState.currentState === 'active') return; // on screen: the live connection shows it in the app
  if (!hasSession()) await loadTokens();
  if (!hasSession()) return; // signed out
  if (d.type === 'message' && d.conversationId) {
    const r = await post<{ conversation: Conversation; messages: ChatMessage[] }>(`/conversations/${d.conversationId}/waiting`);
    await notifyWaiting(r.conversation, r.messages);
  } else if (d.type === 'notification' && d.id) {
    await notifyActivity({ id: d.id, type: 'notification' });
  }
}

if (pushBuild) {
  // Older builds don't have this module: loading it there would crash the app
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const TaskManager = require('expo-task-manager') as typeof import('expo-task-manager');
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data, error }) => {
    if (error || !data || 'actionIdentifier' in data) return; // a tap: handled by providers/calls
    const json = (data.data as { dataString?: string } | undefined)?.dataString;
    if (json) await onPush(json).catch(() => {}); // offline, or no longer in that chat
  });
  void Notifications.registerTaskAsync(TASK).catch(() => {});
}
