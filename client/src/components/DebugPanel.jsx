// ══════════════════════════════════════════════════════════
// PixelMeet — DebugPanel component (F2 toggle)
// Real-time WebRTC, Network, Media diagnostic overlay
// ══════════════════════════════════════════════════════════
import { useState, useEffect, useRef, useCallback } from 'react';

const WATCHED_PREFIXES = ['[WEBRTC]', '[PROXIMITY]', '[PEER]', '[MEDIA]', '[NETWORK]', '[MAIN]', '[DEBUG]', '[CHAT]', '[SCREENSHARE]', '[Screen]', '[Socket]', '[GameEngine]'];
const MAX_LOGS = 100;

// Shared log buffer (persists across mounts)
const logBuffer = [];
let interceptInstalled = false;

function installLogIntercept() {
  if (interceptInstalled) return;
  interceptInstalled = true;

  const _origLog = console.log.bind(console);
  const _origWarn = console.warn.bind(console);
  const _origError = console.error.bind(console);

  function addLog(level, args) {
    const msg = Array.from(args).map(a => {
      if (a === null) return 'null';
      if (a === undefined) return 'undefined';
      if (typeof a === 'object') {
        try { return JSON.stringify(a); } catch { return String(a); }
      }
      return String(a);
    }).join(' ');

    if (WATCHED_PREFIXES.some(p => msg.includes(p))) {
      const now = new Date();
      const ts = now.toLocaleTimeString('fr-FR', { hour12: false }) + '.' + String(now.getMilliseconds()).padStart(3, '0');
      logBuffer.push({ ts, level, msg });
      if (logBuffer.length > MAX_LOGS) logBuffer.shift();
    }
  }

  console.log = function () { _origLog.apply(console, arguments); addLog('log', arguments); };
  console.warn = function () { _origWarn.apply(console, arguments); addLog('warn', arguments); };
  console.error = function () { _origError.apply(console, arguments); addLog('err', arguments); };
}

// Install immediately on import
installLogIntercept();

function colorize(state) {
  const colors = {
    open: '#0f0', connected: '#0f0', complete: '#0f0', stable: '#0f0',
    checking: '#ff0', connecting: '#ff0', new: '#ff0',
    disconnected: '#ffa500', closed: '#ffa500',
    failed: '#f44', destroyed: '#f44',
  };
  return colors[state] || '#fff';
}

export default function DebugPanel({ socketRef, gameStateRef, media, webrtc }) {
  const [visible, setVisible] = useState(false);
  const [, forceUpdate] = useState(0);
  const timerRef = useRef(null);

  // ── F2 toggle ──
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') { e.preventDefault(); setVisible(v => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ── Auto-refresh when visible ──
  useEffect(() => {
    if (visible) {
      timerRef.current = setInterval(() => forceUpdate(n => n + 1), 500);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [visible]);

  if (!visible) return null;

  const socket = socketRef?.current;
  const engine = gameStateRef?.current?.engine;
  const peer = webrtc?.peerRef?.current;
  const conns = webrtc?.connectionsRef?.current || {};
  const localStream = media?.streamRef?.current;

  return (
    <div
      style={{
        position: 'fixed', top: 0, right: 0, width: 500, height: '100vh',
        background: 'rgba(0,0,0,0.92)', color: '#0f0',
        fontFamily: '"Courier New", monospace', fontSize: 11,
        padding: 10, overflowY: 'auto', zIndex: 999999,
        borderLeft: '2px solid #0f0', userSelect: 'text',
      }}
    >
      <b style={{ color: 'yellow', fontSize: 13 }}>══ PixelMeet Debug (F2) ══</b><br /><br />

      {/* Network */}
      <Section title="NETWORK">
        socketId: {socket?.id ? <G>{socket.id}</G> : <R>null</R>}<br />
        connected: {socket?.connected ? <G>true</G> : <R>false</R>}<br />
      </Section>

      {/* PeerJS */}
      <Section title="PEERJS">
        peerId: {peer?.id ? <G>{peer.id}</G> : <R>null</R>}<br />
        status: {peer ? <span style={{ color: colorize(peer.open ? 'open' : peer.destroyed ? 'destroyed' : 'closed') }}>{peer.open ? 'open' : peer.destroyed ? 'destroyed' : 'closed'}</span> : <R>not init</R>}<br />
        activeConns: {webrtc?.activeConns ?? 0}<br />
      </Section>

      {/* Local Media */}
      <Section title="LOCAL MEDIA">
        {localStream ? (
          <>
            stream: <G>OUI</G><br />
            {(() => {
              const vt = localStream.getVideoTracks();
              const at = localStream.getAudioTracks();
              return (
                <>
                  vidéo: {vt.length} track(s) {vt.length > 0 && `(enabled=${vt[0].enabled}, state=${vt[0].readyState})`}<br />
                  audio: {at.length} track(s) {at.length > 0 && `(enabled=${at[0].enabled}, state=${at[0].readyState})`}<br />
                </>
              );
            })()}
          </>
        ) : (
          <>stream: <R>NULL</R><br /></>
        )}
      </Section>

      {/* Local Player */}
      <Section title="LOCAL PLAYER">
        {engine?.localPlayer ? (
          <>
            name: {engine.localPlayer.name}<br />
            pos: ({Math.round(engine.localPlayer.x)}, {Math.round(engine.localPlayer.y)})<br />
            zone: {engine.gameMap.getZoneName(engine.localPlayer.x, engine.localPlayer.y)}<br />
            showVideo: {String(engine.localPlayer.showVideo)}<br />
          </>
        ) : (
          <R>localPlayer is null — not spawned!</R>
        )}
        {gameStateRef?.current?.pendingInit && (
          <><br /><span style={{ color: 'orange' }}>⚠ pendingInit buffered (engine was not ready)</span><br /></>
        )}
      </Section>

      {/* Remote Players */}
      <Section title={`JOUEURS DISTANTS (${engine ? Object.keys(engine.remotePlayers).length : 0})`}>
        {engine && Object.keys(engine.remotePlayers).length === 0 && (
          <span style={{ color: 'gray' }}>(aucun joueur distant)</span>
        )}
        {engine && Object.entries(engine.remotePlayers).map(([id, rp]) => {
          const lp = engine.localPlayer;
          const dist = lp ? Math.round(Math.sqrt((rp.x - lp.x) ** 2 + (rp.y - lp.y) ** 2)) : '?';
          const conn = rp.peerId ? conns[rp.peerId] : null;

          return (
            <div key={id} style={{ marginBottom: 6 }}>
              <b style={{ color: 'white' }}>"{rp.name}"</b>{' '}
              <span style={{ color: 'gray' }}>({id.substring(0, 10)})</span><br />
              {'  '}peerId: {rp.peerId ? rp.peerId.substring(0, 14) + '...' : <R>NULL</R>}<br />
              {'  '}distance: <b>{dist}px</b><br />
              {'  '}showVideo: {String(rp.showVideo)} | opacity: {(rp.videoOpacity || 0).toFixed(1)}<br />
              {conn ? (
                <>
                  {'  '}call: {conn.call ? <span style={{ color: 'yellow' }}>EXISTS</span> : <R>NONE</R>}<br />
                  {conn.call?.peerConnection && (() => {
                    try {
                      const pc = conn.call.peerConnection;
                      return (
                        <>
                          {'  '}ICE: <span style={{ color: colorize(pc.iceConnectionState) }}>{pc.iceConnectionState}</span><br />
                          {'  '}conn: <span style={{ color: colorize(pc.connectionState) }}>{pc.connectionState}</span><br />
                          {'  '}signal: <span style={{ color: colorize(pc.signalingState) }}>{pc.signalingState}</span><br />
                        </>
                      );
                    } catch { return null; }
                  })()}
                  {rp.remoteStream ? (
                    <>
                      {'  '}remoteStream: <G>ACTIVE</G> (v:{rp.remoteStream.getVideoTracks().length} a:{rp.remoteStream.getAudioTracks().length})<br />
                    </>
                  ) : (
                    <>{'  '}remoteStream: <R>NONE</R><br /></>
                  )}
                </>
              ) : (
                <>{'  '}<R>⚠ Pas de connexion peer</R><br /></>
              )}
            </div>
          );
        })}
      </Section>

      {/* Logs */}
      <Section title={`LOGS (${logBuffer.length})`}>
        {logBuffer.slice(-40).map((log, i) => {
          const color = log.level === 'err' ? '#f44' : log.level === 'warn' ? '#fa0' : '#0f0';
          return (
            <div key={i}>
              <span style={{ color: '#666' }}>{log.ts}</span>{' '}
              <span style={{ color }}>{log.msg}</span>
            </div>
          );
        })}
      </Section>
    </div>
  );
}

/* Helpers */
function Section({ title, children }) {
  return (
    <>
      <br />
      <b style={{ color: 'cyan' }}>── {title} ──</b><br />
      {children}
    </>
  );
}
function G({ children }) { return <span style={{ color: 'lime' }}>{children}</span>; }
function R({ children }) { return <span style={{ color: 'red' }}>{children}</span>; }
