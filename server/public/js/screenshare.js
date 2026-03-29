// ============================================================
// PixelMeet — screenshare.js — Partage d'écran
// ============================================================
// Gère le partage d'écran via getDisplayMedia et la diffusion
// du flux aux joueurs connectés en proximité via WebRTC.
// ============================================================

const ScreenShare = (() => {
  let screenStream = null;
  let isSharing = false;

  // Overlay plein écran pour afficher le partage d'écran reçu
  let overlay = null;
  let overlayVideo = null;
  let overlayClose = null;
  let overlayName = null;

  // Qui partage son écran ? { playerId, stream }
  const remoteScreenShares = {};

  /**
   * Initialise le module : crée l'overlay de visionnage
   */
  function init() {
    overlay = document.getElementById('screenshare-overlay');
    overlayVideo = document.getElementById('screenshare-video');
    overlayClose = document.getElementById('screenshare-close');
    overlayName = document.getElementById('screenshare-name');

    if (overlayClose) {
      overlayClose.addEventListener('click', () => {
        hideOverlay();
      });
    }

    // Echap pour fermer l'overlay
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && overlay.classList.contains('visible')) {
        hideOverlay();
      }
    });

    console.log('[SCREENSHARE] Initialisé');
  }

  /**
   * Démarre le partage d'écran local
   */
  async function startSharing() {
    console.log('[SCREENSHARE] startSharing() appelé, isSharing:', isSharing);
    if (isSharing) {
      stopSharing();
      return;
    }

    try {
      console.log('[SCREENSHARE] Appel getDisplayMedia...');
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 15 },
        },
        audio: false,
      });

      isSharing = true;
      console.log('[SCREENSHARE] Partage démarré');

      // Détecter quand l'utilisateur arrête le partage via le navigateur
      screenStream.getVideoTracks()[0].addEventListener('ended', () => {
        console.log('[SCREENSHARE] Track terminé par le navigateur');
        stopSharing();
      });

      // Notifier les autres joueurs via Socket.IO
      Network.sendScreenShareState(true);

      // Envoyer le flux aux peers connectés
      console.log('[SCREENSHARE] Envoi stream aux peers connectés...');
      sendStreamToPeers();

      return true;
    } catch (err) {
      console.error('[SCREENSHARE] Erreur ou annulé:', err.message, err.name);
      isSharing = false;
      screenStream = null;
      return false;
    }
  }

  /**
   * Arrête le partage d'écran local
   */
  function stopSharing() {
    if (screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      screenStream = null;
    }
    isSharing = false;

    // Notifier les autres
    Network.sendScreenShareState(false);

    // Supprimer les tracks de partage des appels existants
    removeStreamFromPeers();

    console.log('[SCREENSHARE] Partage arrêté');
  }

  /**
   * Envoie le flux d'écran aux peers connectés via PeerJS data ou track replacement
   * On utilise un appel PeerJS séparé avec metadata pour identifier le screen share
   */
  function sendStreamToPeers() {
    if (!screenStream) {
      console.warn('[SCREENSHARE] sendStreamToPeers: pas de screenStream');
      return;
    }

    const peerConnections = WebRTC.getPeerConnections();
    const peerIds = Object.keys(peerConnections);
    console.log('[SCREENSHARE] sendStreamToPeers: nombre de peers:', peerIds.length);

    let sentCount = 0;
    for (const playerId in peerConnections) {
      const conn = peerConnections[playerId];
      console.log('[SCREENSHARE] Peer', playerId, '— remoteStream:', !!conn.remoteStream, 'peerId:', conn.peerId || 'null');
      if (conn.remoteStream && conn.peerId) {
        sendScreenToPeer(playerId, conn.peerId);
        sentCount++;
      }
    }
    console.log('[SCREENSHARE] Stream envoyé à', sentCount, 'peer(s)');
  }

  /**
   * Envoie le screen share à un peer spécifique
   */
  function sendScreenToPeer(playerId, peerId) {
    if (!screenStream || !WebRTC._getPeer) {
      console.warn('[SCREENSHARE] sendScreenToPeer: screenStream ou _getPeer manquant');
      return;
    }

    const peer = WebRTC._getPeer();
    if (!peer || !peer.open) {
      console.warn('[SCREENSHARE] sendScreenToPeer: peer null ou pas open — peer:', !!peer, 'open:', peer ? peer.open : false);
      return;
    }

    console.log('[SCREENSHARE] Envoi screen à', playerId);
    const call = peer.call(peerId, screenStream, { metadata: { type: 'screenshare' } });

    if (!call) return;

    const peerConnections = WebRTC.getPeerConnections();
    if (peerConnections[playerId]) {
      peerConnections[playerId].screenCall = call;
    }

    call.on('close', () => {
      console.log('[SCREENSHARE] Appel screen fermé pour', playerId);
    });
  }

  /**
   * Supprime les appels de screen share
   */
  function removeStreamFromPeers() {
    const peerConnections = WebRTC.getPeerConnections();
    for (const playerId in peerConnections) {
      if (peerConnections[playerId].screenCall) {
        try { peerConnections[playerId].screenCall.close(); } catch(e) {}
        peerConnections[playerId].screenCall = null;
      }
    }
  }

  /**
   * Gère la réception d'un appel de screen share entrant
   */
  function handleIncomingScreenShare(call) {
    const callerPeerId = call.peer;
    const playerId = WebRTC.findPlayerByPeerId(callerPeerId);

    call.answer(new MediaStream()); // Stream vide requis par PeerJS pour établir la connexion

    call.on('stream', (stream) => {
      console.log('[SCREENSHARE] Screen stream reçu de', playerId || callerPeerId);

      if (playerId) {
        remoteScreenShares[playerId] = { stream, call };

        // Récupérer le nom du joueur
        const remotePlayers = Game.getRemotePlayers();
        const playerName = remotePlayers[playerId] ? remotePlayers[playerId].name : 'Joueur';

        // Afficher l'overlay automatiquement
        showOverlay(stream, playerName);
      }

      // Quand le stream s'arrête
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        console.log('[SCREENSHARE] Screen share distant terminé');
        if (playerId) {
          delete remoteScreenShares[playerId];
        }
        hideOverlay();
      });
    });

    call.on('close', () => {
      if (playerId && remoteScreenShares[playerId]) {
        delete remoteScreenShares[playerId];
        hideOverlay();
      }
    });
  }

  /**
   * Un joueur distant a changé son état de partage
   */
  function handleRemoteScreenShareState(data) {
    console.log('[SCREENSHARE] handleRemoteScreenShareState:', JSON.stringify(data));
    if (data.sharing) {
      Chat.addSystemMessage(`${data.name} partage son écran`);
    } else {
      Chat.addSystemMessage(`${data.name} a arrêté le partage d'écran`);
      if (remoteScreenShares[data.id]) {
        delete remoteScreenShares[data.id];
        hideOverlay();
      }
    }
  }

  /**
   * Affiche l'overlay de visionnage
   */
  function showOverlay(stream, playerName) {
    if (!overlay || !overlayVideo) return;

    overlayVideo.srcObject = stream;
    overlayVideo.play().catch(() => {});
    if (overlayName) overlayName.textContent = playerName + ' partage son écran';
    overlay.classList.add('visible');
  }

  /**
   * Masque l'overlay
   */
  function hideOverlay() {
    if (!overlay) return;
    overlay.classList.remove('visible');
    if (overlayVideo) {
      overlayVideo.srcObject = null;
    }
  }

  /**
   * Retourne l'état du partage
   */
  function isSharingScreen() {
    return isSharing;
  }

  /**
   * Retourne le stream d'écran local
   */
  function getScreenStream() {
    return screenStream;
  }

  /**
   * Quand un nouveau peer se connecte pendant un partage actif,
   * lui envoyer le screen share
   */
  function onPeerConnected(playerId, peerId) {
    if (isSharing && screenStream) {
      setTimeout(() => {
        sendScreenToPeer(playerId, peerId);
      }, 1000); // Petit délai pour laisser la connexion se stabiliser
    }
  }

  return {
    init,
    startSharing,
    stopSharing,
    isSharingScreen,
    getScreenStream,
    handleIncomingScreenShare,
    handleRemoteScreenShareState,
    onPeerConnected,
  };
})();

window.ScreenShare = ScreenShare;
