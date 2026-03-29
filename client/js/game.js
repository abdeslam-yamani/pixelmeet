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

    // Écouter les touches (désactivé si le chat est focus)
    window.addEventListener('keydown', (e) => {
      if (typeof Chat !== 'undefined' && Chat.isChatFocused()) return;
      keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (typeof Chat !== 'undefined' && Chat.isChatFocused()) {
        // Reset toutes les touches quand on quitte le chat
        for (const k in keys) keys[k] = false;
        return;
      }
      keys[e.code] = false;
    });

    console.log('[GAME] Initialisé, canvas:', canvas.width, 'x', canvas.height);
  }

  /**
   * Crée le joueur local
   */
  function createLocalPlayer(data) {
    // Corriger la position si elle est dans un mur
    const safePos = gameMap.findNearestWalkable(data.x, data.y);
    localPlayer = new Player({
      id: data.id,
      x: safePos.x,
      y: safePos.y,
      color: data.color,
      name: data.name,
      isLocal: true,
    });
    if (safePos.x !== data.x || safePos.y !== data.y) {
      console.log('[GAME] Spawn corrigé:', data.x, data.y, '→', safePos.x, safePos.y);
    }
    console.log('[GAME] Joueur local créé:', localPlayer.name, 'à', localPlayer.x, localPlayer.y);
  }

  /**
   * Ajoute un joueur distant
   */
  function addRemotePlayer(data) {
    if (data.id === localPlayer?.id) return; // Ignorer soi-même
    const safePos = gameMap.findNearestWalkable(data.x, data.y);
    remotePlayers[data.id] = new Player({
      id: data.id,
      x: safePos.x,
      y: safePos.y,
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

  // ── Layout intelligent des bulles vidéo ───────────────────
  // Répartit les bulles côte à côte quand les joueurs sont proches
  // pour éviter que les vidéos se superposent.
  const BUBBLE_W = 166; // max largeur bulle (160 + 6 border)
  const BUBBLE_H = 96;  // max hauteur bulle (90 + 6 border)
  const BUBBLE_GAP = 6; // espacement entre bulles

  function layoutVideoBubbles() {
    // Collecter tous les joueurs avec vidéo active
    const withVideo = [];
    if (localPlayer && localPlayer.showVideo) withVideo.push(localPlayer);
    for (const id in remotePlayers) {
      if (remotePlayers[id].showVideo) withVideo.push(remotePlayers[id]);
    }

    // Reset tous les offsets
    withVideo.forEach(p => { p.videoOffsetX = 0; p.videoOffsetY = 0; });

    if (withVideo.length < 2) return;

    // Regrouper les joueurs proches en clusters
    // (distance < BUBBLE_W → leurs bulles vont se chevaucher)
    const CLUSTER_DIST = BUBBLE_W + 20;
    const visited = new Set();
    const clusters = [];

    for (let i = 0; i < withVideo.length; i++) {
      if (visited.has(i)) continue;
      const cluster = [i];
      visited.add(i);
      // BFS pour trouver tous les joueurs proches
      const queue = [i];
      while (queue.length > 0) {
        const ci = queue.shift();
        for (let j = 0; j < withVideo.length; j++) {
          if (visited.has(j)) continue;
          const dx = withVideo[ci].x - withVideo[j].x;
          const dy = withVideo[ci].y - withVideo[j].y;
          if (Math.sqrt(dx * dx + dy * dy) < CLUSTER_DIST) {
            cluster.push(j);
            visited.add(j);
            queue.push(j);
          }
        }
      }
      if (cluster.length > 1) clusters.push(cluster);
    }

    // Pour chaque cluster, disposer les bulles en éventail horizontal
    for (const cluster of clusters) {
      const players = cluster.map(i => withVideo[i]);
      // Trier par position X (gauche → droite)
      players.sort((a, b) => a.x - b.x);

      const n = players.length;
      const totalWidth = n * BUBBLE_W + (n - 1) * BUBBLE_GAP;

      // Calculer le centre du groupe
      let cx = 0, cy = 0;
      players.forEach(p => { cx += p.x; cy += p.y; });
      cx /= n; cy /= n;

      for (let i = 0; i < n; i++) {
        // Position souhaitée de la bulle i dans la rangée
        const slotX = -totalWidth / 2 + i * (BUBBLE_W + BUBBLE_GAP) + BUBBLE_W / 2;
        // Offset = position souhaitée - position actuelle par rapport au centre
        players[i].videoOffsetX = slotX - (players[i].x - cx);

        // Si plus de 3 joueurs, empiler sur 2 rangées
        if (n > 3) {
          const row = Math.floor(i / 3);
          const colInRow = i % 3;
          const inThisRow = Math.min(3, n - row * 3);
          const rowWidth = inThisRow * BUBBLE_W + (inThisRow - 1) * BUBBLE_GAP;
          const rx = -rowWidth / 2 + colInRow * (BUBBLE_W + BUBBLE_GAP) + BUBBLE_W / 2;
          players[i].videoOffsetX = rx - (players[i].x - cx);
          players[i].videoOffsetY = -row * (BUBBLE_H + BUBBLE_GAP);
        }
      }
    }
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

    // ── Calcul du layout des bulles vidéo (éviter superpositions) ──
    layoutVideoBubbles();

    // Dessiner les joueurs distants (en premier, pour que le local soit au-dessus)
    for (const id in remotePlayers) {
      remotePlayers[id].render(ctx, cameraX, cameraY);
    }

    // Dessiner le joueur local (au-dessus)
    if (localPlayer) {
      localPlayer.render(ctx, cameraX, cameraY);
    }

    // Dessiner les bulles de chat
    if (typeof Chat !== 'undefined') {
      drawChatBubbles(ctx);
    }
  }

  /**
   * Dessine les bulles de chat au-dessus des joueurs
   */
  function drawChatBubbles(ctx) {
    const allPlayers = [];
    if (localPlayer) allPlayers.push(localPlayer);
    for (const id in remotePlayers) allPlayers.push(remotePlayers[id]);

    for (const player of allPlayers) {
      const bubble = Chat.getBubble(player.id);
      if (!bubble) continue;

      const px = player.x - cameraX;
      const py = player.y - cameraY;

      // Position au-dessus du joueur (et au-dessus de la bulle vidéo si active)
      const bubbleY = py - (player.showVideo ? 130 : 45);

      ctx.save();
      ctx.font = '12px "Courier New", monospace';
      const textWidth = ctx.measureText(bubble.text).width;
      const padding = 8;
      const boxW = textWidth + padding * 2;
      const boxH = 22;
      const boxX = px - boxW / 2 + 8;
      const boxY = bubbleY - boxH;

      // Fond de la bulle
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 6);
      ctx.fill();

      // Bordure
      ctx.strokeStyle = 'rgba(78, 205, 196, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Petite flèche vers le bas
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.beginPath();
      ctx.moveTo(px + 3, boxY + boxH);
      ctx.lineTo(px + 8, boxY + boxH + 5);
      ctx.lineTo(px + 13, boxY + boxH);
      ctx.fill();

      // Texte
      ctx.fillStyle = '#e0e0e0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bubble.text, px + 8, boxY + boxH / 2);

      ctx.restore();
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
