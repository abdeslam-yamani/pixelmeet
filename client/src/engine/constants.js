// ══════════════════════════════════════════════════════════
// PixelMeet — Engine Constants
// ══════════════════════════════════════════════════════════

// ── Map ──
export const TILE_SIZE = 32;
export const MAP_COLS = 60;
export const MAP_ROWS = 40;
export const MAP_WIDTH = MAP_COLS * TILE_SIZE;  // 1920
export const MAP_HEIGHT = MAP_ROWS * TILE_SIZE; // 1280

// ── Player ──
export const PLAYER_SPEED = 3;
export const LERP_FACTOR = 0.15;
export const SPRITE_WIDTH = 16;
export const SPRITE_HEIGHT = 20;
export const HEAD_SIZE = 12;

// ── Proximity ──
export const CONNECT_RANGE = 200;
export const VIDEO_RANGE = 150;
export const FULL_AUDIO_RANGE = 80;
export const DISCONNECT_RANGE = 250;
export const MAX_CONNECTIONS = 10;

// ── Video ──
export const BUBBLE_W = 166;
export const BUBBLE_H = 96;
export const BUBBLE_GAP = 6;
export const BUBBLE_DURATION = 5000;

// ── Network ──
export const SEND_INTERVAL = 66; // ~15fps throttle

// ── Tile types ──
export const TILE_COLORS = {
  0:  '#c8c8c8',
  1:  '#d4a76a',
  2:  '#4a4a5a',
  3:  '#8B6914',
  4:  '#555577',
  5:  '#2d8a4e',
  6:  '#4a6a9a',
  7:  '#a89070',
  8:  '#e8e0d0',
  9:  '#666680',
  10: '#8b4513',
  11: '#f0f0f0',
  12: '#2a2a3a',
  13: '#7aaa6a',
  14: '#6b4e2a',
  15: '#8ab8d8',
};

export const BLOCKING_TILES = new Set([2, 3, 5, 9, 10, 11, 12, 14, 15]);

export const ZONES = [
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

export const PLAYER_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
  '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F',
  '#BB8FCE', '#76D7C4', '#F0B27A', '#85C1E9',
];
