import { Image, type ImageProps } from 'expo-image';
import { RotateCw } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { isOnline, onBackOnline } from '@/lib/network';

/**
 * A photo from the network that keeps trying until it's there — for weak and dropping connections.
 *
 * React Native's Android HTTP client has no timeouts: when the signal drops mid-download the image request hangs for
 * good, with no error, and holds one of the 5 connections allowed per host, so the photos behind it never start either.
 * So:
 * - no bytes for a while → the request is dropped and started again on a fresh connection (a slow download that's still
 *   moving is left alone);
 * - an error → tried again after a short, growing pause;
 * - the connection comes back → tried again at once;
 * - still nothing after MAX_TRIES → "Tap to retry" (only with `feedback`).
 */
const STALL_MS = [15_000, 20_000, 30_000, 45_000];
const RETRY_MS = [800, 2_000, 4_000, 8_000, 15_000];
const MAX_TRIES = 7;

const isRemote = (uri: string) => /^https?:\/\//i.test(uri);
/** A new address makes it a new request (the same one would join the stuck download); cacheKey keeps it one cached file. */
const sourceFor = (uri: string, run: number) =>
  run === 0 || !isRemote(uri) ? { uri } : { uri: `${uri}${uri.includes('?') ? '&' : '?'}retry=${run}`, cacheKey: uri };

type Props = Omit<ImageProps, 'source' | 'style' | 'onLoadStart' | 'onDisplay'> & {
  uri: string;
  style?: StyleProp<ViewStyle>;
  /** Show a spinner while it loads and "Tap to retry" when it can't (photos; not for small avatars). */
  feedback?: boolean;
};

export function NetImage(props: Props) {
  return <Loader key={props.uri} {...props} />; // another photo → starts over
}

function Loader({ uri, style, feedback, onLoad, onError, onProgress, ...rest }: Props) {
  const [run, setRun] = useState(0); // which request this is
  const [status, setStatus] = useState<'loading' | 'done' | 'error' | 'failed'>('loading');
  const tries = useRef(0);
  const lastByte = useRef(0);

  const again = useCallback((fresh = false) => {
    tries.current = fresh ? 0 : tries.current + 1;
    if (tries.current >= MAX_TRIES) { setStatus('failed'); return; }
    setRun((n) => n + 1);
    setStatus('loading');
  }, []);

  // Stuck: nothing received for a while
  useEffect(() => {
    if (status !== 'loading' || !isRemote(uri)) return;
    lastByte.current = Date.now();
    const limit = STALL_MS[Math.min(tries.current, STALL_MS.length - 1)];
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const left = limit - (Date.now() - lastByte.current);
      if (left > 0) timer = setTimeout(check, left);
      else if (isOnline()) again();
      else timer = setTimeout(check, limit); // offline: onBackOnline starts it again
    };
    timer = setTimeout(check, limit);
    return () => clearTimeout(timer);
  }, [status, run, uri, again]);

  // Failed: again after a pause (offline: when the connection is back)
  useEffect(() => {
    if (status !== 'error' || !isRemote(uri)) return;
    const t = setTimeout(() => { if (isOnline()) again(); }, RETRY_MS[Math.min(tries.current, RETRY_MS.length - 1)]);
    return () => clearTimeout(t);
  }, [status, uri, again]);

  useEffect(() => {
    if (status === 'done' || !isRemote(uri)) return;
    return onBackOnline(() => again(true));
  }, [status, uri, again]);

  const image = (
    <Image
      cachePolicy="memory-disk"
      {...rest}
      source={sourceFor(uri, run)}
      style={feedback ? StyleSheet.absoluteFill : (style as ImageProps['style'])}
      onProgress={(e) => { lastByte.current = Date.now(); onProgress?.(e); }}
      onLoad={(e) => { tries.current = 0; setStatus('done'); onLoad?.(e); }}
      onError={(e) => { setStatus('error'); onError?.(e); }}
    />
  );
  if (!feedback) return image;
  return (
    <View style={style}>
      {image}
      {status === 'failed' ? (
        <Pressable onPress={() => again(true)} accessibilityRole="button" accessibilityLabel="Photo didn't load. Tap to retry" style={[StyleSheet.absoluteFill, styles.center]}>
          <RotateCw size={22} color="#fff" />
          <Text style={styles.text}>Tap to retry</Text>
        </Pressable>
      ) : status !== 'done' ? (
        <LateSpinner />
      ) : null}
    </View>
  );
}

/** Only after a moment, so photos that are already on the phone don't flash a spinner. */
function LateSpinner() {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 400); return () => clearTimeout(t); }, []);
  if (!on) return null;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}><ActivityIndicator color="#9ca3af" /></View>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  text: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
