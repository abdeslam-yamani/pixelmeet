// ============================================================
// PixelMeet — debug.js — Panneau de debug WebRTC
// ============================================================
// Affiche en temps réel l'état des connexions WebRTC,
// capture les logs, et permet le diagnostic en live.
// Toggle avec F2.
// ============================================================

const Debug = (() => {
  const logs = [];
  const MAX_LOGS = 100;
  let panel = null;
  let visible = false;

  // Capturer console.log/warn/error pour les messages pertinents
  const _origLog = console.log.bind(console);
  const _origWarn = console.warn.bind(console);
  const _origError = console.error.bind(console);

  const WATCHED_PREFIXES = ['[WEBRTC]', '[PROXIMITY]', '[PEER]', '[MEDIA]', '[NETWORK]', '[MAIN]', '[DEBUG]'];

  function addLog(level, args) {
    const msg = Array.from(args).map(a => {
      if (a === null) return 'null';
      if (a === undefined) return 'undefined';
      if (typeof a === 'object') {
        try { return JSON.stringify(a); } catch(e) { return String(a); }
      }
      return String(a);
    }).join(' ');

    if (WATCHED_PREFIXES.some(p => msg.includes(p))) {
      const now = new Date();
      const ts = now.toLocaleTimeString('fr-FR', { hour12: false }) + '.' + String(now.getMilliseconds()).padStart(3, '0');
      logs.push({ ts, level, msg });
      if (logs.length > MAX_LOGS) logs.shift();
    }
  }

  console.log = function() { _origLog.apply(console, arguments); addLog('log', arguments); };
  console.warn = function() { _origWarn.apply(console, arguments); addLog('warn', arguments); };
  console.error = function() { _origError.apply(console, arguments); addLog('err', arguments); };

  function createPanel() {
    panel = document.createElement('div');
    panel.id = 'debug-panel';
    panel.style.cssText = [
      'position:fixed', 'top:0', 'right:0', 'width:500px', 'height:100vh',
      'background:rgba(0,0,0,0.92)', 'color:#0f0', 'font:11px "Courier New",monospace',
      'padding:10px', 'overflow-y:auto', 'z-index:999999', 'display:none',
      'border-left:2px solid #0f0', 'user-select:text'
    ].join(';');
    document.body.appendChild(panel);
  }

  function toggle() {
    if (!panel) createPanel();
    visible = !visible;
    panel.style.display = visible ? 'block' : 'none';
  }

  function getStateHTML() {
    let h = '<b style="color:yellow;font-size:13px">══ PixelMeet Debug (F2) ══</b><br><br>';

    // ── Network ──
    const myId = typeof Network !== 'undefined' ? Network.getMyId() : null;
    h += `<b style="color:cyan">── NETWORK ──</b><br>`;
    h += `  socketId: ${myId || '<span style="color:red">null</span>'}<br>`;

    // ── PeerJS ──
    h += `<br><b style="color:cyan">── PEERJS ──</b><br>`;
    if (typeof WebRTC !== 'undefined') {
      const state = WebRTC.getPeerState ? WebRTC.getPeerState() : null;
      if (state) {
        h += `  peerId: ${state.peerId || '<span style="color:red">null</span>'}<br>`;
        h += `  status: ${colorize(state.status)}<br>`;
        h += `  destroyed: ${state.destroyed}<br>`;
      } else {
        h += '  <span style="color:gray">(getPeerState non disponible)</span><br>';
      }
    } else {
      h += '  <span style="color:red">WebRTC module non chargé</span><br>';
    }

    // ── Local Media ──
    h += `<br><b style="color:cyan">── LOCAL MEDIA ──</b><br>`;
    if (typeof Media !== 'undefined') {
      const ls = Media.getLocalStream();
      if (ls) {
        const vt = ls.getVideoTracks();
        const at = ls.getAudioTracks();
        h += `  stream: <span style="color:lime">OUI</span><br>`;
        h += `  vidéo: ${vt.length} track(s) ${vt.length > 0 ? '(enabled=' + vt[0].enabled + ', readyState=' + vt[0].readyState + ')' : ''}<br>`;
        h += `  audio: ${at.length} track(s) ${at.length > 0 ? '(enabled=' + at[0].enabled + ', readyState=' + at[0].readyState + ')' : ''}<br>`;
      } else {
        h += `  stream: <span style="color:red">NULL</span><br>`;
      }
    }

    // ── Remote Players ──
    h += `<br><b style="color:cyan">── JOUEURS DISTANTS ──</b><br>`;
    if (typeof Game !== 'undefined' && typeof WebRTC !== 'undefined') {
      const remotePlayers = Game.getRemotePlayers();
      const conns = WebRTC.getPeerConnections();
      const localPlayer = Game.getLocalPlayer();
      const playerIds = Object.keys(remotePlayers);

      if (playerIds.length === 0) {
        h += '  <span style="color:gray">(aucun joueur distant)</span><br>';
      }

      for (const id of playerIds) {
        const rp = remotePlayers[id];
        const conn = conns[id];
        const dist = localPlayer && typeof Proximity !== 'undefined'
          ? Math.round(Proximity.getDistance(localPlayer, rp))
          : '?';

        h += `<br>  <b style="color:white">"${rp.name}"</b> <span style="color:gray">(${id.substring(0,10)})</span><br>`;
        h += `    peerId (player): ${rp.peerId ? rp.peerId.substring(0, 12) + '...' : '<span style="color:red">NULL</span>'}<br>`;
        h += `    distance: <b>${dist}px</b><br>`;

        if (conn) {
          h += `    conn.peerId: ${conn.peerId ? conn.peerId.substring(0, 12) + '...' : '<span style="color:red">null</span>'}<br>`;
          h += `    call: ${conn.call ? '<span style="color:yellow">EXISTS</span>' : '<span style="color:red">NONE</span>'}<br>`;

          if (conn.remoteStream) {
            const rvt = conn.remoteStream.getVideoTracks();
            const rat = conn.remoteStream.getAudioTracks();
            h += `    remoteStream: <span style="color:lime">ACTIVE</span> (v:${rvt.length} a:${rat.length})<br>`;
            if (rvt.length > 0) h += `      vidéo: enabled=${rvt[0].enabled} state=${rvt[0].readyState}<br>`;
            if (rat.length > 0) h += `      audio: enabled=${rat[0].enabled} state=${rat[0].readyState}<br>`;
          } else {
            h += `    remoteStream: <span style="color:red">NONE</span><br>`;
          }

          if (conn.callStartTime) {
            const elapsed = Math.round((Date.now() - conn.callStartTime) / 1000);
            h += `    callAge: <span style="color:orange">${elapsed}s (pending)</span><br>`;
          }

          // ICE state
          if (conn.call) {
            try {
              const pc = conn.call.peerConnection;
              if (pc) {
                h += `    ICE: ${colorize(pc.iceConnectionState)}<br>`;
                h += `    conn: ${colorize(pc.connectionState)}<br>`;
                h += `    signal: ${colorize(pc.signalingState)}<br>`;
              }
            } catch(e) {
              h += `    ICE: <span style="color:gray">inaccessible</span><br>`;
            }
          }

          h += `    audioEl: ${conn.audioEl ? 'vol=' + conn.audioEl.volume.toFixed(2) + ' muted=' + conn.audioEl.muted : 'null'}<br>`;
        } else {
          h += `    <span style="color:red">⚠ Pas d'entrée dans peerConnections</span><br>`;
        }

        h += `    showVideo: ${rp.showVideo} | opacity: ${(rp.videoOpacity||0).toFixed(1)}<br>`;
        h += `    videoEl: ${rp.videoEl ? 'readyState=' + rp.videoEl.readyState : 'null'}<br>`;
      }
    }

    // ── shouldInitiateCall test ──
    if (typeof WebRTC !== 'undefined' && typeof Game !== 'undefined' && typeof Network !== 'undefined') {
      const remotePlayers = Game.getRemotePlayers();
      const mySocketId = Network.getMyId();
      for (const id in remotePlayers) {
        const shouldI = WebRTC.shouldInitiateCall(mySocketId, id);
        h += `<br>  shouldInitiateCall("${mySocketId?.substring(0,6)}", "${id.substring(0,6)}"): <b>${shouldI ? '<span style="color:lime">OUI (je dois appeler)</span>' : '<span style="color:orange">NON (j\'attends l\'appel)</span>'}</b><br>`;
      }
    }

    // ── Logs ──
    h += `<br><b style="color:cyan">── LOGS (${logs.length}) ──</b><br>`;
    const recentLogs = logs.slice(-40);
    for (const log of recentLogs) {
      const color = log.level === 'err' ? '#f44' : log.level === 'warn' ? '#fa0' : '#0f0';
      h += `<span style="color:#666">${log.ts}</span> <span style="color:${color}">${escapeHtml(log.msg)}</span><br>`;
    }

    return h;
  }

  function colorize(state) {
    const colors = {
      'open': 'lime', 'connected': 'lime', 'complete': 'lime', 'stable': 'lime',
      'checking': 'yellow', 'connecting': 'yellow', 'new': 'yellow',
      'disconnected': 'orange', 'closed': 'orange',
      'failed': 'red', 'destroyed': 'red',
    };
    const c = colors[state] || 'white';
    return `<span style="color:${c}">${state || 'undefined'}</span>`;
  }

  function escapeHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  // Auto-update every 500ms
  setInterval(() => {
    if (panel && visible) {
      panel.innerHTML = getStateHTML();
    }
  }, 500);

  // Toggle with F2
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F2') { e.preventDefault(); toggle(); }
  });

  // Envoyer les logs au serveur toutes les 5s
  let lastSentIndex = 0;
  setInterval(() => {
    if (logs.length > lastSentIndex) {
      const newLogs = logs.slice(lastSentIndex);
      lastSentIndex = logs.length;
      const name = typeof Network !== 'undefined' ? Network.getMyId()?.substring(0,8) : 'anon';
      fetch('/debug/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: name, logs: newLogs }),
      }).catch(() => {});
    }
  }, 5000);

  // Auto-show on load after 3s
  setTimeout(() => {
    if (!panel) createPanel();
    visible = true;
    panel.style.display = 'block';
    console.log('[DEBUG] Panneau de debug activé (F2 pour toggle)');
  }, 3000);

  return { toggle, getLogs: () => logs };
})();

window.Debug = Debug;
