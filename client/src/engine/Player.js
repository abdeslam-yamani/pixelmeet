// ══════════════════════════════════════════════════════════
// PixelMeet — Player class
// ══════════════════════════════════════════════════════════
import {
  PLAYER_SPEED, LERP_FACTOR, SPRITE_WIDTH, SPRITE_HEIGHT, HEAD_SIZE,
} from './constants.js';

export default class Player {
  constructor({ id, x, y, color, name, isLocal = false, peerId = null }) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.color = color;
    this.name = name || 'Joueur';
    this.isLocal = isLocal;
    this.targetX = x;
    this.targetY = y;
    this.direction = 'down';
    this.isMoving = false;
    this.walkFrame = 0;
    this.bounceY = 0;
    this.peerId = peerId;

    // WebRTC
    this.remoteStream = null;
    this.videoEl = null;
    this.showVideo = false;
    this.videoOpacity = 0;
    this.audioVolume = 0;
    this.videoOffsetX = 0;
    this.videoOffsetY = 0;

    // Chat bubble
    this.chatBubble = null;

    this.headColor = this._lightenColor(this.color, 40);
  }

  update(gameMap, keys) {
    if (this.isLocal) {
      this._handleLocalMovement(gameMap, keys);
    } else {
      this._interpolatePosition();
    }
    if (this.isMoving) {
      this.walkFrame++;
      this.bounceY = Math.sin(this.walkFrame * 0.3) * 2;
    } else {
      this.bounceY = 0;
      this.walkFrame = 0;
    }
  }

  _handleLocalMovement(gameMap, keys) {
    let dx = 0, dy = 0;
    if (keys['ArrowUp'] || keys['KeyW'] || keys['KeyZ']) dy -= PLAYER_SPEED;
    if (keys['ArrowDown'] || keys['KeyS']) dy += PLAYER_SPEED;
    if (keys['ArrowLeft'] || keys['KeyA'] || keys['KeyQ']) dx -= PLAYER_SPEED;
    if (keys['ArrowRight'] || keys['KeyD']) dx += PLAYER_SPEED;

    if (dx !== 0 && dy !== 0) {
      const f = Math.SQRT1_2;
      dx *= f;
      dy *= f;
    }
    this.isMoving = dx !== 0 || dy !== 0;
    if (dx > 0) this.direction = 'right';
    else if (dx < 0) this.direction = 'left';
    if (dy > 0) this.direction = 'down';
    else if (dy < 0) this.direction = 'up';

    if (dx !== 0 && gameMap.isWalkable(this.x + dx, this.y)) this.x += dx;
    if (dy !== 0 && gameMap.isWalkable(this.x, this.y + dy)) this.y += dy;

    this.x = Math.max(10, Math.min(gameMap.width - 10, this.x));
    this.y = Math.max(10, Math.min(gameMap.height - 10, this.y));
  }

  _interpolatePosition() {
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0.5) {
      this.x += dx * LERP_FACTOR;
      this.y += dy * LERP_FACTOR;
      this.isMoving = true;
      if (Math.abs(dx) > Math.abs(dy)) this.direction = dx > 0 ? 'right' : 'left';
      else this.direction = dy > 0 ? 'down' : 'up';
    } else {
      this.x = this.targetX;
      this.y = this.targetY;
      this.isMoving = false;
    }
  }

  setTarget(x, y) { this.targetX = x; this.targetY = y; }

  setRemoteStream(stream) {
    this.remoteStream = stream;
    if (!this.videoEl) {
      this.videoEl = document.createElement('video');
      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
      this.videoEl.style.display = 'none';
      document.body.appendChild(this.videoEl);
    }
    this.videoEl.srcObject = stream;
    this.videoEl.play().catch(() => {});
    this.showVideo = true;
  }

  clearRemoteStream() {
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      if (this.videoEl.parentNode) this.videoEl.parentNode.removeChild(this.videoEl);
      this.videoEl = null;
    }
    this.remoteStream = null;
    this.showVideo = false;
  }

  render(ctx, cameraX, cameraY) {
    const drawX = Math.round(this.x - cameraX);
    const drawY = Math.round(this.y - cameraY + this.bounceY);

    ctx.save();

    // Body
    ctx.fillStyle = this.color;
    ctx.fillRect(drawX - SPRITE_WIDTH / 2, drawY - SPRITE_HEIGHT / 2, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(drawX - SPRITE_WIDTH / 2, drawY + SPRITE_HEIGHT / 2 - 3, SPRITE_WIDTH, 3);

    // Head
    const headY = drawY - SPRITE_HEIGHT / 2 - HEAD_SIZE + 2;
    ctx.fillStyle = this.headColor;
    ctx.fillRect(drawX - HEAD_SIZE / 2, headY, HEAD_SIZE, HEAD_SIZE);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(drawX - HEAD_SIZE / 2, headY, HEAD_SIZE, 2);

    // Eyes
    ctx.fillStyle = '#1a1a2e';
    const eyeY = headY + 4;
    const eyeSize = 2;
    if (this.direction === 'left') {
      ctx.fillRect(drawX - 4, eyeY, eyeSize, eyeSize);
      ctx.fillRect(drawX - 1, eyeY, eyeSize, eyeSize);
    } else if (this.direction === 'right') {
      ctx.fillRect(drawX, eyeY, eyeSize, eyeSize);
      ctx.fillRect(drawX + 3, eyeY, eyeSize, eyeSize);
    } else if (this.direction === 'up') {
      ctx.fillRect(drawX - 3, eyeY - 1, eyeSize, eyeSize);
      ctx.fillRect(drawX + 2, eyeY - 1, eyeSize, eyeSize);
    } else {
      ctx.fillRect(drawX - 3, eyeY + 1, eyeSize, eyeSize);
      ctx.fillRect(drawX + 2, eyeY + 1, eyeSize, eyeSize);
    }

    // Legs
    ctx.fillStyle = this._darkenColor(this.color, 30);
    const legY = drawY + SPRITE_HEIGHT / 2;
    const legW = 5, legH = 4;
    const legAnim = this.isMoving ? Math.sin(this.walkFrame * 0.4) * 2 : 0;
    ctx.fillRect(drawX - 5 + legAnim, legY, legW, legH);
    ctx.fillRect(drawX + 1 - legAnim, legY, legW, legH);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(drawX, drawY + SPRITE_HEIGHT / 2 + legH + 1, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Name
    ctx.font = 'bold 10px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(this.name, drawX + 1, headY - 5 + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(this.name, drawX, headY - 5);

    // Local indicator
    if (this.isLocal) {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.moveTo(drawX, headY - 12);
      ctx.lineTo(drawX - 4, headY - 8);
      ctx.lineTo(drawX + 4, headY - 8);
      ctx.fill();
    }

    ctx.restore();

    // Video bubble
    if (this.showVideo && this.videoEl && this.videoEl.readyState >= 2 && this.videoOpacity > 0) {
      this._renderVideoBubble(ctx, drawX, drawY);
    }
  }

  _renderVideoBubble(ctx, drawX, drawY) {
    const isLocal = this.isLocal;
    const w = isLocal ? 144 : 160;
    const h = isLocal ? 81 : 90;
    const bx = drawX - w / 2 + (this.videoOffsetX || 0);
    const by = drawY - SPRITE_HEIGHT / 2 - HEAD_SIZE - h - 16 + (this.videoOffsetY || 0);

    ctx.save();
    ctx.globalAlpha = this.videoOpacity;

    // Border
    const borderRadius = 10;
    ctx.fillStyle = isLocal ? 'rgba(78,205,196,0.35)' : 'rgba(255,255,255,0.18)';
    this._roundRect(ctx, bx - 3, by - 3, w + 6, h + 6, borderRadius + 2);
    ctx.fill();

    // Clip + draw video
    ctx.beginPath();
    this._roundRect(ctx, bx, by, w, h, borderRadius);
    ctx.clip();

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const vw = this.videoEl.videoWidth || w;
    const vh = this.videoEl.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const sw = vw * scale;
    const sh = vh * scale;

    // Mirror local video horizontally for natural self-view
    if (this.isLocal) {
      ctx.save();
      ctx.translate(bx + w, by);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, (w - sw) / 2, (h - sh) / 2, sw, sh);
      ctx.restore();
    } else {
      ctx.drawImage(this.videoEl, bx + (w - sw) / 2, by + (h - sh) / 2, sw, sh);
    }

    ctx.restore();

    // Arrow
    ctx.save();
    ctx.globalAlpha = this.videoOpacity;
    ctx.fillStyle = isLocal ? 'rgba(78,205,196,0.35)' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(drawX - 5, by + h + 3);
    ctx.lineTo(drawX, by + h + 10);
    ctx.lineTo(drawX + 5, by + h + 3);
    ctx.fill();
    ctx.restore();
  }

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

  _lightenColor(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, ((num >> 16) & 0xFF) + amount);
    const g = Math.min(255, ((num >> 8) & 0xFF) + amount);
    const b = Math.min(255, (num & 0xFF) + amount);
    return `rgb(${r},${g},${b})`;
  }

  _darkenColor(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, ((num >> 16) & 0xFF) - amount);
    const g = Math.max(0, ((num >> 8) & 0xFF) - amount);
    const b = Math.max(0, (num & 0xFF) - amount);
    return `rgb(${r},${g},${b})`;
  }
}
