import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import App from './App';
import { ActApp } from './actitout/ActApp';
import { loadGame } from './actitout/game';
import { HubScreen } from './hub/HubScreen';
import { AppProvider } from './state/AppContext';

type View = 'hub' | 'splurt' | 'act';

/** Top level: the game picker, then whichever game was chosen. */
export default function Root() {
  // An Act It Out game still in progress in this browser session reopens where it was left.
  const [view, setView] = useState<View>(() => (loadGame() ? 'act' : 'hub'));
  const home = () => setView('hub');

  return (
    <AnimatePresence mode="wait">
      {view === 'hub' && <HubScreen key="hub" onPick={(g) => setView(g)} />}
      {view === 'splurt' && (
        <AppProvider key="splurt" onExit={home}>
          <App />
        </AppProvider>
      )}
      {view === 'act' && <ActApp key="act" onExit={home} />}
    </AnimatePresence>
  );
}
