// ══════════════════════════════════════════════════════════
// PixelMeet — useWebRTC hook
// Manages PeerJS connections, media/data channels, proximity
// ══════════════════════════════════════════════════════════
import { useEffect, useRef, useCallback, useState } from 'react';
import Peer from 'peerjs';
import {
  CONNECT_RANGE, DISCONNECT_RANGE, VIDEO_RANGE, FULL_AUDIO_RANGE,
  MAX_CONNECTIONS,
} from '../engine/constants.js';

export default function useWebRTC({ socketRef, emit, media, gameStateRef, setScreenShare }) {
  const peerRef = useRef(null);
  const connectionsRef = useRef({});     // { peerId: { call, dataConn } }
  const [activeConns, setActiveConns] = useState(0);
  const proximityTimerRef = useRef(null);

  // ── Initialise PeerJS ──
  useEffect(() => {
    if (!media.mediaReady) return;

    const isSecure = window.location.protocol === 'https:';
    const peerPort = parseInt(window.location.port) || (isSecure ? 443 : 80);

    const peer = new Peer(undefined, {
      host: window.location.hostname,
      port: peerPort,
      path: '/peerjs',
      secure: isSecure,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          {
            urls: 'turn:' + window.location.hostname + ':' + peerPort + '?transport=tcp',
            username: 'pixelmeet',
            credential: 'pixelmeet123',
          },
        ],
      },
      debug: 0,
    });

    peer.on('open', (id) => {
      console.log('[Peer] open:', id);
      peerRef.current = peer;
      socketRef.current?.emit('player:peer-id', { peerId: id });
    });

    // ── Incoming call ──
    peer.on('call', (call) => {
      if (Object.keys(connectionsRef.current).length >= MAX_CONNECTIONS) {
        call.close(); return;
      }
      call.answer(media.streamRef.current);
      _setupCall(call);
    });

    // ── Incoming data connection ──
    peer.on('connection', (conn) => {
      _setupDataConn(conn);
    });

    peer.on('error', (err) => {
      console.warn('[Peer] error:', err.type, err.message);
    });

    // ── Proximity check interval ──
    proximityTimerRef.current = setInterval(() => _proximityCheck(), 200);

    return () => {
      clearInterval(proximityTimerRef.current);
      Object.values(connectionsRef.current).forEach(c => {
        c.call?.close();
        c.dataConn?.close();
      });
      connectionsRef.current = {};
      peer.destroy();
      peerRef.current = null;
    };
  }, [media.mediaReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Setup call (shared for incoming/outgoing) ──
  function _setupCall(call) {
    const remotePeerId = call.peer;
    if (!connectionsRef.current[remotePeerId]) connectionsRef.current[remotePeerId] = {};
    connectionsRef.current[remotePeerId].call = call;
    setActiveConns(Object.keys(connectionsRef.current).length);

    call.on('stream', (remoteStream) => {
      // Map peerId → socketId
      const engine = gameStateRef.current.engine;
      if (!engine) return;
      const player = _findPlayerByPeerId(engine, remotePeerId);
      if (player) {
        player.setRemoteStream(remoteStream);
      }
    });

    call.on('close', () => {
      _cleanupPeer(remotePeerId);
    });

    call.on('error', () => {
      _cleanupPeer(remotePeerId);
    });
  }

  // ── Setup data channel ──
  function _setupDataConn(conn) {
    const remotePeerId = conn.peer;
    if (!connectionsRef.current[remotePeerId]) connectionsRef.current[remotePeerId] = {};
    connectionsRef.current[remotePeerId].dataConn = conn;

    conn.on('data', (data) => {
      // Handle data channel messages
      if (data.type === 'screen-share-stream') {
        // screen share is handled via call, this is just metadata
      }
    });

    conn.on('close', () => {
      if (connectionsRef.current[remotePeerId]) {
        delete connectionsRef.current[remotePeerId].dataConn;
      }
    });
  }

  // ── Find player by peer ID ──
  function _findPlayerByPeerId(engine, peerId) {
    if (engine.localPlayer?.peerId === peerId) return engine.localPlayer;
    for (const id in engine.remotePlayers) {
      if (engine.remotePlayers[id].peerId === peerId) return engine.remotePlayers[id];
    }
    return null;
  }

  // ── Cleanup peer connection ──
  function _cleanupPeer(peerId) {
    const engine = gameStateRef.current.engine;
    if (engine) {
      const player = _findPlayerByPeerId(engine, peerId);
      if (player) player.clearRemoteStream();
    }
    if (connectionsRef.current[peerId]) {
      connectionsRef.current[peerId].call?.close();
      connectionsRef.current[peerId].dataConn?.close();
      delete connectionsRef.current[peerId];
    }
    setActiveConns(Object.keys(connectionsRef.current).length);
  }

  // ── Proximity check: connect/disconnect peers based on distance ──
  function _proximityCheck() {
    const engine = gameStateRef.current.engine;
    const peer = peerRef.current;
    if (!engine?.localPlayer || !peer?.open) return;

    const lx = engine.localPlayer.x;
    const ly = engine.localPlayer.y;

    for (const id in engine.remotePlayers) {
      const rp = engine.remotePlayers[id];
      if (!rp.peerId) continue;

      const dx = rp.x - lx;
      const dy = rp.y - ly;
      const dist = Math.sqrt(dx * dx + dy * dy);

      const isConnected = !!connectionsRef.current[rp.peerId]?.call;

      if (!isConnected && dist < CONNECT_RANGE) {
        if (Object.keys(connectionsRef.current).length >= MAX_CONNECTIONS) continue;
        _connectToPeer(rp.peerId);
      }

      if (isConnected) {
        if (dist > DISCONNECT_RANGE) {
          _cleanupPeer(rp.peerId);
          continue;
        }

        // Adjust video visibility + audio volume
        rp.showVideo = dist < VIDEO_RANGE;
        rp.videoOpacity = rp.showVideo ? 1.0 : 0;
        const volume = dist < FULL_AUDIO_RANGE ? 1.0
          : Math.max(0, 1 - (dist - FULL_AUDIO_RANGE) / (DISCONNECT_RANGE - FULL_AUDIO_RANGE));

        if (rp.remoteStream) {
          rp.remoteStream.getAudioTracks().forEach(t => { t.enabled = volume > 0.05; });
          // Adjust audio volume via AudioContext if available
          _setVolume(rp.peerId, volume);
        }
      }
    }

    // Also update local player video status
    const hasIncoming = Object.keys(connectionsRef.current).length > 0;
    engine.localPlayer.showVideo = hasIncoming;
    engine.localPlayer.videoOpacity = hasIncoming ? 1.0 : 0;

    // Apply local stream to local player for self-view
    if (hasIncoming && !engine.localPlayer.videoEl && media.streamRef.current) {
      engine.localPlayer.setRemoteStream(media.streamRef.current);
    } else if (!hasIncoming && engine.localPlayer.videoEl) {
      engine.localPlayer.clearRemoteStream();
    }
  }

  // ── Audio volume control via GainNode ──
  const audioCtxRef = useRef(null);
  const gainNodesRef = useRef({});

  function _setVolume(peerId, volume) {
    if (!audioCtxRef.current) {
      try { audioCtxRef.current = new AudioContext(); } catch { return; }
    }
    if (!gainNodesRef.current[peerId]) {
      const conn = connectionsRef.current[peerId];
      if (!conn?.call) return;
      const engine = gameStateRef.current.engine;
      const player = _findPlayerByPeerId(engine, peerId);
      if (!player?.remoteStream) return;
      try {
        const source = audioCtxRef.current.createMediaStreamSource(player.remoteStream);
        const gain = audioCtxRef.current.createGain();
        source.connect(gain);
        gain.connect(audioCtxRef.current.destination);
        gainNodesRef.current[peerId] = gain;
      } catch { return; }
    }
    if (gainNodesRef.current[peerId]) {
      gainNodesRef.current[peerId].gain.value = Math.max(0, Math.min(1, volume));
    }
  }

  // ── Connect to a peer: call + data channel ──
  function _connectToPeer(peerId) {
    const peer = peerRef.current;
    if (!peer?.open || connectionsRef.current[peerId]) return;
    console.log('[Peer] connecting to', peerId);

    // Media call
    const call = peer.call(peerId, media.streamRef.current);
    if (!call) return;
    _setupCall(call);

    // Data channel
    const dataConn = peer.connect(peerId, { reliable: true });
    _setupDataConn(dataConn);
  }

  // ── Screen sharing ──
  const startScreenShare = useCallback(async () => {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' }, audio: false,
      });
      const screenTrack = screenStream.getVideoTracks()[0];

      // Replace video track in all active calls
      for (const peerId in connectionsRef.current) {
        const call = connectionsRef.current[peerId].call;
        if (!call?.peerConnection) continue;
        const sender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
      }

      socketRef.current?.emit('screen:started', {
        peerId: peerRef.current?.id,
        name: gameStateRef.current.engine?.localPlayer?.name,
      });

      screenTrack.onended = () => stopScreenShare();
      setScreenShare({ active: true, stream: screenStream, name: 'Vous' });
      return true;
    } catch (err) {
      console.warn('[Screen] share failed:', err);
      return false;
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stopScreenShare = useCallback(() => {
    // Restore camera track
    const videoTrack = media.streamRef.current?.getVideoTracks()[0];
    for (const peerId in connectionsRef.current) {
      const call = connectionsRef.current[peerId].call;
      if (!call?.peerConnection || !videoTrack) continue;
      const sender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(videoTrack);
    }
    socketRef.current?.emit('screen:stopped', { peerId: peerRef.current?.id });
    setScreenShare({ active: false, stream: null, name: '' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    peerRef,
    connectionsRef,
    activeConns,
    startScreenShare,
    stopScreenShare,
  };
}
