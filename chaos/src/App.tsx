import { useEffect, useState } from 'react';
import { clearSession, loadSession, type Session } from './net';
import { useGame, useNow } from './useGame';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Play } from './screens/Play';
import { Reveal } from './screens/Reveal';
import { Final } from './screens/Final';
import { Awards } from './screens/Awards';
import { Screen } from './ui';
import { useUpdateCheck } from './useUpdate';

function Game({ session, onLeave }: { session: Session; onLeave: () => void }) {
  const { view, offline, act, serverNow } = useGame(session, onLeave);
  const now = useNow(serverNow);
  useUpdateCheck(view?.phase === 'guess' || view?.phase === 'verdict' || view?.phase === 'awards'); // never reload mid-answer
  const leave = () => {
    clearSession();
    onLeave();
  };
  if (!view) {
    return (
      <Screen>
        <p className="mt-20 text-center font-display text-3xl font-bold">Getting the chaos ready…</p>
      </Screen>
    );
  }
  return (
    <>
      {offline && (
        <div role="status" className="sticky top-0 z-30 bg-coral px-3 py-1 text-center text-sm font-bold text-white">
          Connection wobbly… trying to reconnect
        </div>
      )}
      {view.phase === 'lobby' && <Lobby view={view} act={act} onLeave={leave} />}
      {(view.phase === 'intro' || view.phase === 'discuss1' || view.phase === 'discuss2' || view.phase === 'guess' || view.phase === 'verdict') && (
        <Play view={view} act={act} now={now} onLeave={leave} />
      )}
      {view.phase === 'awards' && <Awards view={view} act={act} now={now} />}
      {view.phase === 'reveal' && view.round?.result && <Reveal view={view} act={act} />}
      {view.phase === 'final' && <Final view={view} act={act} onLeave={leave} />}
    </>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [code] = useState(() => new URLSearchParams(location.search).get('room')?.replace(/\D/g, '').slice(0, 4) ?? '');

  useEffect(() => {
    document.title = 'Chaos Club';
  }, []);

  if (!session) return <Home initialCode={code} onEnter={setSession} />;
  return (
    <Game
      session={session}
      onLeave={() => {
        clearSession();
        setSession(null);
      }}
    />
  );
}
