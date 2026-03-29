// ══════════════════════════════════════════════════════════
// PixelMeet — MediaControls component
// Mic / Camera / Screen-share toggle buttons
// ══════════════════════════════════════════════════════════
import { useCallback } from 'react';

export default function MediaControls({
  media,
  webrtc,
  screenShareActive,
}) {
  const handleScreenShare = useCallback(async () => {
    if (screenShareActive) {
      webrtc.stopScreenShare();
    } else {
      await webrtc.startScreenShare();
    }
  }, [screenShareActive, webrtc]);

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
      {/* Mic */}
      <button
        onClick={media.toggleMic}
        className={`btn-icon ${!media.micEnabled ? 'muted' : ''}`}
        title={media.micEnabled ? 'Couper le micro' : 'Activer le micro'}
      >
        {media.micEnabled ? (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4M12 15a3 3 0 003-3V5a3 3 0 00-6 0v7a3 3 0 003 3z" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707A1 1 0 0112 4.586v14.828a1 1 0 01-1.707.707L5.586 15z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
          </svg>
        )}
      </button>

      {/* Camera */}
      <button
        onClick={media.toggleCam}
        className={`btn-icon ${!media.camEnabled ? 'muted' : ''}`}
        title={media.camEnabled ? 'Couper la caméra' : 'Activer la caméra'}
      >
        {media.camEnabled ? (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
        )}
      </button>

      {/* Screen share */}
      <button
        onClick={handleScreenShare}
        className={`btn-icon ${screenShareActive ? 'sharing' : ''}`}
        title={screenShareActive ? 'Arrêter le partage' : 'Partager l\'écran'}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </button>

      {/* Active connections badge */}
      {webrtc.activeConns > 0 && (
        <div className="ml-2 glass-sm px-2.5 py-1 text-[10px] text-primary font-semibold flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
          {webrtc.activeConns} pair{webrtc.activeConns > 1 ? 's' : ''}
        </div>
      )}
    </div>
  );
}
