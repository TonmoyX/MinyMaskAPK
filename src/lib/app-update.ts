import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { inStore } from './store';
import type { PublicSettings } from './types';

/**
 * App updates:
 *
 * 1. Over the air (EAS Update): most changes (screens, fixes) are published without a new build. The app checks on
 *    start and when it comes back to the foreground, downloads in the background and offers "Restart to update".
 *    Only builds with the same native code receive an update (runtimeVersion = fingerprint), so it can't break.
 * 2. New build: Google Play updates the app by itself. Builds installed by hand from an APK offer the link set in the
 *    admin panel (Settings → Android app): an .apk, or the Play Store page. The app never installs anything itself;
 *    the store doesn't allow that. iPhone: Settings → iPhone app, with the App Store or TestFlight page.
 */
export interface NewBuild { build: number; versionName: string; url: string; releaseNotes: string; forced: boolean }

/** This build's number (Android versionCode, iOS build number); null on web / unknown. */
export const currentBuild = (): number | null => {
  const n = Number(Application.nativeBuildVersion);
  return Platform.OS !== 'web' && Number.isFinite(n) && n > 0 ? n : null;
};
export const currentVersionName = () => Application.nativeApplicationVersion ?? '';

/** A newer build than this one, as published in the admin panel. */
export function newBuild({ app, appIos }: Pick<PublicSettings, 'app' | 'appIos'>): NewBuild | null {
  const mine = currentBuild();
  if (mine === null) return null;
  if (Platform.OS === 'ios') {
    if (!appIos?.updateUrl || appIos.latestBuild <= mine) return null;
    return { build: appIos.latestBuild, versionName: appIos.latestVersionName, url: appIos.updateUrl, releaseNotes: appIos.releaseNotes, forced: appIos.minBuild > mine };
  }
  if (inStore || !app?.apkUrl || app.latestVersionCode <= mine) return null;
  return { build: app.latestVersionCode, versionName: app.latestVersionName, url: app.apkUrl, releaseNotes: app.releaseNotes, forced: app.minVersionCode > mine };
}

// ── shared state (prompt + Settings screen) ──
interface State {
  /** OTA: an update was downloaded and is applied by restarting */
  otaReady: boolean;
  checking: boolean;
  lastCheck: number;
}
let state: State = { otaReady: false, checking: false, lastCheck: 0 };
const listeners = new Set<() => void>();
const setState = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
export const useUpdateState = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);

/** Opens the new version's link: the store's page, or the APK in the browser. */
export const openUpdate = (url: string) => void Linking.openURL(url).catch(() => {});

/** Over-the-air: look for a newer update for this build and download it (then "Restart to update"). */
export async function checkOta(force = false): Promise<'ready' | 'none' | 'error' | 'disabled'> {
  if (!Updates.isEnabled || __DEV__) return 'disabled';
  if (state.otaReady) return 'ready';
  if (state.checking || (!force && Date.now() - state.lastCheck < 30 * 60_000)) return 'none';
  setState({ checking: true, lastCheck: Date.now() });
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return 'none';
    const f = await Updates.fetchUpdateAsync();
    if (f.isNew) { setState({ otaReady: true }); return 'ready'; }
    return 'none';
  } catch {
    return 'error';
  } finally {
    setState({ checking: false });
  }
}

export const applyOta = () => void Updates.reloadAsync().catch(() => {});

/** The update this build is running (for Settings → About). */
export const otaLabel = () => {
  if (!Updates.isEnabled || !Updates.updateId || Updates.isEmbeddedLaunch) return null;
  return Updates.createdAt ? Updates.createdAt.toISOString().slice(0, 16).replace('T', ' ') : Updates.updateId.slice(0, 8);
};
