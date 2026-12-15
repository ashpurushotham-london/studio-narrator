import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { setSoundEnabled } from '../audio/sfx';
import { loadSettings, saveSettings } from '../storage/storage';
import { PlayScreen } from './PlayScreen';
import { ResultsScreen } from './ResultsScreen';
import { SetupScreen } from './SetupScreen';
import { createGame, loadGame, saveGame, type ActGame } from './game';

/**
 * Act It Out. Game state lives in memory and sessionStorage only (so an accidental refresh keeps the
 * game, but closing the tab or ending the game clears every team, name and score).
 */
export function ActApp({ onExit }: { onExit: () => void }) {
  const [game, setGameState] = useState<ActGame | null>(() => loadGame());
  const [sound, setSound] = useState(() => loadSettings().sound);

  useEffect(() => setSoundEnabled(sound), [sound]);
  useEffect(() => saveGame(game), [game]);

  const toggleSound = useCallback(() => {
    setSound((s) => {
      saveSettings({ ...loadSettings(), sound: !s });
      return !s;
    });
  }, []);

  const clear = () => setGameState(null);
  const exit = () => {
    clear();
    saveGame(null);
    onExit();
  };

  return (
    <AnimatePresence mode="wait">
      {!game ? (
        <SetupScreen key="setup" onBack={exit} onStart={(teams, rounds) => setGameState(createGame(teams, rounds))} />
      ) : game.phase === 'finished' ? (
        <ResultsScreen key="results" game={game} onNewGame={clear} onHome={exit} />
      ) : (
        <PlayScreen key="play" game={game} setGame={setGameState} onQuit={exit} sound={sound} onToggleSound={toggleSound} />
      )}
    </AnimatePresence>
  );
}
