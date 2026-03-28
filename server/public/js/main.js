// ============================================================
// PixelMeet — main.js — Point d'entrée
// ============================================================
// Initialise l'application : écran d'accueil, connexion
// réseau, et lancement du jeu.
// ============================================================

(function () {
  'use strict';

  // ── Éléments DOM ─────────────────────────────────────────
  const welcomeScreen = document.getElementById('welcome-screen');
  const gameScreen = document.getElementById('game-screen');
  const pseudoInput = document.getElementById('pseudo-input');
  const joinBtn = document.getElementById('join-btn');
  const canvas = document.getElementById('game-canvas');
  const hudPseudo = document.getElementById('hud-pseudo');

  let playerName = 'Joueur';

  // ── Rejoindre la partie ──────────────────────────────────
  function joinGame() {
    playerName = pseudoInput.value.trim() || 'Joueur';

    // Masquer l'accueil, afficher le jeu
    welcomeScreen.style.display = 'none';
    gameScreen.style.display = 'flex';

    // Afficher le pseudo dans le HUD
    if (hudPseudo) hudPseudo.textContent = playerName;

    // Initialiser le canvas et le jeu
    Game.init(canvas);

    // Initialiser le chat et le partage d'écran
    if (typeof Chat !== 'undefined') Chat.init();
    if (typeof ScreenShare !== 'undefined') ScreenShare.init();

    // Se connecter au serveur
    Network.connect({
      onInit: handleInit,
      onPlayerJoined: handlePlayerJoined,
      onPlayerMoved: handlePlayerMoved,
      onPlayerLeft: handlePlayerLeft,
      onPlayerNamed: handlePlayerNamed,
      onPeerRegistered: handlePeerRegistered,
      onChatMessage: handleChatMessage,
      onScreenShareState: handleScreenShareState,
    });
  }

  // ── Handlers réseau ──────────────────────────────────────

  /**
   * Reçu à la connexion : données initiales
   */
  function handleInit(data) {
    console.log('[MAIN] Init reçu — Mon ID:', data.id);

    // Créer le joueur local
    Game.createLocalPlayer({
      id: data.id,
      x: data.player.x,
      y: data.player.y,
      color: data.player.color,
      name: playerName,
    });

    // Envoyer le pseudo au serveur
    Network.sendName(playerName);

    // Ajouter tous les joueurs déjà connectés
    for (const id in data.players) {
      if (id !== data.id) {
        Game.addRemotePlayer(data.players[id]);
        // Enregistrer le peerId des joueurs existants (CRITIQUE !)
        if (data.players[id].peerId && typeof WebRTC !== 'undefined' && WebRTC.registerPeer) {
          console.log('[MAIN] Enregistrement peerId existant:', id, '→', data.players[id].peerId);
          WebRTC.registerPeer(id, data.players[id].peerId);
        }
      }
    }

    // Mettre à jour le HUD
    Game.updateHUD();

    // Lancer la boucle de jeu
    Game.start();

    // Initialiser WebRTC si disponible (parties 3/4)
    if (typeof WebRTC !== 'undefined' && WebRTC.initWebRTC) {
      initWebRTCModule();
    }
  }

  /**
   * Initialise le module WebRTC (parties 3/4)
   */
  async function initWebRTCModule() {
    try {
      // Initialiser les médias (caméra/micro)
      if (typeof Media !== 'undefined' && Media.initMedia) {
        const stream = await Media.initMedia();
        // Afficher les contrôles média
        const mediaControls = document.getElementById('media-controls');
        if (mediaControls) mediaControls.style.display = 'flex';

        // Afficher la vidéo locale sur le personnage local
        if (stream) {
          const localPlayer = Game.getLocalPlayer();
          if (localPlayer) {
            localPlayer.setRemoteStream(stream); // Utilise le même mécanisme
            localPlayer.showVideo = true;
            localPlayer.videoOpacity = 1.0;
          }
        }
      }

      // Initialiser PeerJS
      WebRTC.initWebRTC((peerId) => {
        console.log('[MAIN] PeerJS ouvert, peerId:', peerId);
        Network.registerPeer(peerId);
      });
    } catch (err) {
      console.warn('[MAIN] Erreur init WebRTC:', err);
    }
  }

  /**
   * Un nouveau joueur rejoint
   */
  function handlePlayerJoined(playerData) {
    Game.addRemotePlayer(playerData);

    // Enregistrer le peer si disponible
    if (playerData.peerId && typeof WebRTC !== 'undefined' && WebRTC.registerPeer) {
      WebRTC.registerPeer(playerData.id, playerData.peerId);
    }

    // Message système dans le chat
    if (typeof Chat !== 'undefined') {
      Chat.addSystemMessage(`${playerData.name || 'Joueur'} a rejoint`);
    }
  }

  /**
   * Un joueur a bougé
   */
  function handlePlayerMoved(data) {
    Game.moveRemotePlayer(data);
  }

  /**
   * Un joueur est parti
   */
  function handlePlayerLeft(data) {
    // Récupérer le nom avant suppression
    const remotePlayers = Game.getRemotePlayers();
    const playerName = remotePlayers[data.id] ? remotePlayers[data.id].name : 'Joueur';

    Game.removeRemotePlayer(data.id);

    // Nettoyer la connexion WebRTC
    if (typeof WebRTC !== 'undefined' && WebRTC.disconnectPeer) {
      WebRTC.disconnectPeer(data.id);
    }

    // Message système dans le chat
    if (typeof Chat !== 'undefined') {
      Chat.addSystemMessage(`${playerName} a quitté`);
    }
  }

  /**
   * Un joueur a changé de nom
   */
  function handlePlayerNamed(data) {
    Game.renamePlayer(data.id, data.name);
  }

  /**
   * Message de chat reçu
   */
  function handleChatMessage(data) {
    if (typeof Chat !== 'undefined') {
      Chat.receiveMessage(data);
    }
  }

  /**
   * État de partage d'écran reçu
   */
  function handleScreenShareState(data) {
    if (typeof ScreenShare !== 'undefined') {
      ScreenShare.handleRemoteScreenShareState(data);
    }
  }

  /**
   * Un joueur a enregistré son PeerJS ID
   */
  function handlePeerRegistered(data) {
    // Stocker le peerId sur le joueur distant
    const remotePlayers = Game.getRemotePlayers();
    if (remotePlayers[data.id]) {
      remotePlayers[data.id].peerId = data.peerId;
    }

    // Enregistrer dans le module WebRTC
    if (typeof WebRTC !== 'undefined' && WebRTC.registerPeer) {
      WebRTC.registerPeer(data.id, data.peerId);
    }
  }

  // ── Event listeners ──────────────────────────────────────
  joinBtn.addEventListener('click', joinGame);

  pseudoInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinGame();
  });

  // ── Contrôles média ──────────────────────────────────────
  const btnMic = document.getElementById('btn-mic');
  const btnCam = document.getElementById('btn-cam');
  let micEnabled = true;
  let camEnabled = true;

  if (btnMic) {
    btnMic.addEventListener('click', () => {
      micEnabled = !micEnabled;
      Media.setTrackEnabled('audio', micEnabled);
      btnMic.classList.toggle('active', micEnabled);
      btnMic.classList.toggle('muted', !micEnabled);
      btnMic.textContent = micEnabled ? '🎤' : '🔇';
    });
  }

  if (btnCam) {
    btnCam.addEventListener('click', () => {
      camEnabled = !camEnabled;
      Media.setTrackEnabled('video', camEnabled);
      btnCam.classList.toggle('active', camEnabled);
      btnCam.classList.toggle('muted', !camEnabled);
      btnCam.textContent = camEnabled ? '📷' : '📷❌';

      // Cacher/afficher la vidéo locale sur le personnage
      const localPlayer = Game.getLocalPlayer();
      if (localPlayer) {
        localPlayer.showVideo = camEnabled && !!localPlayer.videoEl;
      }
    });
  }

  // ── Contrôle partage d'écran ──────────────────────────────
  const btnScreen = document.getElementById('btn-screen');
  if (btnScreen) {
    btnScreen.addEventListener('click', async () => {
      if (typeof ScreenShare === 'undefined') return;

      if (ScreenShare.isSharingScreen()) {
        ScreenShare.stopSharing();
        btnScreen.classList.remove('sharing');
        btnScreen.classList.add('active');
        btnScreen.textContent = '🖥';
      } else {
        const started = await ScreenShare.startSharing();
        if (started) {
          btnScreen.classList.add('sharing');
          btnScreen.classList.remove('active');
          btnScreen.textContent = '🖥✓';
        }
      }
    });
  }

  // Focus auto sur l'input
  pseudoInput.focus();

  // Nettoyage à la fermeture
  window.addEventListener('beforeunload', () => {
    if (typeof WebRTC !== 'undefined' && WebRTC.destroyWebRTC) {
      WebRTC.destroyWebRTC();
    }
  });

  console.log('[MAIN] PixelMeet chargé — En attente de connexion...');
})();
