// ══════════════════════════════════════════════════════════
// PixelMeet — GameScreen component
// Main game view: orchestrates all hooks & child components
// ══════════════════════════════════════════════════════════
import { useState, useRef, useCallback, useEffect } from 'react';
import GameCanvas from './GameCanvas.jsx';
import ChatPanel from './ChatPanel.jsx';
import MediaControls from './MediaControls.jsx';
import ScreenShareOverlay from './ScreenShareOverlay.jsx';
import HUD from './HUD.jsx';
import DebugPanel from './DebugPanel.jsx';
import useSocket from '../hooks/useSocket.js';
import useMedia from '../hooks/useMedia.js';
import useWebRTC from '../hooks/useWebRTC.js';
import useGameEngine from '../hooks/useGameEngine.js';

export default function GameScreen({ playerName }) {
  // ── UI state ──
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [playerCount, setPlayerCount] = useState(1);
  const [currentZone, setCurrentZone] = useState('🚶 Couloir');
  const [screenShare, setScreenShare] = useState({ active: false, stream: null, name: '' });

  // Stable ref for chat-open state (avoids re-subscribing socket events)
  const chatOpenRef = useRef(false);
  useEffect(() => { chatOpenRef.current = chatOpen; }, [chatOpen]);

  // ── Shared mutable game state ──
  const gameStateRef = useRef({ engine: null });

  // ── Hooks ──
  const { socketRef, emit } = useSocket({
    playerName,
    gameStateRef,
    setChatMessages,
    setUnreadCount,
    chatOpenRef,
    setPlayerCount,
    setScreenShare,
  });

  const media = useMedia();

  const webrtc = useWebRTC({
    socketRef,
    emit,
    media,
    gameStateRef,
    setScreenShare,
  });

  const { canvasRef, setChatFocused } = useGameEngine({
    emit,
    gameStateRef,
    setPlayerCount,
    setCurrentZone,
  });

  // ── Chat handlers ──
  const handleSendMessage = useCallback(
    (text) => {
      if (!text) return;
      emit('chat:message', { text });
      const engine = gameStateRef.current.engine;
      setChatMessages((prev) => [
        ...prev.slice(-99),
        {
          id: `local-${Date.now()}`,
          name: engine?.localPlayer?.name || playerName,
          text,
          isLocal: true,
          time: new Date(),
        },
      ]);
      if (engine?.localPlayer) {
        engine.localPlayer.chatBubble = {
          text: text.length > 60 ? text.substring(0, 57) + '...' : text,
          timestamp: Date.now(),
        };
      }
    },
    [emit, playerName],
  );

  const toggleChat = useCallback(() => {
    setChatOpen((prev) => {
      if (!prev) setUnreadCount(0);
      return !prev;
    });
  }, []);

  // ── Keyboard shortcut for chat (Enter) ──
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter' && !chatOpen) {
        e.preventDefault();
        toggleChat();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen, toggleChat]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0a1a]">
      {/* Game canvas */}
      <GameCanvas ref={canvasRef} />

      {/* HUD overlay */}
      <HUD zone={currentZone} playerCount={playerCount} playerName={playerName} />

      {/* Media controls (bottom center) */}
      <MediaControls
        media={media}
        webrtc={webrtc}
        screenShareActive={screenShare.active}
      />

      {/* Chat panel (slide-in from right) */}
      <ChatPanel
        open={chatOpen}
        messages={chatMessages}
        unreadCount={unreadCount}
        onToggle={toggleChat}
        onSend={handleSendMessage}
        onFocusChange={setChatFocused}
      />

      {/* Screen share overlay */}
      {screenShare.stream && (
        <ScreenShareOverlay
          stream={screenShare.stream}
          name={screenShare.name}
          onClose={() => setScreenShare({ active: false, stream: null, name: '' })}
        />
      )}

      {/* Debug panel (F2) */}
      <DebugPanel
        socketRef={socketRef}
        gameStateRef={gameStateRef}
        media={media}
        webrtc={webrtc}
      />
    </div>
  );
}
