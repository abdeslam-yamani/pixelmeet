// ══════════════════════════════════════════════════════════
// PixelMeet — GameMap (procedural office map)
// ══════════════════════════════════════════════════════════
import {
  TILE_SIZE, MAP_COLS, MAP_ROWS, MAP_WIDTH, MAP_HEIGHT,
  TILE_COLORS, BLOCKING_TILES, ZONES,
} from './constants.js';

export default class GameMap {
  constructor() {
    this.width = MAP_WIDTH;
    this.height = MAP_HEIGHT;
    this.cols = MAP_COLS;
    this.rows = MAP_ROWS;
    this.tileSize = TILE_SIZE;
    this.tiles = generateOfficeMap();
    this._cache = null;
  }

  isWalkable(x, y) {
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
    return !BLOCKING_TILES.has(this.tiles[row][col]);
  }

  getZoneName(x, y) {
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    for (const z of ZONES) {
      if (col >= z.x1 && col <= z.x2 && row >= z.y1 && row <= z.y2) return z.name;
    }
    return '🚶 Couloir';
  }

  findNearestWalkable(x, y) {
    if (this.isWalkable(x, y)) return { x, y };
    for (let radius = 1; radius < 20; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          const nx = x + dx * TILE_SIZE;
          const ny = y + dy * TILE_SIZE;
          if (this.isWalkable(nx, ny)) return { x: nx, y: ny };
        }
      }
    }
    return { x: 25 * TILE_SIZE, y: 3 * TILE_SIZE };
  }

  render(ctx, cameraX, cameraY, viewW, viewH) {
    if (!this._cache) {
      this._cache = new OffscreenCanvas(this.width, this.height);
      const c = this._cache.getContext('2d');
      c.imageSmoothingEnabled = false;
      for (let r = 0; r < MAP_ROWS; r++) {
        for (let col = 0; col < MAP_COLS; col++) {
          const tile = this.tiles[r][col];
          c.fillStyle = TILE_COLORS[tile] || '#ff00ff';
          c.fillRect(col * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);

          // Details
          if (tile === 2) {
            c.fillStyle = 'rgba(255,255,255,0.05)';
            c.fillRect(col * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, 2);
            c.fillStyle = 'rgba(0,0,0,0.15)';
            c.fillRect(col * TILE_SIZE, r * TILE_SIZE + TILE_SIZE - 2, TILE_SIZE, 2);
          } else if (tile === 3 || tile === 12) {
            c.fillStyle = 'rgba(255,255,255,0.08)';
            c.fillRect(col * TILE_SIZE + 2, r * TILE_SIZE + 2, TILE_SIZE - 4, 2);
          } else if (tile === 5) {
            c.fillStyle = '#1a6b3a';
            c.fillRect(col * TILE_SIZE + 8, r * TILE_SIZE + 4, 16, 16);
            c.fillStyle = '#3aaf5e';
            c.fillRect(col * TILE_SIZE + 10, r * TILE_SIZE + 2, 12, 12);
            c.fillStyle = '#5b3a1a';
            c.fillRect(col * TILE_SIZE + 14, r * TILE_SIZE + 14, 4, 14);
          } else if (tile === 15) {
            c.fillStyle = 'rgba(255,255,255,0.12)';
            c.fillRect(col * TILE_SIZE + 2, r * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            c.strokeStyle = 'rgba(255,255,255,0.08)';
            c.lineWidth = 1;
            c.strokeRect(col * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE, 0, TILE_SIZE);
          } else if (tile === 7) {
            c.fillStyle = '#c4a882';
            c.fillRect(col * TILE_SIZE + 4, r * TILE_SIZE + 2, TILE_SIZE - 8, TILE_SIZE - 4);
            c.fillStyle = '#8a7050';
            c.fillRect(col * TILE_SIZE + TILE_SIZE / 2 - 2, r * TILE_SIZE + TILE_SIZE / 2 - 2, 4, 4);
          } else if (tile === 11) {
            c.fillStyle = '#e0e0e0';
            c.fillRect(col * TILE_SIZE + 2, r * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            c.strokeStyle = '#ccc';
            c.lineWidth = 1;
            c.strokeRect(col * TILE_SIZE + 4, r * TILE_SIZE + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          } else if (tile === 9) {
            c.fillStyle = '#555';
            c.fillRect(col * TILE_SIZE + 4, r * TILE_SIZE + 4, TILE_SIZE - 8, TILE_SIZE - 8);
            c.fillStyle = '#ff4444';
            c.fillRect(col * TILE_SIZE + 12, r * TILE_SIZE + 8, 4, 4);
            c.fillStyle = '#44ff44';
            c.fillRect(col * TILE_SIZE + 18, r * TILE_SIZE + 8, 4, 4);
          } else if (tile === 10) {
            c.fillStyle = '#7a3a10';
            c.fillRect(col * TILE_SIZE + 2, r * TILE_SIZE + 6, TILE_SIZE - 4, TILE_SIZE - 8);
            c.fillStyle = '#9a5a20';
            c.fillRect(col * TILE_SIZE + 4, r * TILE_SIZE + 4, TILE_SIZE - 8, 6);
          }

          // Grid
          c.strokeStyle = 'rgba(0,0,0,0.06)';
          c.lineWidth = 0.5;
          c.strokeRect(col * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }
    const sx = Math.max(0, Math.floor(cameraX));
    const sy = Math.max(0, Math.floor(cameraY));
    const sw = Math.min(this.width - sx, viewW);
    const sh = Math.min(this.height - sy, viewH);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this._cache, sx, sy, sw, sh, 0, 0, sw, sh);
    }
  }
}

// ══════════════════════════════════════════════════════════
// Procedural map generation (identical logic)
// ══════════════════════════════════════════════════════════
function generateOfficeMap() {
  const map = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    map[r] = [];
    for (let c = 0; c < MAP_COLS; c++) map[r][c] = 2;
  }

  const fill = (x1, y1, x2, y2, t) => {
    for (let r = y1; r <= y2 && r < MAP_ROWS; r++)
      for (let c = x1; c <= x2 && c < MAP_COLS; c++) map[r][c] = t;
  };
  const set = (c, r, t) => {
    if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) map[r][c] = t;
  };

  // Couloirs
  fill(1,5,58,6,0); fill(1,19,58,20,0); fill(1,29,58,30,0); fill(1,33,58,34,0);
  fill(13,1,14,38,0); fill(20,1,21,38,0); fill(33,1,34,38,0); fill(38,1,39,38,0);

  // Hall d'entrée
  fill(22,1,32,4,0);
  set(22,1,5); set(32,1,5); set(22,4,5); set(32,4,5);
  set(26,2,3); set(27,2,3); set(28,2,3);

  // Open Space
  fill(1,7,12,18,1);
  set(2,8,3); set(3,8,12); set(4,8,3); set(2,9,4); set(4,9,4);
  set(7,8,3); set(8,8,12); set(9,8,3); set(7,9,4); set(9,9,4);
  set(2,12,3); set(3,12,12); set(4,12,3); set(2,13,4); set(4,13,4);
  set(7,12,3); set(8,12,12); set(9,12,3); set(7,13,4); set(9,13,4);
  set(2,16,3); set(3,16,12); set(4,16,3); set(2,17,4); set(4,17,4);
  set(7,16,3); set(8,16,12); set(9,16,3); set(7,17,4); set(9,17,4);
  set(12,7,5); set(12,11,5); set(12,15,5); set(1,7,5); set(1,18,5);
  set(11,10,9);

  // Bureau A — Design
  fill(1,21,12,28,1);
  set(2,22,3); set(3,22,3); set(4,22,12); set(2,23,4);
  set(7,22,3); set(8,22,3); set(9,22,12); set(8,23,4);
  set(1,21,14); set(2,21,14); set(3,21,14);
  set(5,26,3); set(6,26,3);
  set(4,27,4); set(5,27,4); set(6,27,4); set(7,27,4);
  set(12,21,5); set(12,28,5); set(10,21,11); set(11,21,11);

  // Bureau B — Dev
  fill(1,31,12,32,1); fill(1,35,12,38,1);
  set(2,35,3); set(3,35,12); set(4,35,12); set(5,35,3); set(3,36,4); set(4,36,4);
  set(8,35,3); set(9,35,12); set(10,35,12); set(11,35,3); set(9,36,4); set(10,36,4);
  set(1,38,14); set(2,38,14); set(11,38,14); set(12,38,14); set(1,35,5); set(12,35,5);

  // Salle Meeting 1
  fill(22,7,32,14,6);
  for (let c = 22; c <= 32; c++) set(c,7,15);
  set(27,7,7);
  for (let r = 7; r <= 14; r++) { set(22,r,15); set(32,r,15); }
  set(22,10,7);
  fill(25,9,29,12,3);
  set(24,9,4); set(24,10,4); set(24,11,4); set(24,12,4);
  set(30,9,4); set(30,10,4); set(30,11,4); set(30,12,4);
  set(25,8,4); set(27,8,4); set(29,8,4);
  set(25,13,4); set(27,13,4); set(29,13,4);
  set(25,7,11); set(26,7,11); set(29,7,12);

  // Salle Meeting 2
  fill(22,21,32,28,6);
  for (let c = 22; c <= 32; c++) { set(c,21,15); set(c,28,15); }
  set(27,21,7);
  for (let r = 21; r <= 28; r++) { set(22,r,15); set(32,r,15); }
  fill(25,23,29,26,3);
  set(24,23,4); set(24,24,4); set(24,25,4); set(24,26,4);
  set(30,23,4); set(30,24,4); set(30,25,4); set(30,26,4);
  set(26,22,4); set(28,22,4); set(26,27,4); set(28,27,4);
  set(23,21,11); set(24,21,11); set(31,22,5); set(31,27,5);

  // Cafétéria
  fill(40,7,58,18,8);
  set(40,7,5); set(40,18,5); set(58,7,5); set(58,18,5);
  set(42,9,3); set(43,9,3); set(42,10,4); set(43,10,4);
  set(46,9,3); set(47,9,3); set(46,10,4); set(47,10,4);
  set(50,9,3); set(51,9,3); set(50,10,4); set(51,10,4);
  set(42,13,3); set(43,13,3); set(42,14,4); set(43,14,4);
  set(46,13,3); set(47,13,3); set(46,14,4); set(47,14,4);
  set(50,13,3); set(51,13,3); set(50,14,4); set(51,14,4);
  set(56,8,9); set(57,8,9); set(56,9,9); set(57,9,9);
  set(55,12,9); set(56,12,9);
  set(54,16,3); set(55,16,3); set(56,16,3); set(57,16,3);
  set(54,17,4); set(55,17,4); set(56,17,4); set(57,17,4);

  // Espace Détente
  fill(40,21,58,28,13);
  set(42,22,10); set(43,22,10); set(44,22,10);
  set(42,23,4); set(43,23,4); set(44,23,4);
  set(42,26,10); set(43,26,10); set(44,26,10);
  set(42,27,4); set(43,27,4); set(44,27,4);
  set(48,24,3); set(49,24,3); set(48,25,4); set(49,25,4);
  set(54,22,14); set(55,22,14); set(56,22,14);
  set(54,27,14); set(55,27,14);
  set(58,21,5); set(40,21,5); set(58,28,5); set(40,28,5);
  set(52,22,5); set(52,27,5);

  // Bureau C — Manager
  fill(40,35,52,38,1);
  set(42,36,3); set(43,36,12); set(44,36,3); set(43,37,4);
  set(48,36,3); set(49,36,12); set(50,36,3); set(49,37,4);
  set(40,35,5); set(52,35,5); set(40,38,5); set(52,38,5);
  set(41,35,14); set(42,35,14);
  set(46,35,11); set(47,35,11);

  // Salle Serveurs
  fill(54,35,58,38,1);
  set(55,36,14); set(56,36,14); set(57,36,14);
  set(55,37,12); set(56,37,12); set(57,37,12);
  set(54,35,15); set(58,35,15); set(54,38,15); set(58,38,15);
  for (let r = 35; r <= 38; r++) { set(54,r,15); set(58,r,15); }
  set(56,35,7);

  // Extra corridor connections
  fill(35,7,37,18,0); fill(35,21,37,28,0); fill(35,35,37,38,0);
  fill(15,7,19,18,0); fill(15,21,19,28,0); fill(15,31,19,38,0);

  return map;
}
