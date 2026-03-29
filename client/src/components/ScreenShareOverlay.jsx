// ══════════════════════════════════════════════════════════
// PixelMeet — ScreenShareOverlay
// Full-screen overlay showing incoming screen share
// ══════════════════════════════════════════════════════════
import { useRef, useEffect } from 'react';

export default function ScreenShareOverlay({ stream, name, onClose }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
    return () => {
      if (videoRef.current) videoRef.current.srcObject = null; // eslint-disable-line
    };
  }, [stream]);

  // Escape key to close
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col animate-fadeIn">
      {/* Header bar */}
      <div className="flex items-center justify-between px-5 py-3 bg-black/60 border-b border-white/10">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm text-gray-300 font-medium">
            {name || 'Quelqu\'un'} partage son écran
          </span>
        </div>
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-xs bg-red-500/20 border border-red-500/30 rounded-lg
                     text-red-400 hover:bg-red-500/30 transition-colors"
        >
          Fermer
        </button>
      </div>

      {/* Video */}
      <div className="flex-1 flex items-center justify-center p-4">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="max-w-full max-h-full rounded-xl shadow-2xl"
          style={{ objectFit: 'contain' }}
        />
      </div>
    </div>
  );
}
