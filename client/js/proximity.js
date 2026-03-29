// ============================================================
// PixelMeet — proximity.js — Logique de proximité
// ============================================================
// Détecte la proximité entre joueurs, active/désactive
// les connexions WebRTC, et contrôle le volume/vidéo.
// ============================================================

const Proximity = (() => {
  // ── Seuils de distance (en pixels) ──
  const CONNECT_RANGE = 200;      // Établir la connexion WebRTC
  const VIDEO_RANGE = 150;        // Afficher la vidéo
  const FULL_AUDIO_RANGE = 80;    // Volume audio à 100%
  const DISCONNECT_RANGE = 250;   // Couper la connexion (hystérésis)
  const MAX_CONNECTIONS = 5;      // Max connexions WebRTC simultanées

  // État de proximité par joueur
  const proximityState = {};
  // { [playerId]: { connected: bool, distance: number } }

  /**
   * Calcule la distance euclidienne entre deux joueurs
   * @param {Player} p1
   * @param {Player} p2
   * @returns {number}
   */
  function getDistance(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Calcule le volume audio en fonction de la distance
   * @param {number} distance
   * @returns {number} Volume entre 0 et 1
   */
  function computeAudioVolume(distance) {
    if (distance <= FULL_AUDIO_RANGE) return 1.0;
    if (distance >= CONNECT_RANGE) return 0.0;
    // Interpolation linéaire inversée
    return 1.0 - (distance - FULL_AUDIO_RANGE) / (CONNECT_RANGE - FULL_AUDIO_RANGE);
  }

  /**
   * Calcule l'opacité de la vidéo en fonction de la distance
   * @param {number} distance
   * @returns {number} Opacité entre 0 et 1
   */
  function computeVideoOpacity(distance) {
    if (distance <= FULL_AUDIO_RANGE) return 1.0;
    if (distance >= VIDEO_RANGE) return 0.0;
    return 1.0 - (distance - FULL_AUDIO_RANGE) / (VIDEO_RANGE - FULL_AUDIO_RANGE);
  }

  /**
   * Met à jour la proximité pour tous les joueurs distants
   * Appelé toutes les ~200ms depuis game.js
   * @param {Player} localPlayer
   * @param {object} remotePlayers - { [id]: Player }
   */
  function updateProximity(localPlayer, remotePlayers) {
    if (!localPlayer) return;

    const myId = Network.getMyId();
    const connections = WebRTC.getPeerConnections();

    // Compter les connexions actives (y compris appels en cours)
    let activeConnections = 0;
    for (const id in connections) {
      if (WebRTC.isConnected(id) || (WebRTC.isCallPending && WebRTC.isCallPending(id))) activeConnections++;
    }

    for (const playerId in remotePlayers) {
      const remotePlayer = remotePlayers[playerId];
      const distance = getDistance(localPlayer, remotePlayer);

      // Initialiser l'état si nécessaire
      if (!proximityState[playerId]) {
        proximityState[playerId] = { connected: false, distance: Infinity, waitingSince: null };
      }

      proximityState[playerId].distance = distance;

      const peerConn = connections[playerId];
      const isConnected = WebRTC.isConnected(playerId);
      const callPending = WebRTC.isCallPending ? WebRTC.isCallPending(playerId) : false;
      const hasPeerId = remotePlayer.peerId || (peerConn && peerConn.peerId);
      const peerId = remotePlayer.peerId || (peerConn ? peerConn.peerId : null);

      // ── Connexion / Déconnexion basée sur la distance ──

      // Entrer dans la zone → connecter
      if (distance < CONNECT_RANGE && !isConnected && hasPeerId && activeConnections < MAX_CONNECTIONS) {
        if (!callPending) {
          // Les DEUX côtés tentent d'appeler
          // PeerJS gère les appels croisés — le premier arrivé gagne
          console.log(`[PROXIMITY] ▶ Tentative connexion à ${playerId} (dist: ${Math.round(distance)}px)`);
          WebRTC.connectToPeer(playerId, peerId);
          proximityState[playerId].connected = true;
          activeConnections++;
        }
      }

      // Sortir de la zone → déconnecter (hystérésis)
      if (distance > DISCONNECT_RANGE && (isConnected || callPending)) {
        console.log(`[PROXIMITY] Déconnexion de ${playerId} (distance: ${Math.round(distance)}px)`);
        WebRTC.disconnectPeer(playerId);
        proximityState[playerId].connected = false;
        proximityState[playerId].waitingSince = null;
        if (isConnected) activeConnections--;
      }

      // ── Contrôle audio/vidéo ──

      const audioVolume = computeAudioVolume(distance);
      const videoOpacity = computeVideoOpacity(distance);
      const showVideo = distance < VIDEO_RANGE && (isConnected || callPending);

      // Mettre à jour le Player distant
      remotePlayer.audioVolume = audioVolume;
      remotePlayer.videoOpacity = videoOpacity;
      remotePlayer.showVideo = showVideo;

      // Contrôler l'audio
      if (peerConn && peerConn.audioEl) {
        const audioEl = peerConn.audioEl;

        if (audioVolume > 0) {
          audioEl.volume = Math.max(0, Math.min(1, audioVolume));
          if (audioEl.muted) {
            audioEl.muted = false;
            audioEl.play().catch(() => {
              // Autoplay bloqué — sera résolu lors d'une interaction utilisateur
            });
          }
        } else {
          audioEl.volume = 0;
          audioEl.muted = true;
        }
      }
    }

    // Nettoyer les états de joueurs qui n'existent plus
    for (const id in proximityState) {
      if (!remotePlayers[id]) {
        delete proximityState[id];
      }
    }
  }

  /**
   * Retourne les constantes de proximité (pour le debug/affichage)
   */
  function getConstants() {
    return { CONNECT_RANGE, VIDEO_RANGE, FULL_AUDIO_RANGE, DISCONNECT_RANGE };
  }

  /**
   * Retourne l'état de proximité d'un joueur
   * @param {string} playerId
   */
  function getProximityState(playerId) {
    return proximityState[playerId] || null;
  }

  return {
    updateProximity,
    getDistance,
    computeAudioVolume,
    computeVideoOpacity,
    getConstants,
    getProximityState,
  };
})();

// Export global
window.Proximity = Proximity;
