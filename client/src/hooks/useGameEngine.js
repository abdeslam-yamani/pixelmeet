// ══════════════════════════════════════════════════════════
// PixelMeet — useGameEngine hook
// Manages canvas, GameEngine lifecycle, and position sync
// ══════════════════════════════════════════════════════════
import { useEffect, useRef, useCallback } from 'react';
import GameEngine from '../engine/GameEngine.js';
import { SEND_INTERVAL } from '../engine/constants.js';

export default function useGameEngine({
  emit,
  gameStateRef,
  setPlayerCount,
  setCurrentZone,
}) {
  const canvasRef = useRef(null);
  const lastSendRef = useRef(0);

  // ── Initialise engine once canvas is available ──
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas);
    gameStateRef.current.engine = engine;

    // Position sync callback (throttled via middleware + here)
    engine.onPositionChanged = (x, y) => {
      const now = Date.now();
      if (now - lastSendRef.current < SEND_INTERVAL) return;
      lastSendRef.current = now;
      emit('player:move', { x: Math.round(x), y: Math.round(y) });
    };

    engine.onZoneChanged = (zone) => setCurrentZone(zone);
    engine.onPlayerCountChanged = (count) => setPlayerCount(count);

    engine.start();

    // ── Process buffered init if socket received it before engine was ready ──
    const pending = gameStateRef.current.pendingInit;
    if (pending) {
      console.log('[GameEngine] processing buffered init data');
      const { data, socketId } = pending;
      engine.createLocalPlayer({
        id: socketId,
        name: data.name || 'Joueur',
        x: data.x,
        y: data.y,
        color: data.color,
      });
      if (data.players) {
        Object.entries(data.players).forEach(([id, p]) => {
          if (id !== socketId) engine.addRemotePlayer({ id, ...p });
        });
      }
      setPlayerCount(1 + Object.keys(engine.remotePlayers).length);
      delete gameStateRef.current.pendingInit;
    }

    return () => {
      engine.stop();
      gameStateRef.current.engine = null;
    };
  }, [emit]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Tell engine when chat input is focused ──
  const setChatFocused = useCallback((val) => {
    const engine = gameStateRef.current.engine;
    if (engine) engine.chatInputFocused = val;
  }, [gameStateRef]);

  return { canvasRef, setChatFocused };
}
