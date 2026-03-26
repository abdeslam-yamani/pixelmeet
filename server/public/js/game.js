// ============================================================
// PixelMeet — game.js — Boucle de jeu (update + render)
// ============================================================
// Gère la boucle principale, l'input clavier,
// le rendu de la carte et des joueurs.
// ============================================================

const Game = (() => {
  let canvas = null;
  let ctx = null;
  let gameMap = null;
  let localPlayer = null;
  let remotePlayers = {};  // { [id]: Player }
  let running = false;

  // ── État du clavier ──
  const keys = {};

  // ── Caméra (prête pour scrolling futur) ──
  let cameraX = 0;
  let cameraY = 0;

  // ── Compteur de proximité (pour limiter à 200ms) ──
  let lastProximityCheck = 0;
  const PROXIMITY_INTERVAL = 200; // ms

  /**
   * Initialise le jeu
   * @param {HTMLCanvasElement} canvasEl
   */
  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');

    // Canvas plein écran
    function resizeCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Créer la carte
    gameMap = new GameMap();

    // Écouter les touches
    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });

    console.log('[GAME] Initialisé, canvas:', canvas.width, 'x', canvas.height);
  }

  /**
   * Crée le joueur local
   */
  function createLocalPlayer(data) {
    localPlayer = new Player({
      id: data.id,
      x: data.x,
      y: data.y,
      color: data.color,
      name: data.name,
      isLocal: true,
    });
    console.log('[GAME] Joueur local créé:', localPlayer.name, 'à', localPlayer.x, localPlayer.y);
  }

  /**
   * Ajoute un joueur distant
   */
  function addRemotePlayer(data) {
    if (data.id === localPlayer?.id) return; // Ignorer soi-même
    remotePlayers[data.id] = new Player({
      id: data.id,
      x: data.x,
      y: data.y,
      color: data.color,
      name: data.name || 'Joueur',
      isLocal: false,
    });
    if (data.peerId) {
      remotePlayers[data.id].peerId = data.peerId;
    }
    console.log('[GAME] Joueur distant ajouté:', data.id);
    updateHUD();
  }

  /**
   * Met à jour la position cible d'un joueur distant
   */
  function moveRemotePlayer(data) {
    const player = remotePlayers[data.id];
    if (player) {
      player.setTarget(data.x, data.y);
    }
  }

  /**
   * Met à jour le nom d'un joueur
   */
  function renamePlayer(id, name) {
    if (localPlayer && localPlayer.id === id) {
      localPlayer.name = name;
    }
    if (remotePlayers[id]) {
      remotePlayers[id].name = name;
    }
  }

  /**
   * Supprime un joueur distant
   */
  function removeRemotePlayer(id) {
    if (remotePlayers[id]) {
      remotePlayers[id].clearRemoteStream();
      delete remotePlayers[id];
      console.log('[GAME] Joueur distant retiré:', id);
      updateHUD();
    }
  }

  /**
   * Met à jour le HUD
   */
  function updateHUD() {
    const count = 1 + Object.keys(remotePlayers).length;
    const hudPlayers = document.getElementById('hud-players');
    if (hudPlayers) hudPlayers.textContent = `Joueurs : ${count}`;
  }

  /**
   * Retourne le joueur local
   */
  function getLocalPlayer() {
    return localPlayer;
  }

  /**
   * Retourne les joueurs distants
   */
  function getRemotePlayers() {
    return remotePlayers;
  }

  // ── Boucle de jeu ────────────────────────────────────────

  /**
   * Lance la boucle de jeu
   */
  function start() {
    running = true;
    requestAnimationFrame(gameLoop);
    console.log('[GAME] Boucle de jeu démarrée');
  }

  /**
   * Boucle principale
   */
  function gameLoop() {
    if (!running) return;

    update();
    render();

    requestAnimationFrame(gameLoop);
  }

  /**
   * Mise à jour de la logique
   */
  function update() {
    if (!localPlayer || !gameMap) return;

    // Position avant mouvement (pour détecter si on a bougé)
    const prevX = localPlayer.x;
    const prevY = localPlayer.y;

    // Mettre à jour le joueur local
    localPlayer.update(gameMap, keys);

    // Envoyer la position si elle a changé
    if (localPlayer.x !== prevX || localPlayer.y !== prevY) {
      Network.sendPosition(localPlayer.x, localPlayer.y);
    }

    // Mettre à jour les joueurs distants (interpolation)
    for (const id in remotePlayers) {
      remotePlayers[id].update(gameMap, {});
    }

    // Vérification de proximité (toutes les 200ms, parties 3/4)
    const now = Date.now();
    if (now - lastProximityCheck >= PROXIMITY_INTERVAL) {
      lastProximityCheck = now;
      if (typeof Proximity !== 'undefined' && Proximity.updateProximity) {
        Proximity.updateProximity(localPlayer, remotePlayers);
      }
    }

    // Caméra suit le joueur local
    cameraX = localPlayer.x - canvas.width / 2;
    cameraY = localPlayer.y - canvas.height / 2;
    cameraX = Math.max(0, Math.min(gameMap.width - canvas.width, cameraX));
    cameraY = Math.max(0, Math.min(gameMap.height - canvas.height, cameraY));

    // Mise à jour zone HUD
    const hudZone = document.getElementById('hud-zone');
    if (hudZone && gameMap) {
      hudZone.textContent = gameMap.getZoneName(localPlayer.x, localPlayer.y);
    }
  }

  /**
   * Rendu du jeu
   */
  function render() {
    if (!ctx || !gameMap) return;

    // Effacer le canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rendu carte avec pixels nets (pas de lissage pour les tiles)
    ctx.imageSmoothingEnabled = false;

    // Dessiner la carte
    gameMap.render(ctx, cameraX, cameraY, canvas.width, canvas.height);

    // Dessiner la zone de proximité du joueur local (cercle semi-transparent)
    if (localPlayer && typeof Proximity !== 'undefined') {
      const pConst = Proximity.getConstants();
      const lx = localPlayer.x - cameraX;
      const ly = localPlayer.y - cameraY;

      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = '#4ECDC4';
      ctx.beginPath();
      ctx.arc(lx, ly, pConst.CONNECT_RANGE, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = '#4ECDC4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lx, ly, pConst.CONNECT_RANGE, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Activer le lissage pour le rendu des joueurs et vidéos
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Dessiner les joueurs distants (en premier, pour que le local soit au-dessus)
    for (const id in remotePlayers) {
      remotePlayers[id].render(ctx, cameraX, cameraY);
    }

    // Dessiner le joueur local (au-dessus)
    if (localPlayer) {
      localPlayer.render(ctx, cameraX, cameraY);
    }
  }

  // API publique
  return {
    init,
    start,
    createLocalPlayer,
    addRemotePlayer,
    moveRemotePlayer,
    renamePlayer,
    removeRemotePlayer,
    getLocalPlayer,
    getRemotePlayers,
    updateHUD,
  };
})();

// Export global
window.Game = Game;
