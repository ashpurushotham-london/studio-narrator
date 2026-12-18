import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchState, sendAction, type Session } from './net';
import type { Action, View } from './shared/types';

export function useGame(session: Session, onGone: () => void) {
  const [view, setView] = useState<View | null>(null);
  const [offline, setOffline] = useState(false);
  const offset = useRef(0); // serverNow - clientNow
  const version = useRef<number | undefined>(undefined);
  const goneRef = useRef(onGone);
  goneRef.current = onGone;

  const apply = useCallback((v: View) => {
    offset.current = v.now - Date.now();
    version.current = v.version;
    setView(v);
  }, []);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const r = await fetchState(session, version.current);
      if (stop) return;
      if (r.ok) {
        setOffline(false);
        if (r.unchanged) offset.current = r.now - Date.now();
        else if (r.view) apply(r.view);
      } else if (r.status === 403 || r.status === 404) {
        goneRef.current();
        return;
      } else setOffline(true);
      timer = setTimeout(loop, document.hidden ? 6000 : 2000);
    };
    loop();
    const wake = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        loop();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [session, apply]);

  const act = useCallback(
    async (action: Action): Promise<string | null> => {
      const r = await sendAction(session, action);
      if (r.ok && !r.unchanged) {
        apply(r.view);
        return null;
      }
      return r.ok ? null : r.error;
    },
    [session, apply],
  );

  // light haptic nudge when it becomes your turn
  const myTurn = view?.phase === 'playing' && view.turn?.playerId === view.youId;
  useEffect(() => {
    if (myTurn && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(40);
  }, [myTurn]);

  return { view, offline, act, serverNow: () => Date.now() + offset.current };
}

/** Re-renders a few times a second with the current server time. */
export function useNow(serverNow: () => number) {
  const [now, setNow] = useState(serverNow());
  const ref = useRef(serverNow);
  ref.current = serverNow;
  useEffect(() => {
    const t = setInterval(() => setNow(ref.current()), 250);
    return () => clearInterval(t);
  }, []);
  return now;
}
