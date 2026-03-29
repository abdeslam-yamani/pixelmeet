// ============================================================
// PixelMeet — network.js — Connexion Socket.IO
// ============================================================
// Gère la connexion au serveur, l'envoi/réception des events
// de mouvement, et la synchronisation des joueurs.
// ============================================================

const Network = (() => {
  let socket = null;
  let myId = null;
  let lastSendTime = 0;
  const SEND_INTERVAL = 66; // ~15 fps en ms

  // Callbacks configurés par main.js
  let callbacks = {
    onInit: null,
    onPlayerJoined: null,
    onPlayerMoved: null,
    onPlayerLeft: null,
    onPlayerNamed: null,
    onPeerRegistered: null,
    onChatMessage: null,
    onScreenShareState: null,
  };

  /**
   * Se connecte au serveur Socket.IO
   * @param {object} cbs - Objet de callbacks
   */
  function connect(cbs) {
    callbacks = { ...callbacks, ...cbs };

    // Connexion au même host que la page
    socket = io();

    socket.on('connect', () => {
      console.log('[NETWORK] Connecté au serveur, id:', socket.id);
      myId = socket.id;
    });

    socket.on('disconnect', () => {
      console.log('[NETWORK] Déconnecté du serveur');
    });

    // ── Init : données initiales pour le nouveau joueur ──
    socket.on('init', (data) => {
      console.log('[NETWORK] Init reçu:', data);
      myId = data.id;
      if (callbacks.onInit) callbacks.onInit(data);
    });

    // ── Un nouveau joueur rejoint ──
    socket.on('player:joined', (playerData) => {
      console.log('[NETWORK] Nouveau joueur:', playerData.name, playerData.id);
      if (callbacks.onPlayerJoined) callbacks.onPlayerJoined(playerData);
    });

    // ── Un joueur a bougé ──
    socket.on('player:moved', (data) => {
      if (callbacks.onPlayerMoved) callbacks.onPlayerMoved(data);
    });

    // ── Un joueur est parti ──
    socket.on('player:left', (data) => {
      console.log('[NETWORK] Joueur parti:', data.id);
      if (callbacks.onPlayerLeft) callbacks.onPlayerLeft(data);
    });

    // ── Un joueur a changé de nom ──
    socket.on('player:named', (data) => {
      if (callbacks.onPlayerNamed) callbacks.onPlayerNamed(data);
    });

    // ── Un joueur a enregistré son PeerJS ID ──
    socket.on('peer:registered', (data) => {
      console.log('[NETWORK] Peer enregistré:', data.id, '→', data.peerId);
      if (callbacks.onPeerRegistered) callbacks.onPeerRegistered(data);
    });

    // ── Message de chat reçu ──
    socket.on('chat:message', (data) => {
      console.log('[NETWORK] chat:message reçu:', JSON.stringify(data));
      if (callbacks.onChatMessage) {
        callbacks.onChatMessage(data);
      } else {
        console.warn('[NETWORK] Pas de callback onChatMessage enregistré!');
      }
    });

    // ── État de partage d'écran ──
    socket.on('screenshare:state', (data) => {
      console.log('[NETWORK] screenshare:state reçu:', JSON.stringify(data));
      if (callbacks.onScreenShareState) {
        callbacks.onScreenShareState(data);
      } else {
        console.warn('[NETWORK] Pas de callback onScreenShareState enregistré!');
      }
    });
  }

  /**
   * Envoie la position du joueur local (throttle à ~15 fps)
   * @param {number} x
   * @param {number} y
   */
  function sendPosition(x, y) {
    const now = Date.now();
    if (now - lastSendTime < SEND_INTERVAL) return;
    lastSendTime = now;

    if (socket && socket.connected) {
      socket.emit('player:move', { x: Math.round(x), y: Math.round(y) });
    }
  }

  /**
   * Envoie le pseudo du joueur
   * @param {string} name
   */
  function sendName(name) {
    if (socket && socket.connected) {
      socket.emit('player:name', { name });
    }
  }

  /**
   * Enregistre le PeerJS ID auprès du serveur
   * @param {string} peerId
   */
  function registerPeer(peerId) {
    if (socket && socket.connected) {
      socket.emit('peer:register', { peerId });
    }
  }

  /**
   * Retourne l'ID du socket local
   */
  function getMyId() {
    return myId;
  }

  /**
   * Envoie un message de chat
   * @param {string} text
   */
  function sendChatMessage(text) {
    if (socket && socket.connected) {
      console.log('[NETWORK] Émission chat:message, text:', text.substring(0, 50));
      socket.emit('chat:message', { text });
    } else {
      console.error('[NETWORK] Impossible d\'envoyer chat:message — socket:', !!socket, 'connected:', socket ? socket.connected : false);
    }
  }

  /**
   * Envoie l'état du partage d'écran
   * @param {boolean} sharing
   */
  function sendScreenShareState(sharing) {
    if (socket && socket.connected) {
      console.log('[NETWORK] Émission screenshare:state, sharing:', sharing);
      socket.emit('screenshare:state', { sharing });
    } else {
      console.error('[NETWORK] Impossible d\'envoyer screenshare:state — socket:', !!socket, 'connected:', socket ? socket.connected : false);
    }
  }

  /**
   * Retourne le socket (pour usage avancé)
   */
  function getSocket() {
    return socket;
  }

  // API publique
  return {
    connect,
    sendPosition,
    sendName,
    registerPeer,
    sendChatMessage,
    sendScreenShareState,
    getMyId,
    getSocket,
  };
})();

// Export global
window.Network = Network;
