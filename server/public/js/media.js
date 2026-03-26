// ============================================================
// PixelMeet — media.js — Accès caméra/micro
// ============================================================
// Gère l'accès aux médias locaux (getUserMedia),
// le contrôle des tracks audio/vidéo.
// ============================================================

const Media = (() => {
  let localStream = null;

  /**
   * Initialise l'accès à la caméra et au micro
   * Résolution basse pour la performance
   * @returns {MediaStream|null}
   */
  async function initMedia() {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      console.log('[MEDIA] Caméra + micro activés');
      return localStream;
    } catch (err) {
      console.warn('[MEDIA] Accès caméra/micro refusé ou indisponible:', err.message);

      // Tenter l'audio seul
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        console.log('[MEDIA] Audio seul activé (caméra refusée)');
        return localStream;
      } catch (audioErr) {
        console.warn('[MEDIA] Aucun média disponible:', audioErr.message);
        localStream = null;
        return null;
      }
    }
  }

  /**
   * Retourne le stream local
   * @returns {MediaStream|null}
   */
  function getLocalStream() {
    return localStream;
  }

  /**
   * Active/désactive un type de track
   * @param {'audio'|'video'} kind - Type de track
   * @param {boolean} enabled - true = actif, false = muté
   */
  function setTrackEnabled(kind, enabled) {
    if (!localStream) return;

    const tracks = kind === 'audio'
      ? localStream.getAudioTracks()
      : localStream.getVideoTracks();

    tracks.forEach((track) => {
      track.enabled = enabled;
    });

    console.log(`[MEDIA] ${kind} ${enabled ? 'activé' : 'désactivé'}`);
  }

  /**
   * Vérifie si un type de track est actif
   * @param {'audio'|'video'} kind
   * @returns {boolean}
   */
  function isTrackEnabled(kind) {
    if (!localStream) return false;
    const tracks = kind === 'audio'
      ? localStream.getAudioTracks()
      : localStream.getVideoTracks();
    return tracks.length > 0 && tracks[0].enabled;
  }

  /**
   * Arrête complètement tous les tracks (nettoyage)
   */
  function stopAllTracks() {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      localStream = null;
      console.log('[MEDIA] Tous les tracks arrêtés');
    }
  }

  return {
    initMedia,
    getLocalStream,
    setTrackEnabled,
    isTrackEnabled,
    stopAllTracks,
  };
})();

// Export global
window.Media = Media;
