// ============================================================
// PixelMeet — player.js — Classe Player (local + distant)
// ============================================================
// Gère le rendu du sprite pixel-art, le mouvement,
// les collisions et l'interpolation réseau.
// ============================================================

const PLAYER_SPEED = 3;       // Pixels par frame
const LERP_FACTOR = 0.15;     // Facteur d'interpolation pour les joueurs distants
const SPRITE_WIDTH = 16;      // Largeur du corps
const SPRITE_HEIGHT = 20;     // Hauteur du corps
const HEAD_SIZE = 12;         // Taille de la tête

class Player {
  /**
   * @param {object} opts
   * @param {string} opts.id - ID du joueur (socket.id)
   * @param {number} opts.x - Position X
   * @param {number} opts.y - Position Y
   * @param {string} opts.color - Couleur du sprite
   * @param {string} opts.name - Pseudo du joueur
   * @param {boolean} opts.isLocal - true si c'est le joueur local
   */
  constructor({ id, x, y, color, name, isLocal = false, peerId = null }) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.color = color;
    this.name = name || 'Joueur';
    this.isLocal = isLocal;

    // Position cible (pour interpolation réseau des joueurs distants)
    this.targetX = x;
    this.targetY = y;

    // Direction du regard : 'down', 'up', 'left', 'right'
    this.direction = 'down';

    // Animation de marche
    this.isMoving = false;
    this.walkFrame = 0;    // Compteur d'animation
    this.bounceY = 0;      // Offset Y pour l'animation bounce

    // PeerJS
    this.peerId = peerId;

    // WebRTC streams (pour les parties 3/4)
    this.remoteStream = null;
    this.videoEl = null;
    this.showVideo = false;
    this.videoOpacity = 0;
    this.audioVolume = 0;

    // Offset de la bulle vidéo (calculé par game.js pour éviter les superpositions)
    this.videoOffsetX = 0;
    this.videoOffsetY = 0;

    // Couleur éclaircie pour la tête
    this.headColor = this._lightenColor(this.color, 40);
  }

  /**
   * Met à jour le joueur à chaque frame
   * @param {GameMap} gameMap - La carte pour vérifier les collisions
   * @param {object} keys - État des touches pressées
   */
  update(gameMap, keys) {
    if (this.isLocal) {
      this._handleLocalMovement(gameMap, keys);
    } else {
      this._interpolatePosition();
    }

    // Animation de marche
    if (this.isMoving) {
      this.walkFrame++;
      this.bounceY = Math.sin(this.walkFrame * 0.3) * 2;
    } else {
      this.bounceY = 0;
      this.walkFrame = 0;
    }
  }

  /**
   * Gère le mouvement du joueur local avec les touches
   */
  _handleLocalMovement(gameMap, keys) {
    let dx = 0;
    let dy = 0;

    // ZQSD + flèches
    if (keys['ArrowUp'] || keys['KeyW'] || keys['KeyZ']) dy -= PLAYER_SPEED;
    if (keys['ArrowDown'] || keys['KeyS']) dy += PLAYER_SPEED;
    if (keys['ArrowLeft'] || keys['KeyA'] || keys['KeyQ']) dx -= PLAYER_SPEED;
    if (keys['ArrowRight'] || keys['KeyD']) dx += PLAYER_SPEED;

    // Normaliser le mouvement diagonal
    if (dx !== 0 && dy !== 0) {
      const factor = Math.SQRT1_2; // 1/√2
      dx *= factor;
      dy *= factor;
    }

    this.isMoving = (dx !== 0 || dy !== 0);

    // Mettre à jour la direction
    if (dx > 0) this.direction = 'right';
    else if (dx < 0) this.direction = 'left';
    if (dy > 0) this.direction = 'down';
    else if (dy < 0) this.direction = 'up';

    // Vérifier les collisions séparément pour chaque axe
    // (permet de glisser le long des murs)
    if (dx !== 0) {
      const newX = this.x + dx;
      if (gameMap.isWalkable(newX, this.y)) {
        this.x = newX;
      }
    }
    if (dy !== 0) {
      const newY = this.y + dy;
      if (gameMap.isWalkable(this.x, newY)) {
        this.y = newY;
      }
    }

    // Clamper aux limites de la carte
    this.x = Math.max(10, Math.min(gameMap.width - 10, this.x));
    this.y = Math.max(10, Math.min(gameMap.height - 10, this.y));
  }

  /**
   * Interpole la position vers la cible (joueurs distants)
   */
  _interpolatePosition() {
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > 0.5) {
      this.x += dx * LERP_FACTOR;
      this.y += dy * LERP_FACTOR;
      this.isMoving = true;

      // Direction basée sur le mouvement
      if (Math.abs(dx) > Math.abs(dy)) {
        this.direction = dx > 0 ? 'right' : 'left';
      } else {
        this.direction = dy > 0 ? 'down' : 'up';
      }
    } else {
      this.x = this.targetX;
      this.y = this.targetY;
      this.isMoving = false;
    }
  }

  /**
   * Met à jour la position cible (reçue du réseau)
   */
  setTarget(x, y) {
    this.targetX = x;
    this.targetY = y;
  }

  /**
   * Dessine le joueur sur le canvas
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   * @param {number} cameraY
   */
  render(ctx, cameraX = 0, cameraY = 0) {
    const drawX = Math.round(this.x - cameraX);
    const drawY = Math.round(this.y - cameraY + this.bounceY);

    ctx.save();

    // ── Corps ──
    ctx.fillStyle = this.color;
    ctx.fillRect(
      drawX - SPRITE_WIDTH / 2,
      drawY - SPRITE_HEIGHT / 2,
      SPRITE_WIDTH,
      SPRITE_HEIGHT
    );

    // Ombre/relief sur le corps
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(
      drawX - SPRITE_WIDTH / 2,
      drawY + SPRITE_HEIGHT / 2 - 3,
      SPRITE_WIDTH,
      3
    );

    // ── Tête ──
    const headY = drawY - SPRITE_HEIGHT / 2 - HEAD_SIZE + 2;
    ctx.fillStyle = this.headColor;
    ctx.fillRect(
      drawX - HEAD_SIZE / 2,
      headY,
      HEAD_SIZE,
      HEAD_SIZE
    );

    // ── Yeux ──
    ctx.fillStyle = '#000';
    const eyeY = headY + 4;
    switch (this.direction) {
      case 'down':
        ctx.fillRect(drawX - 3, eyeY, 2, 2);
        ctx.fillRect(drawX + 2, eyeY, 2, 2);
        break;
      case 'up':
        ctx.fillRect(drawX - 3, eyeY - 1, 2, 2);
        ctx.fillRect(drawX + 2, eyeY - 1, 2, 2);
        break;
      case 'left':
        ctx.fillRect(drawX - 4, eyeY, 2, 2);
        ctx.fillRect(drawX, eyeY, 2, 2);
        break;
      case 'right':
        ctx.fillRect(drawX + 1, eyeY, 2, 2);
        ctx.fillRect(drawX + 3, eyeY, 2, 2);
        break;
    }

    // ── Bulle vidéo (parties 3/4) ──
    if (this.showVideo) {
      if (this.videoEl && this.videoEl.readyState >= 2) {
        try {
          this._renderVideo(ctx, drawX, drawY);
        } catch(e) { /* vidéo pas prête pour drawImage */ }
      } else {
        this._renderVideoPlaceholder(ctx, drawX, drawY);
      }
    }

    // ── Pseudo au-dessus ──
    this._renderName(ctx, drawX, headY - 12);

    // ── Indicateur de proximité (parties 3/4) ──
    if (this.audioVolume > 0 && !this.isLocal) {
      this._renderProximityIndicator(ctx, drawX, headY - 8);
    }

    ctx.restore();
  }

  /**
   * Dessine le pseudo du joueur
   */
  _renderName(ctx, x, y) {
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const name = this.name;

    // Contour noir
    ctx.fillStyle = '#000';
    ctx.fillText(name, x - 1, y);
    ctx.fillText(name, x + 1, y);
    ctx.fillText(name, x, y - 1);
    ctx.fillText(name, x, y + 1);

    // Texte blanc
    ctx.fillStyle = this.isLocal ? '#4ECDC4' : '#fff';
    ctx.fillText(name, x, y);
  }

  /**
   * Dessine la vidéo au-dessus du personnage (parties 3/4)
   */
  _renderVideo(ctx, drawX, drawY) {
    const isLocal = this.isLocal;
    const vw = isLocal ? 144 : 160;
    const vh = isLocal ? 81 : 90;
    const vx = drawX - vw / 2 + this.videoOffsetX;
    const vy = drawY - SPRITE_HEIGHT / 2 - HEAD_SIZE - vh - 22 + this.videoOffsetY;

    ctx.save();
    ctx.globalAlpha = this.videoOpacity;

    // Ombre portée
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    this._roundRect(ctx, vx - 1, vy + 1, vw + 6, vh + 6, 8);
    ctx.fill();

    // Cadre
    const borderColor = isLocal ? '#4ECDC4' : '#ffffff';
    ctx.fillStyle = borderColor;
    this._roundRect(ctx, vx - 3, vy - 3, vw + 6, vh + 6, 8);
    ctx.fill();

    // Clip et dessiner la vidéo
    ctx.beginPath();
    this._roundRect(ctx, vx, vy, vw, vh, 6);
    ctx.clip();

    if (isLocal) {
      // Miroir horizontal pour la vidéo locale
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(vx + vw, vy);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, 0, 0, vw, vh);
      ctx.restore();
    } else {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.videoEl, vx, vy, vw, vh);
    }

    ctx.restore();
  }

  /**
   * Dessine un placeholder vidéo (connexion en cours)
   */
  _renderVideoPlaceholder(ctx, drawX, drawY) {
    const vw = this.isLocal ? 144 : 160;
    const vh = this.isLocal ? 81 : 90;
    const vx = drawX - vw / 2 + this.videoOffsetX;
    const vy = drawY - SPRITE_HEIGHT / 2 - HEAD_SIZE - vh - 22 + this.videoOffsetY;

    ctx.save();
    ctx.globalAlpha = (this.videoOpacity || 0.5) * 0.6;

    // Cadre
    ctx.fillStyle = '#555';
    this._roundRect(ctx, vx - 3, vy - 3, vw + 6, vh + 6, 8);
    ctx.fill();

    // Fond sombre
    ctx.fillStyle = '#222';
    this._roundRect(ctx, vx, vy, vw, vh, 6);
    ctx.fill();

    // Indicateur de chargement
    ctx.fillStyle = '#aaa';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('...', drawX, vy + vh / 2);

    ctx.restore();
  }

  /**
   * Dessine un indicateur de micro actif
   */
  _renderProximityIndicator(ctx, x, y) {
    ctx.fillStyle = '#4a4';
    ctx.beginPath();
    ctx.arc(x + HEAD_SIZE / 2 + 6, y + 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Utilitaire : rectangle arrondi
   */
  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Définit le stream distant (WebRTC)
   */
  setRemoteStream(stream) {
    this.remoteStream = stream;
    if (!this.videoEl) {
      this.videoEl = document.createElement('video');
      this.videoEl.setAttribute('playsinline', '');
      this.videoEl.autoplay = true;
      this.videoEl.muted = true; // Audio géré séparément via <audio>
    }
    this.videoEl.srcObject = stream;
    this.videoEl.play().catch(() => {});
  }

  /**
   * Nettoie le stream distant
   */
  clearRemoteStream() {
    this.remoteStream = null;
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    this.showVideo = false;
    this.videoOpacity = 0;
  }

  /**
   * Éclaircit une couleur hex
   */
  _lightenColor(hex, amount) {
    let r = parseInt(hex.slice(1, 3), 16);
    let g = parseInt(hex.slice(3, 5), 16);
    let b = parseInt(hex.slice(5, 7), 16);
    r = Math.min(255, r + amount);
    g = Math.min(255, g + amount);
    b = Math.min(255, b + amount);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
}

// Export global
window.Player = Player;
