// ══════════════════════════════════════════════════════════
// PixelMeet — useSocket hook
// Manages Socket.IO connection + middleware pipeline
// ══════════════════════════════════════════════════════════
import { useEffect, useRef, useCallback, useMemo } from 'react';
import { io } from 'socket.io-client';
import {
  createPipeline,
  validationMiddleware,
  sanitizeMiddleware,
  rateLimitMiddleware,
  timestampMiddleware,
  loggingMiddleware,
} from '../middleware/middleware.js';

export default function useSocket({
  playerName,
  gameStateRef,
  setChatMessages,
  setUnreadCount,
  chatOpenRef,
  setPlayerCount,
  setScreenShare,
}) {
  const socketRef = useRef(null);

  // ── Build middleware pipeline (stable across renders) ──
  const pipeline = useMemo(() => {
    const p = createPipeline();
    p.use(validationMiddleware);
    p.use(sanitizeMiddleware);
    p.use(rateLimitMiddleware);
    p.use(timestampMiddleware);
    p.use(loggingMiddleware);
    return p;
  }, []);

  // ── Wrapped emit with middleware ──
  const emit = useCallback((event, data) => {
    pipeline.process({ event, data: { ...data } }, (ctx) => {
      socketRef.current?.connected && socketRef.current.emit(ctx.event, ctx.data);
    });
  }, [pipeline]);

  // ── Connect on mount ──
  useEffect(() => {
    console.log('[Socket] creating connection…');
    const socket = io();   // no options — let socket.io auto-detect (matches old working version)
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[Socket] connected:', socket.id);
      socket.emit('player:join', { name: playerName || 'Joueur' });
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket] connect_error:', err.message);
    });

    socket.on('disconnect', (reason) => {
      console.warn('[Socket] disconnected:', reason);
    });

    // ── Init: receive map seed + player list ──
    socket.on('init', (data) => {
      const engine = gameStateRef.current.engine;
      if (!engine) {
        // Buffer init data — engine not ready yet (race condition)
        console.warn('[Socket] init received but engine not ready — buffering');
        gameStateRef.current.pendingInit = { data: { ...data, name: playerName || 'Joueur' }, socketId: socket.id };
        return;
      }

      console.log('[Socket] init received, creating local player');
      // Create local player
      engine.createLocalPlayer({
        id: socket.id,
        name: playerName || 'Joueur',
        x: data.x,
        y: data.y,
        color: data.color,
      });

      // Add existing players
      if (data.players) {
        Object.entries(data.players).forEach(([id, p]) => {
          if (id !== socket.id) engine.addRemotePlayer({ id, ...p });
        });
      }
      setPlayerCount(1 + Object.keys(engine.remotePlayers).length);
    });

    // ── New player joined ──
    socket.on('player:joined', (data) => {
      const engine = gameStateRef.current.engine;
      if (!engine || data.id === socket.id) return;
      engine.addRemotePlayer(data);
      setPlayerCount(1 + Object.keys(engine.remotePlayers).length);
    });

    // ── Player left ──
    socket.on('player:left', (data) => {
      const engine = gameStateRef.current.engine;
      if (!engine) return;
      engine.removeRemotePlayer(data.id);
      setPlayerCount(1 + Object.keys(engine.remotePlayers).length);
    });

    // ── Position update ──
    socket.on('player:moved', (data) => {
      const engine = gameStateRef.current.engine;
      if (!engine || data.id === socket.id) return;
      engine.moveRemotePlayer(data.id, data.x, data.y);
    });

    // ── Peer ID registration ──
    socket.on('player:peer-id', (data) => {
      const engine = gameStateRef.current.engine;
      if (engine?.remotePlayers[data.id]) {
        engine.remotePlayers[data.id].peerId = data.peerId;
      }
    });

    // ── Player renamed ──
    socket.on('player:named', (data) => {
      const engine = gameStateRef.current.engine;
      if (engine) engine.renamePlayer(data.id, data.name);
    });

    // ── Chat message ──
    socket.on('chat:message', (data) => {
      const engine = gameStateRef.current.engine;
      if (engine?.remotePlayers[data.id]) {
        const txt = data.text.length > 60 ? data.text.substring(0, 57) + '...' : data.text;
        engine.remotePlayers[data.id].chatBubble = { text: txt, timestamp: Date.now() };
      }

      setChatMessages(prev => [...prev.slice(-99), {
        id: 'remote-' + Date.now() + '-' + Math.random(),
        name: data.name,
        text: data.text,
        isLocal: false,
        time: new Date(data.timestamp || Date.now()),
      }]);

      if (!chatOpenRef?.current) setUnreadCount(prev => prev + 1);
    });

    // ── Screen share started (info only — actual stream comes via PeerJS) ──
    socket.on('screen:started', (data) => {
      console.log('[Socket] screen share started by', data.name);
    });

    // ── Screen share stopped ──
    socket.on('screen:stopped', (data) => {
      console.log('[Socket] screen share stopped by peer', data.peerId);
      setScreenShare(prev => {
        // Only clear if this is the peer who was sharing
        if (!prev.active) return prev;
        return { active: false, stream: null, name: '' };
      });
    });

    // ── Reconnect handling ──
    socket.on('reconnect', () => {
      console.log('[Socket] reconnected');
      socket.emit('player:join', { name: playerName || 'Joueur' });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playerName]); // eslint-disable-line react-hooks/exhaustive-deps

  return { socketRef, emit };
}
