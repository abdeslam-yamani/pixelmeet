// ══════════════════════════════════════════════════════════
// PixelMeet — HUD (heads-up display)
// Zone name, player count, player pseudo
// ══════════════════════════════════════════════════════════
import { useMemo } from 'react';

export default function HUD({ zone, playerCount, playerName }) {
  const countLabel = useMemo(
    () => `${playerCount} joueur${playerCount > 1 ? 's' : ''}`,
    [playerCount],
  );

  return (
    <div className="fixed top-4 left-4 z-20 flex flex-col gap-2 select-none pointer-events-none">
      {/* Zone */}
      <div className="glass-dark px-3 py-1.5 flex items-center gap-2">
        <span className="text-sm">{zone}</span>
      </div>

      {/* Player count */}
      <div className="glass-dark px-3 py-1.5 flex items-center gap-2 text-xs text-gray-400">
        <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
        {countLabel}
      </div>

      {/* Pseudo */}
      <div className="glass-dark px-3 py-1.5 text-xs text-primary font-medium truncate max-w-[160px]">
        {playerName}
      </div>
    </div>
  );
}
