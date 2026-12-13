import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform } from 'react-native';
import { scrollBarsTracker } from '@/lib/scroll-bars-tracker';

/**
 * Mobile app-style bars (same as the web's useHideOnScroll): the top bar and bottom tab bar slide away
 * while scrolling DOWN and come back only on a real scroll UP or near the top (see scrollBarsTracker).
 *
 * Smoothness: the bars float over the page and only move (translate / fade) on the native driver — the list's
 * size never changes, nothing re-lays out, and hiding / showing them re-renders nothing (no React state).
 */
interface Ctx { anim: Animated.Value; onScrollY: (y: number, contentH?: number, viewH?: number) => void; show: () => void }
const ChromeCtx = createContext<Ctx | null>(null);

export function ChromeProvider({ children }: { children: ReactNode }) {
  const [anim] = useState(() => new Animated.Value(0));
  const track = useRef<ReturnType<typeof scrollBarsTracker> | null>(null);
  const hiddenRef = useRef(false);

  const set = useCallback((h: boolean) => {
    if (h === hiddenRef.current) return;
    hiddenRef.current = h;
    Animated.timing(anim, { toValue: h ? 1 : 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [anim]);

  const onScrollY = useCallback((y: number, contentH = Infinity, viewH = 0) => {
    track.current ??= scrollBarsTracker();
    const next = track.current(y, contentH, viewH);
    if (next !== null) set(next);
  }, [set]);
  // Another page or tab: measured afresh from wherever that one is scrolled to
  const show = useCallback(() => { track.current = null; set(false); }, [set]);

  const value = useMemo(() => ({ anim, onScrollY, show }), [anim, onScrollY, show]);
  return <ChromeCtx.Provider value={value}>{children}</ChromeCtx.Provider>;
}

const fallback: Ctx = { anim: new Animated.Value(0), onScrollY: () => {}, show: () => {} };
export const useChrome = () => useContext(ChromeCtx) ?? fallback;
