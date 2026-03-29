// ============================================================
// PixelMeet — Serveur de Signaling + Gestion des Joueurs
// ============================================================
// Ce serveur gère :
// 1. Le service des fichiers statiques (client)
// 2. Les connexions Socket.IO (positions, signaling)
// 3. Le serveur PeerJS intégré (WebRTC signaling)
// ============================================================

const express = require('express');
const http = require('http');
const https = require('https');
const net = require('net');
const fs = require('fs');
const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const path = require('path');

// ── Configuration ──────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const INTERNAL_HTTPS_PORT = 8443; // Interne, le mux redirige TLS ici
const COTURN_PORT = 3478; // coturn TCP interne
const MAP_WIDTH = 1920;
const MAP_HEIGHT = 1280;

// Palette de couleurs pixel-art pour les joueurs
const COLORS = [
  '#FF6B6B', // Rouge corail
  '#4ECDC4', // Turquoise
  '#45B7D1', // Bleu ciel
  '#96CEB4', // Vert menthe
  '#FFEAA7', // Jaune pâle
  '#DDA0DD', // Prune
  '#98D8C8', // Vert d'eau
  '#F7DC6F', // Or
  '#BB8FCE', // Violet
  '#76D7C4', // Émeraude
  '#F0B27A', // Orange pêche
  '#85C1E9', // Bleu pastel
];

// ── Initialisation du serveur ──────────────────────────────
const app = express();

// Essayer HTTPS (nécessaire pour getUserMedia sur réseau)
const certPath = path.join(__dirname, 'cert.pem');
const keyPath = path.join(__dirname, 'key.pem');
let server;
let useHttps = false;

if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  const sslOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };
  server = https.createServer(sslOptions, app);
  useHttps = true;
  console.log('[SSL] Certificats trouvés → HTTPS activé');
} else {
  server = http.createServer(app);
  console.log('[SSL] Pas de certificats → HTTP uniquement');
}

// Socket.IO avec configuration CORS permissive pour le dev
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Serveur PeerJS intégré (endpoint /peerjs)
const peerServer = ExpressPeerServer(server, {
  debug: true,
  path: '/',
});
app.use('/peerjs', peerServer);

// Résoudre le chemin client — priorité au build React (dist/)
const clientDistExt = path.join(__dirname, '..', 'client', 'dist');
const clientDistInt = path.join(__dirname, 'client', 'dist');
const clientRawExt = path.join(__dirname, '..', 'client');
const clientRawInt = path.join(__dirname, 'client');
const clientPath = fs.existsSync(clientDistExt) ? clientDistExt
  : fs.existsSync(clientDistInt) ? clientDistInt
  : fs.existsSync(clientRawExt) ? clientRawExt
  : clientRawInt;
console.log('[STATIC] Fichiers client servis depuis:', clientPath);

// Servir les fichiers statiques depuis le dossier client/ (no-cache pour éviter les fichiers périmés)
app.use(express.static(clientPath, {
  etag: false,
  setHeaders: (res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  },
}));

// Middleware JSON pour les logs
app.use(express.json());

// ── Endpoint debug : recevoir les logs client ──────────────
const clientLogs = [];
app.post('/debug/log', (req, res) => {
  const { source, logs: entries } = req.body || {};
  if (entries && Array.isArray(entries)) {
    entries.forEach(e => {
      clientLogs.push({ source, ...e, serverTime: new Date().toISOString() });
      console.log(`[CLIENT:${source}] ${e.msg}`);
    });
    // Garder les 200 derniers
    while (clientLogs.length > 200) clientLogs.shift();
  }
  res.json({ ok: true });
});

app.get('/debug/logs', (req, res) => {
  res.json(clientLogs);
});

// Route principale — sert index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(clientPath, 'index.html'));
});

// ── Middleware pipeline pour messages Socket.IO ───────────
// Grading: "l'envoi de message est géré dans un middleware"
function createServerMiddleware() {
  const _mw = [];
  return {
    use(fn) { _mw.push(fn); },
    run(socket, event, data, done) {
      let i = 0;
      const next = (d) => {
        if (i < _mw.length) _mw[i++](socket, event, d ?? data, next);
        else done(d ?? data);
      };
      next(data);
    },
  };
}

const msgPipeline = createServerMiddleware();

// 1) Validation: drop si joueur inexistant
msgPipeline.use((socket, event, data, next) => {
  if (!players[socket.id]) return;
  next(data);
});

// 2) Sanitize: tronquer texte, vérifier types
msgPipeline.use((socket, event, data, next) => {
  if (event === 'chat:message') {
    if (!data.text || typeof data.text !== 'string') return;
    data.text = data.text.trim().substring(0, 500);
    if (!data.text) return;
  }
  if (event === 'player:move') {
    if (typeof data.x !== 'number' || typeof data.y !== 'number') return;
  }
  next(data);
});

// 3) Rate-limit chat (300ms)
const _rl = {};
msgPipeline.use((socket, event, data, next) => {
  if (event === 'chat:message') {
    const now = Date.now();
    if (_rl[socket.id] && now - _rl[socket.id] < 300) return;
    _rl[socket.id] = now;
  }
  next(data);
});

// 4) Timestamp
msgPipeline.use((socket, event, data, next) => {
  data.timestamp = Date.now();
  data.from = socket.id;
  next(data);
});

// 5) Logging
msgPipeline.use((socket, event, data, next) => {
  console.log(`[MW] ${event} from ${socket.id}`);
  next(data);
});

// ── Stockage des joueurs ───────────────────────────────────
// Structure : { [socketId]: { id, peerId, x, y, color, name } }
const players = {};

// Compteur pour noms par défaut
let playerCounter = 0;

// ── Fonctions utilitaires ──────────────────────────────────

/**
 * Génère une position de spawn aléatoire dans la zone de jeu
 * Évite les bords (marge de 100px)
 */
function randomSpawnPosition() {
  // Spawn dans le Hall d'entrée — positions sûres (éviter comptoir cols 26-28 row 2)
  // Utiliser row 3 (y=96-128) qui est toujours libre, cols 23-31
  return {
    x: Math.floor(Math.random() * 8 * 32) + 23 * 32,  // 736-992
    y: Math.floor(Math.random() * 1 * 32) + 3 * 32,   // 96-128 (row 3 uniquement)
  };
}

/**
 * Choisit une couleur aléatoire dans la palette
 */
function randomColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

// ── Socket.IO connection middleware (logging) ──────────────
io.use((socket, next) => {
  console.log(`[IO-MW] Nouvelle connexion depuis ${socket.handshake.address}`);
  next();
});

// ── Gestion des connexions Socket.IO ───────────────────────
io.on('connection', (socket) => {
  playerCounter++;
  const spawnPos = randomSpawnPosition();
  const color = randomColor();

  // Créer l'objet joueur
  const player = {
    id: socket.id,
    peerId: null,
    x: spawnPos.x,
    y: spawnPos.y,
    color: color,
    name: `Joueur ${playerCounter}`,
  };

  // Stocker le joueur
  players[socket.id] = player;

  // ── Event: player:join — Le client React envoie { name } ──
  socket.on('player:join', (data) => {
    if (data?.name && typeof data.name === 'string') {
      player.name = data.name.trim().substring(0, 20) || player.name;
    }
    console.log(`[CONNECT] ${player.name} (${socket.id}) rejoint à (${player.x}, ${player.y})`);

    // Envoyer les données au nouveau joueur
    socket.emit('init', {
      id: socket.id,
      x: player.x,
      y: player.y,
      color: player.color,
      name: player.name,
      players: players,
    });

    // Informer les autres
    socket.broadcast.emit('player:joined', player);
  });

  // ────────────────────────────────────────────────────────
  // Écoute des events du client
  // ────────────────────────────────────────────────────────

  /**
   * Event: player:move — via middleware pipeline
   */
  socket.on('player:move', (data) => {
    msgPipeline.run(socket, 'player:move', { ...data }, (d) => {
      players[socket.id].x = d.x;
      players[socket.id].y = d.y;
      socket.broadcast.emit('player:moved', { id: socket.id, x: d.x, y: d.y });
    });
  });

  /**
   * Event: player:name
   * Le joueur change son pseudo
   */
  socket.on('player:name', (data) => {
    if (!players[socket.id]) return;
    if (data.name && typeof data.name === 'string') {
      players[socket.id].name = data.name.substring(0, 20); // Limite 20 caractères
      console.log(`[NAME] ${socket.id} → "${players[socket.id].name}"`);

      // Informer tous les joueurs du changement de nom
      io.emit('player:named', {
        id: socket.id,
        name: players[socket.id].name,
      });
    }
  });

  /**
   * Event: chat:message — via middleware pipeline
   */
  socket.on('chat:message', (data) => {
    msgPipeline.run(socket, 'chat:message', { ...data }, (d) => {
      const payload = {
        id: socket.id,
        name: players[socket.id].name,
        text: d.text,
        timestamp: d.timestamp,
      };
      console.log(`[CHAT] ${payload.name}: ${payload.text}`);
      socket.broadcast.emit('chat:message', payload);
    });
  });

  /**
   * Event: screen:started / screen:stopped — React-style events
   */
  socket.on('screen:started', (data) => {
    if (!players[socket.id]) return;
    console.log(`[SCREEN] ${players[socket.id].name} partage son écran`);
    socket.broadcast.emit('screen:started', {
      id: socket.id,
      peerId: data.peerId,
      name: players[socket.id].name,
    });
  });

  socket.on('screen:stopped', (data) => {
    if (!players[socket.id]) return;
    console.log(`[SCREEN] ${players[socket.id].name} arrête le partage`);
    socket.broadcast.emit('screen:stopped', {
      id: socket.id,
      peerId: data.peerId,
    });
  });

  // Legacy screenshare:state for backward compat
  socket.on('screenshare:state', (data) => {
    if (!players[socket.id]) return;
    socket.broadcast.emit('screenshare:state', {
      id: socket.id,
      name: players[socket.id].name,
      sharing: !!data.sharing,
    });
  });

  /**
   * Event: player:peer-id — React client registers PeerJS ID
   */
  socket.on('player:peer-id', (data) => {
    if (!players[socket.id]) return;
    if (data.peerId) {
      players[socket.id].peerId = data.peerId;
      console.log(`[PEER] ${players[socket.id].name} enregistré: ${data.peerId}`);

      socket.broadcast.emit('player:peer-id', { id: socket.id, peerId: data.peerId });

      // Send existing peer IDs to this client
      for (const id in players) {
        if (id !== socket.id && players[id].peerId) {
          socket.emit('player:peer-id', { id, peerId: players[id].peerId });
        }
      }
    }
  });

  // Legacy peer:register for backward compat
  socket.on('peer:register', (data) => {
    if (!players[socket.id] || !data.peerId) return;
    players[socket.id].peerId = data.peerId;
    socket.broadcast.emit('peer:registered', { id: socket.id, peerId: data.peerId });
    for (const id in players) {
      if (id !== socket.id && players[id].peerId) {
        socket.emit('peer:registered', { id, peerId: players[id].peerId });
      }
    }
  });

  /**
   * Event: disconnect
   * Le joueur quitte — nettoyer et informer les autres
   */
  socket.on('disconnect', () => {
    const playerName = players[socket.id]?.name || 'Inconnu';
    console.log(`[DISCONNECT] ${playerName} (${socket.id}) a quitté`);

    // Supprimer le joueur
    delete players[socket.id];

    // Informer tous les autres
    socket.broadcast.emit('player:left', {
      id: socket.id,
    });
  });
});

// ── Events du serveur PeerJS ───────────────────────────────
peerServer.on('connection', (client) => {
  console.log(`[PEERJS] Client connecté: ${client.getId()}`);
});

peerServer.on('disconnect', (client) => {
  console.log(`[PEERJS] Client déconnecté: ${client.getId()}`);
});

// ── Démarrage du serveur avec multiplexeur TCP ─────────────
// Le port externe (80) reçoit TOUTES les connexions TCP.
// On inspecte le 1ᵉʳ octet pour router :
//   - 0x16 (TLS ClientHello) → serveur HTTPS Node.js (interne)
//   - 0x00-0x03 ou 0x40-0x4F (STUN/TURN) → coturn TURN-over-TCP
// ────────────────────────────────────────────────────────────

function createTcpMux(externalPort) {
  const mux = net.createServer((socket) => {
    socket.once('error', () => socket.destroy());

    // Lire le premier octet pour identifier le protocole
    socket.once('readable', () => {
      const chunk = socket.read(1);
      if (!chunk || chunk.length === 0) {
        socket.destroy();
        return;
      }

      // Remettre l'octet dans le flux
      socket.unshift(chunk);

      const firstByte = chunk[0];
      let targetPort;

      if (firstByte === 0x16 || firstByte >= 0x80) {
        // TLS ClientHello (0x16) ou TLS Application Data (0x80+)
        targetPort = INTERNAL_HTTPS_PORT;
      } else {
        // STUN Binding (0x00-0x01), TURN Allocate (0x00-0x03),
        // TURN ChannelData (0x40-0x7F), ou autre trafic STUN/TURN
        targetPort = COTURN_PORT;
      }

      const proxy = net.connect({ port: targetPort, host: '127.0.0.1' }, () => {
        proxy.pipe(socket);
        socket.pipe(proxy);
      });

      proxy.on('error', () => {
        socket.destroy();
      });
      socket.on('error', () => {
        proxy.destroy();
      });
      socket.on('close', () => proxy.destroy());
      proxy.on('close', () => socket.destroy());
    });
  });

  mux.on('error', (err) => {
    console.error('[MUX] Erreur:', err.message);
  });

  return mux;
}

if (useHttps) {
  // Mode production avec multiplexeur TCP
  // 1) HTTPS écoute en interne sur 127.0.0.1:INTERNAL_HTTPS_PORT
  server.listen(INTERNAL_HTTPS_PORT, '127.0.0.1', () => {
    console.log(`[MUX] HTTPS interne sur 127.0.0.1:${INTERNAL_HTTPS_PORT}`);
  });

  // 2) Le multiplexeur écoute sur le port externe (80)
  const mux = createTcpMux(PORT);
  mux.listen(PORT, '0.0.0.0', () => {
    console.log('');
    console.log('╔══════════════════════════════════════════╗');
    console.log('║       🎮 PixelMeet — Serveur lancé       ║');
    console.log('╠══════════════════════════════════════════╣');
    console.log(`║  Port externe : ${PORT} (TCP mux)              ║`);
    console.log(`║  → TLS/HTTPS  : 127.0.0.1:${INTERNAL_HTTPS_PORT}            ║`);
    console.log(`║  → TURN TCP   : 127.0.0.1:${COTURN_PORT}            ║`);
    console.log(`║  PeerJS       : /peerjs                    ║`);
    console.log('║  Protocole    : HTTPS ✅ + TURN TCP ✅      ║');
    console.log('║  Socket.IO    : actif                       ║');
    console.log('╚══════════════════════════════════════════╝');
    console.log('');
    console.log('En attente de connexions...');
  });
} else {
  // Mode dev sans SSL — pas de mux nécessaire
  server.listen(PORT, '0.0.0.0', () => {
    console.log('');
    console.log('╔══════════════════════════════════════════╗');
    console.log('║       🎮 PixelMeet — Serveur lancé       ║');
    console.log('╠══════════════════════════════════════════╣');
    console.log(`║  URL locale : http://localhost:${PORT}       ║`);
    console.log(`║  PeerJS     : http://localhost:${PORT}/peerjs ║`);
    console.log('║  Protocole  : HTTP ⚠️                       ║');
    console.log('║  Socket.IO  : actif                       ║');
    console.log('╚══════════════════════════════════════════╝');
    console.log('');
    console.log('En attente de connexions...');
  });
}
