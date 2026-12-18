import { useEffect, useState } from 'react';
import { clearSession, loadSession, type Session } from './net';
import { useGame } from './useGame';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Play } from './screens/Play';
import { Final } from './screens/Final';

function Game({ session, onLeave }: { session: Session; onLeave: () => void }) {
  const { view, offline, act } = useGame(session, onLeave);
  const leave = () => { clearSession(); onLeave(); };
  if (!view) return <main className="screen"><p className="loading">Warming up the engines…</p></main>;
  return (
    <>
      {offline && <div role="status" className="offline">Connection wobbly… trying to reconnect</div>}
      {view.phase === 'lobby' && <Lobby view={view} act={act} onLeave={leave} />}
      {view.phase === 'playing' && <Play view={view} act={act} onLeave={leave} />}
      {view.phase === 'finished' && <Final view={view} act={act} onLeave={leave} />}
    </>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [code] = useState(() => new URLSearchParams(location.search).get('room')?.replace(/\D/g, '').slice(0, 4) ?? '');
  useEffect(() => { document.title = 'Map, Roll & Run'; }, []);
  if (!session) return <Home initialCode={code} onEnter={setSession} />;
  return <Game session={session} onLeave={() => { clearSession(); setSession(null); }} />;
}
