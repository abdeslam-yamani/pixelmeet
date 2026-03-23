// ============================================================
// PixelMeet — map.js — Carte en tiles pixel-art
// ============================================================
// Grille 25x19 de tiles de 32x32px → carte 800x600
// Types : 0=herbe, 1=chemin, 2=eau, 3=arbre
// ============================================================

const TILE_SIZE = 32;
const MAP_COLS = 25;
const MAP_ROWS = 19;
const MAP_WIDTH_PX = MAP_COLS * TILE_SIZE;   // 800
const MAP_HEIGHT_PX = MAP_ROWS * TILE_SIZE;  // 608 (arrondi à 19 lignes)

// Couleurs des tiles
const TILE_COLORS = {
  0: '#4a7c34',  // Herbe
  1: '#d4b483',  // Chemin
  2: '#3d85c6',  // Eau (bloquant)
  3: '#2d5016',  // Arbre (bloquant)
};

// Tiles bloquantes (non-traversables)
const BLOCKING_TILES = new Set([2, 3]);

// ── Carte : 25 colonnes x 19 lignes ────────────────────────
// Chemin central en croix, petit lac, arbres décoratifs
const MAP = [
  // Ligne 0
  [3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3],
  // Ligne 1
  [3, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3],
  // Ligne 2
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 3
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 4
  [0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0],
  // Ligne 5
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 2, 2, 2, 0, 0, 0, 0, 0],
  // Ligne 6
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 2, 2, 2, 2, 2, 0, 0, 0, 0],
  // Ligne 7
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 2, 2, 2, 2, 2, 0, 0, 0, 0],
  // Ligne 8 — chemin horizontal
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  // Ligne 9 — chemin horizontal
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  // Ligne 10
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 11
  [0, 0, 0, 0, 0, 2, 2, 2, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 12
  [0, 0, 0, 0, 2, 2, 2, 2, 2, 0, 0, 1, 1, 1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0],
  // Ligne 13
  [0, 0, 0, 0, 2, 2, 2, 2, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0],
  // Ligne 14
  [0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 15
  [0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0],
  // Ligne 16
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // Ligne 17
  [3, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3],
  // Ligne 18
  [3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3],
];

// ── Classe GameMap ──────────────────────────────────────────

class GameMap {
  constructor() {
    this.data = MAP;
    this.cols = MAP_COLS;
    this.rows = MAP_ROWS;
    this.tileSize = TILE_SIZE;
    this.width = MAP_WIDTH_PX;
    this.height = MAP_HEIGHT_PX;
  }

  /**
   * Récupère le type de tile à une position en pixels
   * @param {number} px - Position X en pixels
   * @param {number} py - Position Y en pixels
   * @returns {number} Type de tile (0-3) ou -1 si hors limites
   */
  getTileAt(px, py) {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
      return -1; // Hors carte = bloquant
    }
    return this.data[row][col];
  }

  /**
   * Vérifie si une position en pixels est traversable
   * Prend en compte la hitbox du joueur (rectangle centré)
   * @param {number} x - Centre X du joueur
   * @param {number} y - Centre Y du joueur
   * @param {number} halfW - Demi-largeur de la hitbox
   * @param {number} halfH - Demi-hauteur de la hitbox
   * @returns {boolean}
   */
  isWalkable(x, y, halfW = 8, halfH = 10) {
    // Vérifier les 4 coins de la hitbox
    const corners = [
      { x: x - halfW, y: y - halfH },  // Haut-gauche
      { x: x + halfW, y: y - halfH },  // Haut-droite
      { x: x - halfW, y: y + halfH },  // Bas-gauche
      { x: x + halfW, y: y + halfH },  // Bas-droite
    ];

    for (const corner of corners) {
      const tile = this.getTileAt(corner.x, corner.y);
      if (tile === -1 || BLOCKING_TILES.has(tile)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Dessine la carte sur le canvas
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX - Offset caméra X
   * @param {number} cameraY - Offset caméra Y
   */
  render(ctx, cameraX = 0, cameraY = 0) {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const tileType = this.data[row][col];
        const x = col * this.tileSize - cameraX;
        const y = row * this.tileSize - cameraY;

        // Couleur de base du tile
        ctx.fillStyle = TILE_COLORS[tileType] || '#000';
        ctx.fillRect(x, y, this.tileSize, this.tileSize);

        // ── Décorations par type ──
        this._renderTileDecoration(ctx, tileType, x, y, col, row);
      }
    }
  }

  /**
   * Ajoute des décorations visuelles aux tiles
   */
  _renderTileDecoration(ctx, type, x, y, col, row) {
    // Seed pseudo-aléatoire basé sur position (déterministe)
    const seed = (col * 7 + row * 13) % 17;

    switch (type) {
      case 0: // Herbe — petites fleurs / touffes
        if (seed < 3) {
          // Petite fleur
          const fx = x + (seed * 8 + 4);
          const fy = y + ((seed * 5 + 7) % 24) + 4;
          ctx.fillStyle = seed === 0 ? '#FFD700' : seed === 1 ? '#FF6B6B' : '#DDA0DD';
          ctx.fillRect(fx, fy, 3, 3);
          ctx.fillStyle = '#5a9c44';
          ctx.fillRect(fx + 1, fy + 3, 1, 2);
        } else if (seed < 6) {
          // Touffe d'herbe plus foncée
          ctx.fillStyle = '#3d6b2a';
          ctx.fillRect(x + seed * 2, y + seed + 10, 4, 3);
        }
        // Variation subtile de la couleur d'herbe
        if (seed % 3 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.05)';
          ctx.fillRect(x, y, this.tileSize, this.tileSize);
        }
        break;

      case 1: // Chemin — légères variations
        if (seed % 4 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(x + 4, y + 4, 6, 4);
        }
        if (seed % 5 === 0) {
          ctx.fillStyle = '#c4a473';
          ctx.fillRect(x + seed + 2, y + 12, 3, 3);
        }
        break;

      case 2: // Eau — reflets
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        if (seed % 3 === 0) {
          ctx.fillRect(x + 8, y + 6, 8, 2);
        }
        if (seed % 4 === 1) {
          ctx.fillRect(x + 16, y + 18, 6, 2);
        }
        // Bord plus foncé
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(x, y, this.tileSize, 1);
        ctx.fillRect(x, y, 1, this.tileSize);
        break;

      case 3: // Arbre — tronc + feuillage
        // Tronc
        ctx.fillStyle = '#5c3d1e';
        ctx.fillRect(x + 13, y + 18, 6, 14);
        // Feuillage (couronne)
        ctx.fillStyle = '#3a7d20';
        ctx.fillRect(x + 4, y + 4, 24, 16);
        ctx.fillStyle = '#2d6016';
        ctx.fillRect(x + 8, y + 2, 16, 4);
        // Highlight
        ctx.fillStyle = '#4a9d30';
        ctx.fillRect(x + 6, y + 6, 8, 6);
        break;
    }
  }
}

// Export global
window.GameMap = GameMap;
