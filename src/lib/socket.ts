import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { API_URL, freshAccessToken } from './api';

let socket: Socket | null = null;

const IDLE_MS = 60_000;
let lastTouch = Date.now();
let reported: boolean | null = null;

/**
 * In use or not: on screen and touched in the last minute. The socket stays connected in the background to ring for
 * calls, so the server can't tell by itself; it needs this to know whether the AI may answer for someone who is away.
 */
function reportActive(always = false) {
  const active = AppState.currentState === 'active' && Date.now() - lastTouch < IDLE_MS;
  if (!socket?.connected || (!always && active === reported)) return;
  reported = active;
  socket.emit('app:active', active);
}
AppState.addEventListener('change', (s) => { if (s === 'active') lastTouch = Date.now(); reportActive(true); });
setInterval(() => reportActive(), 10_000);
/** Any touch in the app (see the root layout). */
export function noteTouch() {
  lastTouch = Date.now();
  if (reported === false) reportActive();
}

/** One shared connection; the access token rides in the handshake (auth.token). */
export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, {
      // WebSocket first; on networks that block or keep breaking it (some mobile carriers, captive Wi-Fi) fall back
      // to HTTP long-polling instead of never connecting — messages and calls still arrive
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      // come back fast after a drop (phone waking up, network switch): a call may be ringing for us right now
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      // refreshed before every (re)connect — see freshAccessToken
      auth: (cb) => void freshAccessToken().then((token) => cb({ token: token ?? '' }), () => cb({ token: '' })),
    });
    socket.on('connect', () => reportActive(true));
  }
  return socket;
}

export function reconnectSocket() {
  if (!socket) return;
  socket.disconnect();
  socket.connect();
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}
