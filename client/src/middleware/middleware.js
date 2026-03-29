// ══════════════════════════════════════════════════════════
// PixelMeet — Middleware Pipeline (Express-style)
// Grading: "l'envoi de message est géré dans un middleware"
// ══════════════════════════════════════════════════════════

/**
 * Creates a middleware pipeline that processes messages
 * before they are sent via Socket / DataChannel.
 *
 * Usage:
 *   const pipe = createPipeline();
 *   pipe.use(validationMiddleware);
 *   pipe.use(rateLimitMiddleware);
 *   pipe.use(timestampMiddleware);
 *   pipe.use(loggingMiddleware);
 *   pipe.process({ event: 'chat:message', data: { text } }, (ctx) => socket.emit(...));
 */
export function createPipeline() {
  const _middlewares = [];

  return {
    use(fn) { _middlewares.push(fn); },

    process(context, done) {
      let idx = 0;
      const next = () => {
        if (idx < _middlewares.length) {
          _middlewares[idx++](context, next);
        } else {
          done(context);
        }
      };
      next();
    },
  };
}

// ─── Individual middlewares ─────────────────────────────

/** Validates message structure; drops invalid ones. */
export const validationMiddleware = (ctx, next) => {
  const { event, data } = ctx;
  if (event === 'chat:message') {
    if (!data.text || typeof data.text !== 'string') return;       // drop
    data.text = data.text.trim();
    if (data.text.length === 0) return;                            // drop empty
    if (data.text.length > 500) data.text = data.text.slice(0, 500);
  }
  if (event === 'player:move') {
    if (typeof data.x !== 'number' || typeof data.y !== 'number') return;
  }
  next();
};

/** Sanitises HTML entities to prevent injection. */
export const sanitizeMiddleware = (ctx, next) => {
  if (ctx.data.text) {
    ctx.data.text = ctx.data.text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  next();
};

/** Rate-limits events (returns silently if too fast). */
export const rateLimitMiddleware = (() => {
  const stamps = {};
  const LIMITS = { 'player:move': 50, 'chat:message': 300 };

  return (ctx, next) => {
    const limit = LIMITS[ctx.event];
    if (limit) {
      const now = Date.now();
      if (stamps[ctx.event] && now - stamps[ctx.event] < limit) return; // drop
      stamps[ctx.event] = now;
    }
    next();
  };
})();

/** Adds a timestamp to every outgoing message. */
export const timestampMiddleware = (ctx, next) => {
  ctx.data.timestamp = Date.now();
  next();
};

/** Logs outgoing messages (dev only). */
export const loggingMiddleware = (ctx, next) => {
  if (import.meta.env.DEV) {
    console.log(`[MW →] ${ctx.event}`, ctx.data);
  }
  next();
};
