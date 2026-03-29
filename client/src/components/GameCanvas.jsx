// ══════════════════════════════════════════════════════════
// PixelMeet — GameCanvas component  (forwarded ref)
// ══════════════════════════════════════════════════════════
import { forwardRef } from 'react';

const GameCanvas = forwardRef(function GameCanvas(_props, ref) {
  return (
    <canvas
      ref={ref}
      className="absolute inset-0 w-full h-full block"
      style={{ imageRendering: 'pixelated' }}
    />
  );
});

export default GameCanvas;
