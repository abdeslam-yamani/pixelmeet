// ══════════════════════════════════════════════════════════
// PixelMeet — WelcomeScreen component
// ══════════════════════════════════════════════════════════
import { useState, useCallback } from 'react';

export default function WelcomeScreen({ onJoin }) {
  const [pseudo, setPseudo] = useState('');

  const handleSubmit = useCallback(
    (e) => {
      e?.preventDefault();
      onJoin(pseudo.trim());
    },
    [pseudo, onJoin],
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0a0a1a] via-[#0f1029] to-[#0a0a1a] select-none">
      {/* Subtle grid background */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTSAwIDEwIEwgNDAgMTAgTSAxMCAwIEwgMTAgNDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjAzKSIgc3Ryb2tlLXdpZHRoPSIxIi8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI2dyaWQpIi8+PC9zdmc+')] opacity-60" />

      <div className="relative glass-panel p-10 w-full max-w-md text-center animate-fadeIn">
        {/* Logo */}
        <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 mb-6">
          <span className="text-4xl">🎮</span>
          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-green-400 animate-pulse" />
        </div>

        <h1 className="text-4xl font-black bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-1">
          PixelMeet
        </h1>
        <p className="text-gray-500 text-sm mb-8">
          Monde pixel-art collaboratif avec visio en proximité
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="text-left">
            <label htmlFor="pseudo" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
              Ton pseudo
            </label>
            <input
              id="pseudo"
              type="text"
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              placeholder="Entrez votre pseudo..."
              maxLength={20}
              autoComplete="off"
              autoFocus
              className="input-field"
            />
          </div>

          <button
            type="submit"
            className="btn-primary w-full text-lg py-3.5 flex items-center justify-center gap-2 group"
          >
            <span>Rejoindre</span>
            <svg className="w-5 h-5 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        </form>

        <p className="text-gray-600 text-xs mt-6">
          Déplace-toi avec <kbd className="px-1.5 py-0.5 rounded bg-white/5 text-gray-400 text-[10px] font-mono">ZQSD</kbd> ou les flèches
        </p>
      </div>
    </div>
  );
}
