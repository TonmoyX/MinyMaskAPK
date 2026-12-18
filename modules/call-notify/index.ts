import { requireOptionalNativeModule, type NativeModule } from 'expo';

/** A tap on the incoming-call notification: Answer, Decline, or the notification / full-screen call screen itself. */
export interface CallAction {
  action: 'accept' | 'decline' | 'open';
  callId: string;
  conversationId: string | null;
  kind: 'audio' | 'video' | null;
  /** Newer builds: who or which group is calling, and whether it's a group call. */
  name?: string | null;
  group?: boolean;
}

declare class CallNotifyModule extends NativeModule<{ onCallAction: (a: CallAction) => void }> {
  /**
   * Ring: heads-up call notification with Decline / Answer (screen on), or the incoming call screen over the lock
   * screen (screen off / locked) — a small native screen, not the app; only Accept opens the app.
   */
  showIncomingCall(callId: string, conversationId: string, kind: string, name: string, avatarUrl: string, sound: boolean, vibrate: boolean): void;
  /**
   * Ring calls that arrive as a push, without the app running (CallPush.kt), or stop doing so at sign-out. Only builds
   * with Firebase have this: see lib/push-build.
   */
  configure?(on: boolean, apiUrl: string, sound: boolean, vibrate: boolean): void;
  /** A call push that reached JS after all; its data as JSON. */
  handlePush?(json: string): boolean;
  cancelIncomingCall(callId: string): void;
  cancelAll(): void;
  /** The tap that launched the app (cold start), once. */
  takePendingAction(): CallAction | null;
  isLocked(): boolean;
  /** Lets react-native-webrtc start its screen-capture foreground service. False when that isn't possible. Older builds lack it. */
  enableScreenShare?(): boolean;
  setShowOverLockScreen(on: boolean): Promise<void>;
  canUseFullScreenIntent(): boolean;
  openFullScreenIntentSettings(): void;
}

/** Android build with the native module; null on web, iOS and older app builds (they fall back to expo-notifications). */
export default requireOptionalNativeModule<CallNotifyModule>('CallNotify');
