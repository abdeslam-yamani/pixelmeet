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

  /**
   * Structure des connexions peer
   * {
   *   [playerId]: {
   *     peerId: string,
   *     call: MediaConnection | null,
   *     remoteStream: MediaStream | null,
   *     audioEl: HTMLAudioElement | null,
   *     videoActive: boolean
   *   }
   * }
   */
  const peerConnections = {};

  /**
   * Initialise PeerJS
   * Utilise le serveur PeerJS local intégré au serveur Express
   * @param {function} onPeerOpen - Callback appelé quand le peer est prêt
   */
  function initWebRTC(onPeerOpen) {
    mySocketId = Network.getMyId();

    // Utiliser le serveur PeerJS local
    peer = new Peer(undefined, {
      host: window.location.hostname,
      port: window.location.port || 3000,
      path: '/peerjs',
    });

    peer.on('open', (id) => {
      myPeerId = id;
      console.log('[WEBRTC] PeerJS ouvert, peerId:', id);
      if (onPeerOpen) onPeerOpen(id);
    });

    // Appel entrant
    peer.on('call', (call) => {
      console.log('[WEBRTC] Appel entrant de:', call.peer);
      handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      console.error('[WEBRTC] Erreur PeerJS:', err.type, err.message);
    });

    peer.on('disconnected', () => {
      console.warn('[WEBRTC] PeerJS déconnecté, tentative de reconnexion...');
      if (peer && !peer.destroyed) {
        peer.reconnect();
      }
    });
  }

  /**
   * Gère un appel entrant
   * @param {MediaConnection} call
   */
  function handleIncomingCall(call) {
    const localStream = Media.getLocalStream();

    // Répondre avec notre stream local (ou un stream vide)
    if (localStream) {
      call.answer(localStream);
    } else {
      // Répondre sans stream (audio/vidéo désactivés)
      call.answer();
    }

    call.on('stream', (remoteStream) => {
      console.log('[WEBRTC] Stream reçu (entrant) de peerId:', call.peer);

      // Trouver le playerId correspondant à ce peerId
      const playerId = findPlayerByPeerId(call.peer);

      if (playerId) {
        storeConnection(playerId, call.peer, call, remoteStream);
      } else {
        console.warn('[WEBRTC] Appel entrant de peerId inconnu:', call.peer);
        // Stocker temporairement et associer plus tard
        _pendingStreams[call.peer] = { call, remoteStream };
      }
    });

    call.on('close', () => {
      console.log('[WEBRTC] Appel fermé (entrant) de:', call.peer);
    });

    call.on('error', (err) => {
      console.error('[WEBRTC] Erreur appel entrant:', err);
    });
  }

  // Streams en attente d'association
  const _pendingStreams = {};

  /**
   * Trouve le playerId (socketId) associé à un peerId
   * @param {string} peerId
   * @returns {string|null}
   */
  function findPlayerByPeerId(peerId) {
    // Chercher dans peerConnections
    for (const playerId in peerConnections) {
      if (peerConnections[playerId].peerId === peerId) {
        return playerId;
      }
    }

    // Chercher dans les joueurs distants du jeu
    const remotePlayers = Game.getRemotePlayers();
    for (const id in remotePlayers) {
      if (remotePlayers[id].peerId === peerId) {
        return id;
      }
    }

    return null;
  }

  /**
   * Appelle un joueur distant via PeerJS
   * @param {string} playerId - Socket ID du joueur distant
   * @param {string} peerId - PeerJS ID du joueur distant
   */
  function connectToPeer(playerId, peerId) {
    // Vérifier qu'on n'est pas déjà connecté
    if (peerConnections[playerId] && peerConnections[playerId].call) {
      console.log('[WEBRTC] Déjà connecté à', playerId);
      return;
    }

    if (!peer || peer.destroyed) {
      console.warn('[WEBRTC] Peer non initialisé, impossible d\'appeler');
      return;
    }

    console.log('[WEBRTC] Appel de', playerId, 'peerId:', peerId);

    const localStream = Media.getLocalStream();
    let call;

    if (localStream) {
      call = peer.call(peerId, localStream);
    } else {
      // Appeler sans stream (créer un stream vide)
      const emptyStream = new MediaStream();
      call = peer.call(peerId, emptyStream);
    }

    if (!call) {
      console.error('[WEBRTC] Échec de l\'appel à', peerId);
      return;
    }

    // Initialiser la connexion
    if (!peerConnections[playerId]) {
      peerConnections[playerId] = {
        peerId: peerId,
        call: null,
        remoteStream: null,
        audioEl: null,
        videoActive: false,
      };
    }
    peerConnections[playerId].call = call;

    call.on('stream', (remoteStream) => {
      console.log('[WEBRTC] Stream reçu (sortant) de:', playerId);
      storeConnection(playerId, peerId, call, remoteStream);
    });

    call.on('close', () => {
      console.log('[WEBRTC] Appel fermé (sortant):', playerId);
    });

    call.on('error', (err) => {
      console.error('[WEBRTC] Erreur appel sortant:', err);
    });
  }

  /**
   * Stocke une connexion et configure l'élément audio
   */
  function storeConnection(playerId, peerId, call, remoteStream) {
    if (!peerConnections[playerId]) {
      peerConnections[playerId] = {
        peerId: peerId,
        call: null,
        remoteStream: null,
        audioEl: null,
        videoActive: false,
      };
    }

    peerConnections[playerId].call = call;
    peerConnections[playerId].remoteStream = remoteStream;
    peerConnections[playerId].videoActive = true;

    // Créer l'élément audio (volume contrôlé par proximity.js)
    if (!peerConnections[playerId].audioEl) {
      const audioEl = document.createElement('audio');
      audioEl.srcObject = remoteStream;
      audioEl.volume = 0;   // Volume initial à 0 (géré par proximité)
      audioEl.muted = true;  // Muté initialement
      audioEl.setAttribute('playsinline', '');
      document.body.appendChild(audioEl);
      peerConnections[playerId].audioEl = audioEl;
    } else {
      peerConnections[playerId].audioEl.srcObject = remoteStream;
    }

    // Mettre à jour le Player distant avec le stream
    const remotePlayers = Game.getRemotePlayers();
    if (remotePlayers[playerId]) {
      remotePlayers[playerId].setRemoteStream(remoteStream);
    }

    console.log('[WEBRTC] Connexion stockée pour', playerId);
  }

  /**
   * Enregistre un peer ID sans établir de connexion
   * (la connexion sera déclenchée par la proximité)
   * @param {string} playerId
   * @param {string} peerId
   */
  function registerPeer(playerId, peerId) {
    if (!peerConnections[playerId]) {
      peerConnections[playerId] = {
        peerId: peerId,
        call: null,
        remoteStream: null,
        audioEl: null,
        videoActive: false,
      };
    } else {
      peerConnections[playerId].peerId = peerId;
    }

    // Vérifier s'il y a un stream en attente pour ce peerId
    if (_pendingStreams[peerId]) {
      const { call, remoteStream } = _pendingStreams[peerId];
      storeConnection(playerId, peerId, call, remoteStream);
      delete _pendingStreams[peerId];
    }

    console.log('[WEBRTC] Peer enregistré:', playerId, '→', peerId);
  }

  /**
   * Déconnecte un peer
   * @param {string} playerId
   */
  function disconnectPeer(playerId) {
    const conn = peerConnections[playerId];
    if (!conn) return;

    // Fermer l'appel
    if (conn.call) {
      try { conn.call.close(); } catch (e) { /* ignore */ }
    }

    // Supprimer l'élément audio du DOM
    if (conn.audioEl) {
      conn.audioEl.pause();
      conn.audioEl.srcObject = null;
      if (conn.audioEl.parentNode) {
        conn.audioEl.parentNode.removeChild(conn.audioEl);
      }
    }

    // Nettoyer le Player distant
    const remotePlayers = Game.getRemotePlayers();
    if (remotePlayers[playerId]) {
      remotePlayers[playerId].clearRemoteStream();
    }

    delete peerConnections[playerId];
    console.log('[WEBRTC] Peer déconnecté:', playerId);
  }

  /**
   * Détruit complètement WebRTC (à la fermeture)
   */
  function destroyWebRTC() {
    // Déconnecter tous les peers
    for (const playerId in peerConnections) {
      disconnectPeer(playerId);
    }

    // Détruire l'instance Peer
    if (peer) {
      try { peer.destroy(); } catch (e) { /* ignore */ }
      peer = null;
    }

    // Arrêter les médias locaux
    Media.stopAllTracks();

    console.log('[WEBRTC] WebRTC détruit');
  }

  /**
   * Retourne le stream distant d'un joueur
   * @param {string} playerId
   * @returns {MediaStream|null}
   */
  function getRemoteStream(playerId) {
    return peerConnections[playerId]?.remoteStream || null;
  }

  /**
   * Retourne l'objet peerConnections (lecture)
   */
  function getPeerConnections() {
    return peerConnections;
  }

  /**
   * Retourne l'élément audio d'un joueur
   * @param {string} playerId
   * @returns {HTMLAudioElement|null}
   */
  function getAudioElement(playerId) {
    return peerConnections[playerId]?.audioEl || null;
  }

  /**
   * Détermine si ce client doit initier l'appel
   * Convention : le socketId "le plus petit" initie l'appel
   * @param {string} myId
   * @param {string} theirId
   * @returns {boolean}
   */
  function shouldInitiateCall(myId, theirId) {
    return myId < theirId;
  }

  /**
   * Vérifie si on a une connexion active avec un joueur
   * @param {string} playerId
   * @returns {boolean}
   */
  function isConnected(playerId) {
    const conn = peerConnections[playerId];
    return conn && conn.call && conn.remoteStream !== null;
  }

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
    isConnected,
    findPlayerByPeerId,
  };
})();

// Export global
window.WebRTC = WebRTC;
