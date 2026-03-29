import { useState } from 'react';
import WelcomeScreen from './components/WelcomeScreen';
import GameScreen from './components/GameScreen';

export default function App() {
  const [playerName, setPlayerName] = useState('');
  const [joined, setJoined] = useState(false);

  const handleJoin = (name) => {
    setPlayerName(name || 'Joueur');
    setJoined(true);
  };

  return joined ? (
    <GameScreen playerName={playerName} />
  ) : (
    <WelcomeScreen onJoin={handleJoin} />
  );
}
