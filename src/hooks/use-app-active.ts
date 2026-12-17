import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** True while the app is on screen. A chat left open behind a locked screen must not count as "seen". */
export function useAppActive() {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}
