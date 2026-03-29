// ============================================================
// PixelMeet — map.js — Carte bureau open-space / télétravail
// ============================================================
// Grande carte 60x40 tiles (32px) → 1920x1280
// Environnement de bureau : couloirs, bureaux individuels,
// salles de meeting, cafétéria, espace détente
// ============================================================

const TILE_SIZE = 32;
const MAP_COLS = 60;
const MAP_ROWS = 40;
const MAP_WIDTH_PX = MAP_COLS * TILE_SIZE;   // 1920
const MAP_HEIGHT_PX = MAP_ROWS * TILE_SIZE;  // 1280

// ── Types de tiles ──────────────────────────────────────────
// 0  = Sol couloir (gris clair)
// 1  = Sol bureau (parquet)
// 2  = Mur (bloquant)
// 3  = Bureau/table (bloquant)
// 4  = Chaise (non-bloquant)
// 5  = Plante (bloquant)
// 6  = Sol salle meeting (moquette bleue)
// 7  = Porte (non-bloquant, zone spéciale)
// 8  = Sol cafétéria (carrelage)
// 9  = Machine café / distributeur (bloquant)
// 10 = Canapé (bloquant)
// 11 = Tableau blanc (bloquant — mural)
// 12 = Écran / moniteur sur bureau (bloquant)
// 13 = Sol espace détente (moquette verte)
// 14 = Étagère (bloquant)
// 15 = Mur vitré (bloquant, semi-transparent)

const TILE_COLORS = {
  0:  '#c8c8c8',  // Couloir — gris clair
  1:  '#d4a76a',  // Bureau — parquet chaud
  2:  '#4a4a5a',  // Mur — gris foncé
  3:  '#8B6914',  // Bureau/table — bois foncé
  4:  '#555577',  // Chaise — gris bleuté
  5:  '#2d8a4e',  // Plante — vert
  6:  '#4a6a9a',  // Salle meeting — moquette bleue
  7:  '#a89070',  // Porte — bois clair
  8:  '#e8e0d0',  // Cafétéria — carrelage beige
  9:  '#666680',  // Machine café — métal
  10: '#8b4513',  // Canapé
  11: '#f0f0f0',  // Tableau blanc
  12: '#2a2a3a',  // Écran
  13: '#7aaa6a',  // Détente — moquette verte
  14: '#6b4e2a',  // Étagère — bois
  15: '#8ab8d8',  // Mur vitré — bleu clair
};

// Tiles bloquantes
const BLOCKING_TILES = new Set([2, 3, 5, 9, 10, 11, 12, 14, 15]);

// ── Noms de zones (pour le HUD) ────────────────────────────
const ZONES = [
  { name: '🏢 Hall d\'entrée',     x1: 22, y1: 1,  x2: 32, y2: 4  },
  { name: '💻 Open Space',         x1: 1,  y1: 7,  x2: 12, y2: 18 },
  { name: '🏠 Bureau A — Design',  x1: 1,  y1: 21, x2: 12, y2: 28 },
  { name: '🏠 Bureau B — Dev',     x1: 1,  y1: 31, x2: 12, y2: 38 },
  { name: '📊 Salle Meeting 1',    x1: 22, y1: 7,  x2: 32, y2: 14 },
  { name: '📊 Salle Meeting 2',    x1: 22, y1: 21, x2: 32, y2: 28 },
  { name: '☕ Cafétéria',           x1: 40, y1: 7,  x2: 58, y2: 18 },
  { name: '🎮 Espace Détente',     x1: 40, y1: 21, x2: 58, y2: 28 },
  { name: '🏠 Bureau C — Manager', x1: 40, y1: 35, x2: 52, y2: 38 },
  { name: '📦 Salle Serveurs',     x1: 54, y1: 35, x2: 58, y2: 38 },
  { name: '🚶 Couloir',            x1: 0,  y1: 0,  x2: 59, y2: 39 },
];

// ── Génération procédurale de la carte ──────────────────────
function generateOfficeMap() {
  const map = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    map[r] = [];
    for (let c = 0; c < MAP_COLS; c++) {
      map[r][c] = 2; // Mur par défaut
    }
  }

  function fill(x1, y1, x2, y2, tile) {
    for (let r = y1; r <= y2 && r < MAP_ROWS; r++) {
      for (let c = x1; c <= x2 && c < MAP_COLS; c++) {
        map[r][c] = tile;
      }
    }
  }

  function set(c, r, tile) {
    if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) {
      map[r][c] = tile;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // COULOIRS PRINCIPAUX
  // ═══════════════════════════════════════════════════════════
  fill(1, 5, 58, 6, 0);    // Horizontal haut
  fill(1, 19, 58, 20, 0);  // Horizontal milieu
  fill(1, 29, 58, 30, 0);  // Horizontal bas-milieu
  fill(1, 33, 58, 34, 0);  // Horizontal bas

  fill(13, 1, 14, 38, 0);  // Vertical gauche
  fill(20, 1, 21, 38, 0);  // Vertical centre-gauche
  fill(33, 1, 34, 38, 0);  // Vertical centre-droit
  fill(38, 1, 39, 38, 0);  // Vertical droit

  // ═══════════════════════════════════════════════════════════
  // HALL D'ENTRÉE
  // ═══════════════════════════════════════════════════════════
  fill(22, 1, 32, 4, 0);
  set(22, 1, 5); set(32, 1, 5);
  set(22, 4, 5); set(32, 4, 5);
  set(26, 2, 3); set(27, 2, 3); set(28, 2, 3); // Comptoir accueil

  // ═══════════════════════════════════════════════════════════
  // OPEN SPACE
  // ═══════════════════════════════════════════════════════════
  fill(1, 7, 12, 18, 1);

  // Rangée 1
  set(2, 8, 3); set(3, 8, 12); set(4, 8, 3);
  set(2, 9, 4); set(4, 9, 4);
  set(7, 8, 3); set(8, 8, 12); set(9, 8, 3);
  set(7, 9, 4); set(9, 9, 4);

  // Rangée 2
  set(2, 12, 3); set(3, 12, 12); set(4, 12, 3);
  set(2, 13, 4); set(4, 13, 4);
  set(7, 12, 3); set(8, 12, 12); set(9, 12, 3);
  set(7, 13, 4); set(9, 13, 4);

  // Rangée 3
  set(2, 16, 3); set(3, 16, 12); set(4, 16, 3);
  set(2, 17, 4); set(4, 17, 4);
  set(7, 16, 3); set(8, 16, 12); set(9, 16, 3);
  set(7, 17, 4); set(9, 17, 4);

  set(12, 7, 5); set(12, 11, 5); set(12, 15, 5);
  set(1, 7, 5); set(1, 18, 5);
  set(11, 10, 9); // Imprimante

  // ═══════════════════════════════════════════════════════════
  // BUREAU A — Design
  // ═══════════════════════════════════════════════════════════
  fill(1, 21, 12, 28, 1);
  set(2, 22, 3); set(3, 22, 3); set(4, 22, 12);
  set(2, 23, 4);
  set(7, 22, 3); set(8, 22, 3); set(9, 22, 12);
  set(8, 23, 4);
  set(1, 21, 14); set(2, 21, 14); set(3, 21, 14);
  set(5, 26, 3); set(6, 26, 3);
  set(4, 27, 4); set(5, 27, 4); set(6, 27, 4); set(7, 27, 4);
  set(12, 21, 5); set(12, 28, 5);
  set(10, 21, 11); set(11, 21, 11);

  // ═══════════════════════════════════════════════════════════
  // BUREAU B — Dev
  // ═══════════════════════════════════════════════════════════
  fill(1, 31, 12, 32, 1);
  fill(1, 35, 12, 38, 1);
  set(2, 35, 3); set(3, 35, 12); set(4, 35, 12); set(5, 35, 3);
  set(3, 36, 4); set(4, 36, 4);
  set(8, 35, 3); set(9, 35, 12); set(10, 35, 12); set(11, 35, 3);
  set(9, 36, 4); set(10, 36, 4);
  set(1, 38, 14); set(2, 38, 14);
  set(11, 38, 14); set(12, 38, 14);
  set(1, 35, 5); set(12, 35, 5);

  // ═══════════════════════════════════════════════════════════
  // SALLE MEETING 1
  // ═══════════════════════════════════════════════════════════
  fill(22, 7, 32, 14, 6);
  for (let c = 22; c <= 32; c++) set(c, 7, 15);
  set(27, 7, 7);
  for (let r = 7; r <= 14; r++) { set(22, r, 15); set(32, r, 15); }
  set(22, 10, 7);
  fill(25, 9, 29, 12, 3);
  set(24, 9, 4); set(24, 10, 4); set(24, 11, 4); set(24, 12, 4);
  set(30, 9, 4); set(30, 10, 4); set(30, 11, 4); set(30, 12, 4);
  set(25, 8, 4); set(27, 8, 4); set(29, 8, 4);
  set(25, 13, 4); set(27, 13, 4); set(29, 13, 4);
  set(25, 7, 11); set(26, 7, 11);
  set(29, 7, 12);

  // ═══════════════════════════════════════════════════════════
  // SALLE MEETING 2
  // ═══════════════════════════════════════════════════════════
  fill(22, 21, 32, 28, 6);
  for (let c = 22; c <= 32; c++) { set(c, 21, 15); set(c, 28, 15); }
  set(27, 21, 7);
  for (let r = 21; r <= 28; r++) { set(22, r, 15); set(32, r, 15); }
  fill(25, 23, 29, 26, 3);
  set(24, 23, 4); set(24, 24, 4); set(24, 25, 4); set(24, 26, 4);
  set(30, 23, 4); set(30, 24, 4); set(30, 25, 4); set(30, 26, 4);
  set(26, 22, 4); set(28, 22, 4);
  set(26, 27, 4); set(28, 27, 4);
  set(23, 21, 11); set(24, 21, 11);
  set(31, 22, 5); set(31, 27, 5);

  // ═══════════════════════════════════════════════════════════
  // CAFÉTÉRIA
  // ═══════════════════════════════════════════════════════════
  fill(40, 7, 58, 18, 8);
  fill(40, 7, 42, 7, 9);
  set(44, 7, 9); set(46, 7, 9);
  set(43, 10, 3); set(43, 11, 4); set(44, 11, 4);
  set(48, 10, 3); set(48, 11, 4); set(49, 11, 4);
  set(53, 10, 3); set(53, 11, 4); set(54, 11, 4);
  set(43, 14, 3); set(43, 15, 4); set(44, 15, 4);
  set(48, 14, 3); set(48, 15, 4); set(49, 15, 4);
  set(53, 14, 3); set(53, 15, 4); set(54, 15, 4);
  set(57, 7, 9); set(58, 7, 9); set(56, 7, 9);
  set(40, 18, 5); set(58, 18, 5);
  set(46, 18, 5); set(52, 18, 5);

  // ═══════════════════════════════════════════════════════════
  // ESPACE DÉTENTE
  // ═══════════════════════════════════════════════════════════
  fill(40, 21, 58, 28, 13);
  fill(41, 22, 43, 22, 10);
  fill(41, 27, 43, 27, 10);
  fill(55, 22, 57, 22, 10);
  fill(55, 27, 57, 27, 10);
  set(42, 24, 3); set(43, 24, 3);
  set(55, 24, 3); set(56, 24, 3);
  set(48, 24, 3); set(49, 24, 3); set(50, 24, 3);
  set(40, 21, 14); set(58, 21, 14);
  set(44, 21, 5); set(54, 21, 5);
  set(40, 28, 5); set(58, 28, 5);

  // ═══════════════════════════════════════════════════════════
  // BUREAU C — Manager
  // ═══════════════════════════════════════════════════════════
  fill(40, 35, 52, 38, 1);
  set(44, 36, 3); set(45, 36, 3); set(46, 36, 3); set(47, 36, 12);
  set(45, 37, 4); set(46, 37, 4);
  set(44, 38, 4); set(47, 38, 4);
  set(40, 35, 14); set(41, 35, 14); set(42, 35, 14);
  set(52, 35, 5); set(52, 38, 5); set(40, 38, 5);
  set(49, 35, 11); set(50, 35, 11);

  // ═══════════════════════════════════════════════════════════
  // SALLE SERVEURS
  // ═══════════════════════════════════════════════════════════
  fill(54, 35, 58, 38, 0);
  set(55, 35, 14); set(56, 35, 14); set(57, 35, 14); set(58, 35, 14);
  set(55, 38, 14); set(56, 38, 14); set(57, 38, 14); set(58, 38, 14);

  // ═══════════════════════════════════════════════════════════
  // PORTES
  // ═══════════════════════════════════════════════════════════
  set(26, 5, 7); set(27, 5, 7);
  set(13, 10, 7); set(14, 10, 7);
  set(13, 24, 7); set(14, 24, 7);
  set(13, 31, 7); set(14, 31, 7);
  set(38, 12, 7); set(39, 12, 7);
  set(38, 24, 7); set(39, 24, 7);
  set(38, 36, 7); set(39, 36, 7);
  set(53, 36, 7); set(53, 37, 7);

  // Zone meeting → couloir
  fill(22, 14, 32, 14, 6);
  set(27, 14, 7);
  fill(22, 28, 32, 28, 6);

  // ═══════════════════════════════════════════════════════════
  // MURS EXTÉRIEURS
  // ═══════════════════════════════════════════════════════════
  for (let c = 0; c < MAP_COLS; c++) {
    set(c, 0, 2); set(c, MAP_ROWS - 1, 2);
  }
  for (let r = 0; r < MAP_ROWS; r++) {
    set(0, r, 2); set(MAP_COLS - 1, r, 2);
  }

  return map;
}

const MAP = generateOfficeMap();

// ── Classe GameMap ──────────────────────────────────────────
class GameMap {
  constructor() {
    this.data = MAP;
    this.cols = MAP_COLS;
    this.rows = MAP_ROWS;
    this.tileSize = TILE_SIZE;
    this.width = MAP_WIDTH_PX;
    this.height = MAP_HEIGHT_PX;
    this.zones = ZONES;
    this._cache = null;
  }

  getZoneName(px, py) {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    for (let i = 0; i < this.zones.length - 1; i++) {
      const z = this.zones[i];
      if (col >= z.x1 && col <= z.x2 && row >= z.y1 && row <= z.y2) {
        return z.name;
      }
    }
    return '🚶 Couloir';
  }

  getTileAt(px, py) {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return -1;
    return this.data[row][col];
  }

  isWalkable(x, y, halfW = 8, halfH = 10) {
    const corners = [
      { x: x - halfW, y: y - halfH },
      { x: x + halfW, y: y - halfH },
      { x: x - halfW, y: y + halfH },
      { x: x + halfW, y: y + halfH },
    ];
    for (const corner of corners) {
      const tile = this.getTileAt(corner.x, corner.y);
      if (tile === -1 || BLOCKING_TILES.has(tile)) return false;
    }
    return true;
  }

  /**
   * Trouve la position walkable la plus proche de (x, y)
   * Recherche en spirale si la position initiale est dans un mur
   */
  findNearestWalkable(x, y) {
    if (this.isWalkable(x, y)) return { x, y };
    // Recherche en spirale (pas de 4px, rayon max 320px = 10 tiles)
    for (let radius = 4; radius <= 320; radius += 4) {
      for (let angle = 0; angle < 360; angle += 15) {
        const rad = angle * Math.PI / 180;
        const nx = x + Math.cos(rad) * radius;
        const ny = y + Math.sin(rad) * radius;
        if (nx > 0 && ny > 0 && nx < this.width && ny < this.height && this.isWalkable(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
    // Fallback : centre de la carte
    return { x: this.width / 2, y: this.height / 2 };
  }

  _buildCache() {
    const offscreen = document.createElement('canvas');
    offscreen.width = this.width;
    offscreen.height = this.height;
    const ctx = offscreen.getContext('2d');

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const tileType = this.data[row][col];
        const x = col * this.tileSize;
        const y = row * this.tileSize;
        ctx.fillStyle = TILE_COLORS[tileType] || '#000';
        ctx.fillRect(x, y, this.tileSize, this.tileSize);
        this._renderTileDecoration(ctx, tileType, x, y, col, row);
      }
    }
    this._cache = offscreen;
  }

  render(ctx, cameraX, cameraY, viewW, viewH) {
    if (!this._cache) this._buildCache();
    const sx = Math.max(0, Math.floor(cameraX));
    const sy = Math.max(0, Math.floor(cameraY));
    const sw = Math.min(this.width - sx, viewW + 2);
    const sh = Math.min(this.height - sy, viewH + 2);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this._cache, sx, sy, sw, sh, 0, 0, sw, sh);
    }
  }

  _renderTileDecoration(ctx, type, x, y, col, row) {
    const seed = (col * 7 + row * 13) % 17;
    const ts = this.tileSize;

    switch (type) {
      case 0: // Couloir
        if (seed % 4 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.03)';
          ctx.fillRect(x, y, ts, ts);
        }
        if (seed % 7 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.06)';
          ctx.fillRect(x + 14, y + 14, 4, 4);
        }
        break;

      case 1: // Parquet
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y + 7, ts, 1);
        ctx.fillRect(x, y + 15, ts, 1);
        ctx.fillRect(x, y + 23, ts, 1);
        if (col % 2 === 0) {
          ctx.fillRect(x + 15, y, 1, ts);
        } else {
          ctx.fillRect(x + 8, y, 1, ts);
        }
        if (seed % 5 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x, y, ts, ts);
        }
        break;

      case 2: // Mur
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(x, y, ts, 2);
        ctx.fillRect(x, y, 2, ts);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x, y + ts - 2, ts, 2);
        ctx.fillRect(x + ts - 2, y, 2, ts);
        break;

      case 3: // Bureau/table
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x, y + ts - 2, ts, 2);
        ctx.fillRect(x + ts - 2, y, 2, ts);
        ctx.fillStyle = '#555';
        ctx.fillRect(x + 2, y + ts - 3, 3, 3);
        ctx.fillRect(x + ts - 5, y + ts - 3, 3, 3);
        break;

      case 4: // Chaise
        ctx.fillStyle = '#444466';
        ctx.fillRect(x + 6, y + 4, 20, 14);
        ctx.fillStyle = '#6666aa';
        ctx.fillRect(x + 8, y + 14, 16, 12);
        ctx.fillStyle = '#333';
        ctx.fillRect(x + 10, y + 28, 3, 3);
        ctx.fillRect(x + 19, y + 28, 3, 3);
        break;

      case 5: // Plante
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(x + 8, y + 20, 16, 10);
        ctx.fillRect(x + 6, y + 18, 20, 3);
        ctx.fillStyle = '#2d8a4e';
        ctx.fillRect(x + 4, y + 4, 24, 16);
        ctx.fillStyle = '#3aaa5e';
        ctx.fillRect(x + 8, y + 2, 16, 8);
        ctx.fillStyle = '#45cc6e';
        ctx.fillRect(x + 10, y + 6, 6, 4);
        break;

      case 6: // Moquette meeting
        if ((col + row) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(x, y, ts, ts);
        }
        break;

      case 7: // Porte
        ctx.fillStyle = '#7a6050';
        ctx.fillRect(x, y, ts, 3);
        ctx.fillRect(x, y + ts - 3, ts, 3);
        ctx.fillStyle = '#b89070';
        ctx.fillRect(x + 2, y + 3, ts - 4, ts - 6);
        ctx.fillStyle = '#FFD700';
        ctx.fillRect(x + ts - 10, y + 14, 4, 4);
        break;

      case 8: // Carrelage cafétéria
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);
        if ((col + row) % 2 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.03)';
          ctx.fillRect(x, y, ts, ts);
        }
        break;

      case 9: // Machine café / distributeur
        ctx.fillStyle = '#555566';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        ctx.fillStyle = '#3a3a4a';
        ctx.fillRect(x + 6, y + 4, ts - 12, 12);
        ctx.fillStyle = '#00ff00';
        ctx.fillRect(x + 8, y + 6, 4, 3);
        ctx.fillStyle = '#222';
        ctx.fillRect(x + 8, y + 20, 16, 8);
        break;

      case 10: // Canapé
        ctx.fillStyle = '#a0522d';
        ctx.fillRect(x + 2, y + 6, ts - 4, ts - 8);
        ctx.fillStyle = '#7a3a10';
        ctx.fillRect(x + 2, y + 2, ts - 4, 8);
        ctx.fillRect(x, y + 2, 4, ts - 4);
        ctx.fillRect(x + ts - 4, y + 2, 4, ts - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(x + 6, y + 10, 10, 6);
        break;

      case 11: // Tableau blanc
        ctx.fillStyle = '#ddd';
        ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
        ctx.fillStyle = '#f8f8f8';
        ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
        ctx.fillStyle = '#3366cc';
        ctx.fillRect(x + 8, y + 8, 12, 2);
        ctx.fillStyle = '#cc3333';
        ctx.fillRect(x + 6, y + 14, 16, 2);
        ctx.fillStyle = '#33aa33';
        ctx.fillRect(x + 10, y + 20, 8, 2);
        break;

      case 12: // Écran / moniteur
        ctx.fillStyle = '#333';
        ctx.fillRect(x + 12, y + 22, 8, 8);
        ctx.fillRect(x + 8, y + 28, 16, 3);
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(x + 4, y + 2, 24, 20);
        ctx.fillStyle = '#4ECDC4';
        ctx.fillRect(x + 6, y + 5, 10, 2);
        ctx.fillStyle = '#FF6B6B';
        ctx.fillRect(x + 6, y + 9, 16, 2);
        ctx.fillStyle = '#96CEB4';
        ctx.fillRect(x + 6, y + 13, 12, 2);
        ctx.fillStyle = '#FFEAA7';
        ctx.fillRect(x + 6, y + 17, 8, 2);
        break;

      case 13: // Moquette détente
        if (seed % 3 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fillRect(x, y, ts, ts);
        }
        break;

      case 14: // Étagère
        ctx.fillStyle = '#5a3e1a';
        ctx.fillRect(x + 2, y, 3, ts);
        ctx.fillRect(x + ts - 5, y, 3, ts);
        ctx.fillStyle = '#7a5e3a';
        ctx.fillRect(x + 2, y + 2, ts - 4, 3);
        ctx.fillRect(x + 2, y + 10, ts - 4, 3);
        ctx.fillRect(x + 2, y + 18, ts - 4, 3);
        ctx.fillRect(x + 2, y + 26, ts - 4, 3);
        const colors = ['#4ECDC4', '#FF6B6B', '#FFEAA7', '#DDA0DD'];
        ctx.fillStyle = colors[seed % 4];
        ctx.fillRect(x + 7, y + 5, 6, 5);
        ctx.fillStyle = colors[(seed + 1) % 4];
        ctx.fillRect(x + 16, y + 13, 5, 5);
        ctx.fillStyle = colors[(seed + 2) % 4];
        ctx.fillRect(x + 8, y + 21, 8, 5);
        break;

      case 15: // Mur vitré
        ctx.fillStyle = 'rgba(150, 200, 230, 0.3)';
        ctx.fillRect(x, y, ts, ts);
        ctx.fillStyle = '#6090b0';
        ctx.fillRect(x, y, ts, 2);
        ctx.fillRect(x, y + ts - 2, ts, 2);
        ctx.fillRect(x, y, 2, ts);
        ctx.fillRect(x + ts - 2, y, 2, ts);
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.moveTo(x + 4, y);
        ctx.lineTo(x + ts, y + ts - 4);
        ctx.lineTo(x + ts, y + ts);
        ctx.lineTo(x, y + 4);
        ctx.fill();
        break;
    }
  }
}

window.GameMap = GameMap;
window.MAP_WIDTH_PX = MAP_WIDTH_PX;
window.MAP_HEIGHT_PX = MAP_HEIGHT_PX;
