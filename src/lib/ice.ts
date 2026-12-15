import { get } from './api';

// Servers a call uses to connect. The relay (TURN) in this list is what gets a call through mobile data and strict Wi-Fi,
// and its credentials expire — so the list is kept for a short while only, and a list without a relay (or the fallback
// after a failed request) is never kept: the next call asks again.
const KEEP_MS = 30 * 60_000;
const FALLBACK: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
let kept: { servers: RTCIceServer[]; at: number } | null = null;
let loading: Promise<RTCIceServer[]> | null = null;

const load = () => get<{ iceServers: RTCIceServer[]; relay?: boolean }>('/calls/config');

/** Also called when a call starts ringing, so the list is ready by the time it's answered. */
export async function iceServers(): Promise<RTCIceServer[]> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.servers;
  loading ??= load()
    .catch(load) // one more try: a single dropped request shouldn't cost the call its relay
    .then((r) => {
      if (r.relay) kept = { servers: r.iceServers, at: Date.now() };
      return r.iceServers;
    })
    .catch(() => kept?.servers ?? FALLBACK)
    .finally(() => { loading = null; });
  return loading;
}
