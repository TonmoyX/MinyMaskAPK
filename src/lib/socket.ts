import { AppState, Platform } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { API_URL, freshAccessToken } from './api';
import { pushBuild } from './push-build';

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
/** This phone's push token, once the server has it: from then on pushes reach it whenever it isn't connected. */
let device: string | null = null;
export function setPushDevice(token: string | null) {
  device = token;
  if (token && socket?.connected) socket.emit('app:device', token);
}

let onCall = false;
/** Off screen the connection closes (pushes take over), except during a call. */
function restInBackground() {
  const s = AppState.currentState;
  // iPhone: "inactive" is only the control centre or a system question on top. And iOS freezes the app moments after it
  // leaves the screen: a connection left open would make the server think messages arrive there, and send no push.
  if (s === 'active' || s === 'inactive') return;
  if ((pushBuild || Platform.OS === 'ios') && device && !onCall) socket?.disconnect();
}
export function setOnCall(on: boolean) {
  onCall = on;
  if (!on) restInBackground();
}

AppState.addEventListener('change', (s) => {
  if (s === 'active') {
    lastTouch = Date.now();
    if (socket && !socket.connected) socket.connect();
  }
  reportActive(true);
  restInBackground();
});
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
    socket.on('connect', () => {
      if (device) socket?.emit('app:device', device);
      reportActive(true);
    });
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
