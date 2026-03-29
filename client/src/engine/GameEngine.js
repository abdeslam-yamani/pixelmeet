// ══════════════════════════════════════════════════════════
// PixelMeet — GameEngine (orchestrates game loop)
// ══════════════════════════════════════════════════════════
import GameMap from './GameMap.js';
import Player from './Player.js';
import {
  CONNECT_RANGE, BUBBLE_W, BUBBLE_H, BUBBLE_GAP, BUBBLE_DURATION,
} from './constants.js';

export default class GameEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gameMap = new GameMap();
    this.localPlayer = null;
    this.remotePlayers = {};
    this.keys = {};
    this.chatInputFocused = false;
    this.cameraX = 0;
    this.cameraY = 0;
    this.running = false;
    this._rafId = null;

    // Callbacks
    this.onPositionChanged = null;
    this.onZoneChanged = null;
    this.onPlayerCountChanged = null;

    this._lastZone = '';

    this._resizeCanvas();
    this._bindInput();
    this._onResize = () => this._resizeCanvas();
    window.addEventListener('resize', this._onResize);
  }

  _resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  _bindInput() {
    this._onKeyDown = (e) => {
      if (this.chatInputFocused) return;
      this.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    };
    this._onKeyUp = (e) => {
      if (this.chatInputFocused) {
        for (const k in this.keys) this.keys[k] = false;
        return;
      }
      this.keys[e.code] = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  createLocalPlayer(data) {
    const safe = this.gameMap.findNearestWalkable(data.x, data.y);
    this.localPlayer = new Player({ ...data, x: safe.x, y: safe.y, isLocal: true });
    return this.localPlayer;
  }

  addRemotePlayer(data) {
    if (this.localPlayer && data.id === this.localPlayer.id) return;
    const safe = this.gameMap.findNearestWalkable(data.x, data.y);
    this.remotePlayers[data.id] = new Player({
      ...data, x: safe.x, y: safe.y, isLocal: false,
    });
    this.onPlayerCountChanged?.(1 + Object.keys(this.remotePlayers).length);
  }

  removeRemotePlayer(id) {
    if (this.remotePlayers[id]) {
      this.remotePlayers[id].clearRemoteStream();
      delete this.remotePlayers[id];
      this.onPlayerCountChanged?.(1 + Object.keys(this.remotePlayers).length);
    }
  }

  moveRemotePlayer(id, x, y) {
    this.remotePlayers[id]?.setTarget(x, y);
  }

  renamePlayer(id, name) {
    if (this.localPlayer?.id === id) this.localPlayer.name = name;
    if (this.remotePlayers[id]) this.remotePlayers[id].name = name;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this._update();
      this._render();
      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
  }

  _update() {
    if (!this.localPlayer) return;
    const px = this.localPlayer.x, py = this.localPlayer.y;
    this.localPlayer.update(this.gameMap, this.keys);

    if (this.localPlayer.x !== px || this.localPlayer.y !== py) {
      this.onPositionChanged?.(this.localPlayer.x, this.localPlayer.y);
    }

    for (const id in this.remotePlayers) {
      this.remotePlayers[id].update(this.gameMap, {});
    }

    // Camera
    this.cameraX = this.localPlayer.x - this.canvas.width / 2;
    this.cameraY = this.localPlayer.y - this.canvas.height / 2;
    this.cameraX = Math.max(0, Math.min(this.gameMap.width - this.canvas.width, this.cameraX));
    this.cameraY = Math.max(0, Math.min(this.gameMap.height - this.canvas.height, this.cameraY));

    // Zone
    const zone = this.gameMap.getZoneName(this.localPlayer.x, this.localPlayer.y);
    if (zone !== this._lastZone) {
      this._lastZone = zone;
      this.onZoneChanged?.(zone);
    }
  }

  _render() {
    const { ctx, canvas, cameraX, cameraY } = this;
    if (!ctx || !this.gameMap) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Map (pixel-art crisp)
    ctx.imageSmoothingEnabled = false;
    this.gameMap.render(ctx, cameraX, cameraY, canvas.width, canvas.height);

    // Proximity circle
    if (this.localPlayer) {
      const lx = this.localPlayer.x - cameraX;
      const ly = this.localPlayer.y - cameraY;
      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = '#4ECDC4';
      ctx.beginPath();
      ctx.arc(lx, ly, CONNECT_RANGE, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = '#4ECDC4';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Players (smooth rendering)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    this._layoutVideoBubbles();

    for (const id in this.remotePlayers) {
      this.remotePlayers[id].render(ctx, cameraX, cameraY);
    }
    if (this.localPlayer) {
      this.localPlayer.render(ctx, cameraX, cameraY);
    }

    // Chat bubbles
    this._drawChatBubbles();
  }

  _layoutVideoBubbles() {
    const withVideo = [];
    if (this.localPlayer?.showVideo) withVideo.push(this.localPlayer);
    for (const id in this.remotePlayers) {
      if (this.remotePlayers[id].showVideo) withVideo.push(this.remotePlayers[id]);
    }
    withVideo.forEach(p => { p.videoOffsetX = 0; p.videoOffsetY = 0; });
    if (withVideo.length < 2) return;

    const CLUSTER_DIST = BUBBLE_W + 20;
    const visited = new Set();
    const clusters = [];
    for (let i = 0; i < withVideo.length; i++) {
      if (visited.has(i)) continue;
      const cluster = [i]; visited.add(i);
      const queue = [i];
      while (queue.length) {
        const ci = queue.shift();
        for (let j = 0; j < withVideo.length; j++) {
          if (visited.has(j)) continue;
          const dx = withVideo[ci].x - withVideo[j].x;
          const dy = withVideo[ci].y - withVideo[j].y;
          if (Math.sqrt(dx * dx + dy * dy) < CLUSTER_DIST) {
            cluster.push(j); visited.add(j); queue.push(j);
          }
        }
      }
      if (cluster.length > 1) clusters.push(cluster);
    }

    for (const cluster of clusters) {
      const players = cluster.map(i => withVideo[i]).sort((a, b) => a.x - b.x);
      const n = players.length;
      const totalW = n * BUBBLE_W + (n - 1) * BUBBLE_GAP;
      let cx = 0, cy = 0;
      players.forEach(p => { cx += p.x; cy += p.y; });
      cx /= n; cy /= n;

      for (let i = 0; i < n; i++) {
        if (n > 3) {
          const row = Math.floor(i / 3);
          const colInRow = i % 3;
          const inRow = Math.min(3, n - row * 3);
          const rw = inRow * BUBBLE_W + (inRow - 1) * BUBBLE_GAP;
          const rx = -rw / 2 + colInRow * (BUBBLE_W + BUBBLE_GAP) + BUBBLE_W / 2;
          players[i].videoOffsetX = rx - (players[i].x - cx);
          players[i].videoOffsetY = -row * (BUBBLE_H + BUBBLE_GAP);
        } else {
          const slotX = -totalW / 2 + i * (BUBBLE_W + BUBBLE_GAP) + BUBBLE_W / 2;
          players[i].videoOffsetX = slotX - (players[i].x - cx);
        }
      }
    }
  }

  _drawChatBubbles() {
    const { ctx, cameraX, cameraY } = this;
    const all = [];
    if (this.localPlayer) all.push(this.localPlayer);
    for (const id in this.remotePlayers) all.push(this.remotePlayers[id]);

    const now = Date.now();
    for (const p of all) {
      if (!p.chatBubble) continue;
      if (now - p.chatBubble.timestamp > BUBBLE_DURATION) { p.chatBubble = null; continue; }

      const px = p.x - cameraX;
      const py = p.y - cameraY;
      const by = py - (p.showVideo ? 130 : 45);

      ctx.save();
      ctx.font = '12px "Inter", sans-serif';
      const tw = ctx.measureText(p.chatBubble.text).width;
      const pad = 8;
      const bw = tw + pad * 2;
      const bh = 22;
      const bx = px - bw / 2 + 8;
      const bby = by - bh;

      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.beginPath();
      ctx.roundRect(bx, bby, bw, bh, 6);
      ctx.fill();

      ctx.strokeStyle = 'rgba(78,205,196,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.beginPath();
      ctx.moveTo(px + 3, bby + bh);
      ctx.lineTo(px + 8, bby + bh + 5);
      ctx.lineTo(px + 13, bby + bh);
      ctx.fill();

      ctx.fillStyle = '#e0e0e0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.chatBubble.text, px + 8, bby + bh / 2);
      ctx.restore();
    }
  }
}
