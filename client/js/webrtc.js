// ============================================================
// PixelMeet — webrtc.js — Gestion PeerJS + flux média
// ============================================================
// Gère les connexions WebRTC P2P via PeerJS :
// - Création de l'instance Peer
// - Appels sortants / entrants
// - Stockage des streams distants
// - Nettoyage des connexions
// ============================================================

const WebRTC = (() => {
  let peer = null;
  let myPeerId = null;
  let mySocketId = null;

  const peerConnections = {};
  const _pendingStreams = {};

  // ── Initialisation PeerJS ──────────────────────────────────

  function initWebRTC(onPeerOpen) {
    mySocketId = Network.getMyId();

    const isSecure = window.location.protocol === 'https:';
    const peerPort = parseInt(window.location.port) || (isSecure ? 443 : 80);

    console.log('[WEBRTC] Init PeerJS →', window.location.hostname + ':' + peerPort, isSecure ? '(wss)' : '(ws)');

    peer = new Peer(undefined, {
      host: window.location.hostname,
      port: peerPort,
      path: '/peerjs',
      secure: isSecure,
      debug: 2,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          // TURN-over-TCP via le multiplexeur sur port 80
          // Le mux TCP distingue TLS (HTTPS) de STUN/TURN par le 1er octet
          {
            urls: 'turn:' + window.location.hostname + ':80?transport=tcp',
            username: 'pixelmeet',
            credential: 'pixelmeet123',
          },
        ],
      },
    });

    peer.on('open', (id) => {
      myPeerId = id;
      console.log('[WEBRTC] ✓ PeerJS OPEN, peerId:', id);
      if (onPeerOpen) onPeerOpen(id);
    });

    // ── Appel entrant ──
    peer.on('call', (call) => {
      // Vérifier si c'est un appel de screen share
      if (call.metadata && call.metadata.type === 'screenshare') {
        console.log('[WEBRTC] 🖥 Screen share ENTRANT de peerId:', call.peer);
        if (typeof ScreenShare !== 'undefined' && ScreenShare.handleIncomingScreenShare) {
          ScreenShare.handleIncomingScreenShare(call);
        }
        return;
      }
      console.log('[WEBRTC] 📞 Appel ENTRANT de peerId:', call.peer);
      handleIncomingCall(call);
    });

    // ── Data connection entrante (test de signaling) ──
    peer.on('connection', (dataConn) => {
      console.log('[WEBRTC] 📡 Data connection entrante de:', dataConn.peer);
      dataConn.on('open', () => {
        console.log('[WEBRTC] ✓ Data conn ouverte (entrant):', dataConn.peer);
        dataConn.on('data', (data) => {
          console.log('[WEBRTC] 📨 Data reçue:', data);
          if (data === 'ping') dataConn.send('pong');
        });
      });
    });

    peer.on('error', (err) => {
      console.error('[WEBRTC] ✗ Erreur PeerJS:', err.type, '-', err.message || err);
      if (err.type === 'network' || err.type === 'server-error') {
        setTimeout(() => {
          if (peer && !peer.destroyed) {
            console.log('[WEBRTC] Reconnexion PeerJS...');
            peer.reconnect();
          }
        }, 3000);
      }
    });

    peer.on('disconnected', () => {
      console.warn('[WEBRTC] ⚠ PeerJS DISCONNECTED');
      if (peer && !peer.destroyed) {
        setTimeout(() => peer.reconnect(), 1000);
      }
    });

    peer.on('close', () => {
      console.warn('[WEBRTC] PeerJS CLOSED');
    });
  }

  // ── Appel entrant ────────────────────────────────────────

  function handleIncomingCall(call) {
    const localStream = Media.getLocalStream();

    if (localStream) {
      call.answer(localStream);
      console.log('[WEBRTC] ✓ Répondu avec stream (v:' +
        localStream.getVideoTracks().length + ' a:' +
        localStream.getAudioTracks().length + ')');
    } else {
      console.warn('[WEBRTC] ⚠ Répondu SANS stream local!');
      call.answer();
    }

    // Trouver le playerId
    const playerId = findPlayerByPeerId(call.peer);
    console.log('[WEBRTC] Appel entrant → playerId résolu:', playerId || 'INCONNU');

    if (playerId) {
      if (!peerConnections[playerId]) {
        peerConnections[playerId] = _newConn(call.peer);
      }
      peerConnections[playerId].call = call;
      peerConnections[playerId].callStartTime = Date.now();
    }

    _monitorCallICE(call, 'entrant', playerId);

    call.on('stream', (remoteStream) => {
      const resolvedId = playerId || findPlayerByPeerId(call.peer);
      console.log('[WEBRTC] ✓✓ STREAM REÇU (entrant)! peerId:', call.peer,
        '→ playerId:', resolvedId,
        '| v:', remoteStream.getVideoTracks().length,
        '| a:', remoteStream.getAudioTracks().length);

      if (resolvedId) {
        storeConnection(resolvedId, call.peer, call, remoteStream);
      } else {
        console.warn('[WEBRTC] ⚠ peerId inconnu, stocké en attente:', call.peer);
        _pendingStreams[call.peer] = { call, remoteStream };
      }
    });

    call.on('close', () => {
      console.log('[WEBRTC] Appel fermé (entrant) de:', call.peer);
    });

    call.on('error', (err) => {
      console.error('[WEBRTC] ✗ Erreur appel entrant:', err);
    });
  }

  // ── Appel sortant ────────────────────────────────────────

  function connectToPeer(playerId, peerId) {
    // Déjà connecté avec stream actif → skip
    if (peerConnections[playerId] && peerConnections[playerId].call && peerConnections[playerId].remoteStream) {
      return;
    }

    // Appel en cours → vérifier timeout
    if (peerConnections[playerId] && peerConnections[playerId].call && !peerConnections[playerId].remoteStream) {
      const elapsed = Date.now() - (peerConnections[playerId].callStartTime || 0);
      if (elapsed < 15000) {
        return; // ICE en cours, attendre
      }
      console.log('[WEBRTC] ⏱ Timeout appel après', Math.round(elapsed/1000), 's →', playerId);
      try { peerConnections[playerId].call.close(); } catch(e) {}
      peerConnections[playerId].call = null;
      peerConnections[playerId].callStartTime = null;
    }

    if (!peer) { console.warn('[WEBRTC] peer est null'); return; }
    if (peer.destroyed) { console.warn('[WEBRTC] peer est détruit'); return; }
    if (peer.disconnected) {
      console.warn('[WEBRTC] peer déconnecté, reconnexion...');
      peer.reconnect();
      return;
    }
    if (!myPeerId) { console.warn('[WEBRTC] myPeerId pas encore attribué'); return; }

    console.log('[WEBRTC] ▶ APPEL SORTANT →', playerId, '(peerId:', peerId + ')');

    const localStream = Media.getLocalStream();
    if (localStream) {
      console.log('[WEBRTC]   stream local: v:' + localStream.getVideoTracks().length +
        ' a:' + localStream.getAudioTracks().length);
    } else {
      console.warn('[WEBRTC]   ⚠ PAS de stream local!');
    }

    const streamToSend = localStream || new MediaStream();
    const call = peer.call(peerId, streamToSend);

    if (!call) {
      console.error('[WEBRTC] ✗✗ peer.call() a retourné null/undefined !');
      console.error('[WEBRTC]   peer.open:', peer.open, 'peer.id:', peer.id);
      return;
    }

    console.log('[WEBRTC] ✓ Appel créé, en attente du stream distant...');

    if (!peerConnections[playerId]) {
      peerConnections[playerId] = _newConn(peerId);
    }
    peerConnections[playerId].call = call;
    peerConnections[playerId].callStartTime = Date.now();

    _monitorCallICE(call, 'sortant', playerId);

    call.on('stream', (remoteStream) => {
      console.log('[WEBRTC] ✓✓ STREAM REÇU (sortant)! de:', playerId,
        '| v:', remoteStream.getVideoTracks().length,
        '| a:', remoteStream.getAudioTracks().length);
      storeConnection(playerId, peerId, call, remoteStream);
    });

    call.on('close', () => {
      console.log('[WEBRTC] Appel fermé (sortant):', playerId);
    });

    call.on('error', (err) => {
      console.error('[WEBRTC] ✗ Erreur appel sortant:', err);
    });
  }

  // ── Test de signaling PeerJS (data connection) ──────────

  function testSignaling(peerId) {
    if (!peer || !peer.open) {
      console.error('[WEBRTC] Test impossible: peer non ouvert');
      return;
    }
    console.log('[WEBRTC] 🧪 Test signaling → peerId:', peerId);
    const dataConn = peer.connect(peerId, { reliable: true });

    const timeout = setTimeout(() => {
      console.error('[WEBRTC] ✗ Test signaling TIMEOUT (5s) pour', peerId);
    }, 5000);

    dataConn.on('open', () => {
      console.log('[WEBRTC] ✓ Test signaling: DATA CONNECTION OUVERTE vers', peerId);
      dataConn.send('ping');
      clearTimeout(timeout);
    });

    dataConn.on('data', (data) => {
      console.log('[WEBRTC] ✓ Test signaling: réponse:', data);
    });

    dataConn.on('error', (err) => {
      console.error('[WEBRTC] ✗ Test signaling ERREUR:', err);
      clearTimeout(timeout);
    });

    return dataConn;
  }

  // ── Stockage de connexion ─────────────────────────────────

  function storeConnection(playerId, peerId, call, remoteStream) {
    if (!peerConnections[playerId]) {
      peerConnections[playerId] = _newConn(peerId);
    }

    peerConnections[playerId].call = call;
    peerConnections[playerId].remoteStream = remoteStream;
    peerConnections[playerId].videoActive = true;
    peerConnections[playerId].callStartTime = null;

    // Créer/mettre à jour l'élément audio
    if (!peerConnections[playerId].audioEl) {
      const audioEl = document.createElement('audio');
      audioEl.srcObject = remoteStream;
      audioEl.volume = 0;
      audioEl.muted = true;
      audioEl.setAttribute('playsinline', '');
      document.body.appendChild(audioEl);
      peerConnections[playerId].audioEl = audioEl;
      console.log('[WEBRTC] Élément audio créé pour', playerId);
    } else {
      peerConnections[playerId].audioEl.srcObject = remoteStream;
    }

    // Appliquer le stream au Player distant
    const remotePlayers = Game.getRemotePlayers();
    if (remotePlayers[playerId]) {
      remotePlayers[playerId].setRemoteStream(remoteStream);
      console.log('[WEBRTC] ✓ Stream appliqué au Player', playerId);
    } else {
      console.warn('[WEBRTC] ⚠ Player', playerId, 'introuvable dans Game');
    }

    console.log('[WEBRTC] ✓ Connexion complète avec', playerId);

    // Notifier le module de screen share
    if (typeof ScreenShare !== 'undefined' && ScreenShare.onPeerConnected) {
      ScreenShare.onPeerConnected(playerId, peerConnections[playerId].peerId);
    }
  }

  // ── Register / Disconnect ──────────────────────────────────

  function registerPeer(playerId, peerId) {
    if (!peerConnections[playerId]) {
      peerConnections[playerId] = _newConn(peerId);
    } else {
      peerConnections[playerId].peerId = peerId;
    }

    // Vérifier streams en attente
    if (_pendingStreams[peerId]) {
      console.log('[WEBRTC] Stream en attente trouvé pour', peerId, '→ association');
      const { call, remoteStream } = _pendingStreams[peerId];
      storeConnection(playerId, peerId, call, remoteStream);
      delete _pendingStreams[peerId];
    }

    console.log('[WEBRTC] Peer enregistré:', playerId, '→', peerId);
  }

  function disconnectPeer(playerId) {
    const conn = peerConnections[playerId];
    if (!conn) return;

    if (conn.call) {
      try { conn.call.close(); } catch(e) {}
    }
    if (conn.audioEl) {
      conn.audioEl.pause();
      conn.audioEl.srcObject = null;
      if (conn.audioEl.parentNode) conn.audioEl.parentNode.removeChild(conn.audioEl);
    }

    const remotePlayers = Game.getRemotePlayers();
    if (remotePlayers[playerId]) remotePlayers[playerId].clearRemoteStream();

    delete peerConnections[playerId];
    console.log('[WEBRTC] Peer déconnecté:', playerId);
  }

  function destroyWebRTC() {
    for (const playerId in peerConnections) disconnectPeer(playerId);
    if (peer) { try { peer.destroy(); } catch(e) {} peer = null; }
    Media.stopAllTracks();
    console.log('[WEBRTC] WebRTC détruit');
  }

  // ── Helpers ──────────────────────────────────────────────

  function _newConn(peerId) {
    return {
      peerId, call: null, remoteStream: null,
      audioEl: null, videoActive: false, callStartTime: null,
    };
  }

  function _monitorCallICE(call, direction, playerId) {
    try {
      const pc = call.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          console.log(`[WEBRTC] ICE (${direction}): ${pc.iceConnectionState} pour ${playerId || '?'}`);
        });
        pc.addEventListener('connectionstatechange', () => {
          console.log(`[WEBRTC] CONN (${direction}): ${pc.connectionState} pour ${playerId || '?'}`);
        });
        pc.addEventListener('signalingstatechange', () => {
          console.log(`[WEBRTC] SIGNAL (${direction}): ${pc.signalingState} pour ${playerId || '?'}`);
        });
        pc.addEventListener('icegatheringstatechange', () => {
          console.log(`[WEBRTC] ICE-GATHER (${direction}): ${pc.iceGatheringState}`);
        });
        pc.addEventListener('icecandidate', (e) => {
          if (e.candidate) {
            console.log(`[WEBRTC] ICE-CAND (${direction}): ${e.candidate.type} ${e.candidate.protocol} ${e.candidate.address || ''}`);
          } else {
            console.log(`[WEBRTC] ICE-CAND (${direction}): gathering complete`);
          }
        });
      } else {
        console.warn(`[WEBRTC] ⚠ peerConnection est null sur l'appel ${direction}!`);
      }
    } catch(e) {
      console.warn('[WEBRTC] Impossible de monitorer ICE:', e.message);
    }
  }

  function findPlayerByPeerId(peerId) {
    for (const pid in peerConnections) {
      if (peerConnections[pid].peerId === peerId) return pid;
    }
    if (typeof Game !== 'undefined') {
      const rp = Game.getRemotePlayers();
      for (const id in rp) {
        if (rp[id].peerId === peerId) return id;
      }
    }
    return null;
  }

  function shouldInitiateCall(myId, theirId) {
    return myId < theirId;
  }

  function isCallPending(playerId) {
    const c = peerConnections[playerId];
    return !!(c && c.call && !c.remoteStream && c.callStartTime);
  }

  function isConnected(playerId) {
    const c = peerConnections[playerId];
    return !!(c && c.call && c.remoteStream);
  }

  function getPeerState() {
    return {
      peerId: myPeerId,
      status: peer ? (peer.open ? 'open' : (peer.disconnected ? 'disconnected' : 'connecting')) : 'null',
      destroyed: peer ? peer.destroyed : true,
    };
  }

  function _getPeer() { return peer; }
  function getPeerConnections() { return peerConnections; }
  function getRemoteStream(pid) { return peerConnections[pid]?.remoteStream || null; }
  function getAudioElement(pid) { return peerConnections[pid]?.audioEl || null; }

  return {
    initWebRTC,
    connectToPeer,
    registerPeer,
    disconnectPeer,
    destroyWebRTC,
    getRemoteStream,
    getPeerConnections,
    getAudioElement,
    shouldInitiateCall,
    isCallPending,
    isConnected,
    findPlayerByPeerId,
    getPeerState,
    testSignaling,
    _getPeer,
  };
})();

window.WebRTC = WebRTC;
