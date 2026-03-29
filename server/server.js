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

// Résoudre le chemin client (../client en local, ./client sur la VM)
const clientPath = fs.existsSync(path.join(__dirname, '..', 'client'))
  ? path.join(__dirname, '..', 'client')
  : path.join(__dirname, 'client');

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

// ── Gestion des connexions Socket.IO ───────────────────────
io.on('connection', (socket) => {
  playerCounter++;
  const spawnPos = randomSpawnPosition();
  const color = randomColor();

  // Créer l'objet joueur
  const player = {
    id: socket.id,
    peerId: null, // Sera rempli quand le client enregistre son PeerJS ID
    x: spawnPos.x,
    y: spawnPos.y,
    color: color,
    name: `Joueur ${playerCounter}`,
  };

  // Stocker le joueur
  players[socket.id] = player;

  console.log(`[CONNECT] ${player.name} (${socket.id}) rejoint à (${player.x}, ${player.y}) avec la couleur ${player.color}`);

  // ── Event: init ──
  // Envoyer au nouveau joueur ses données + tous les joueurs existants
  socket.emit('init', {
    id: socket.id,
    player: player,
    players: players,
    mapData: {
      width: MAP_WIDTH,
      height: MAP_HEIGHT,
      tileSize: 32,
    },
  });

  // ── Event: player:joined ──
  // Informer tous les autres joueurs de l'arrivée du nouveau
  socket.broadcast.emit('player:joined', player);

  // ────────────────────────────────────────────────────────
  // Écoute des events du client
  // ────────────────────────────────────────────────────────

  /**
   * Event: player:move
   * Le joueur a bougé — mettre à jour et broadcaster
   */
  socket.on('player:move', (data) => {
    if (!players[socket.id]) return;

    // Mettre à jour la position
    players[socket.id].x = data.x;
    players[socket.id].y = data.y;

    // Broadcaster aux autres joueurs
    socket.broadcast.emit('player:moved', {
      id: socket.id,
      x: data.x,
      y: data.y,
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
   * Event: chat:message
   * Le joueur envoie un message dans le chat
   */
  socket.on('chat:message', (data) => {
    console.log(`[CHAT] Reçu chat:message de ${socket.id}:`, JSON.stringify(data));
    if (!players[socket.id]) {
      console.warn(`[CHAT] Joueur ${socket.id} introuvable dans players — message ignoré`);
      return;
    }
    if (data.text && typeof data.text === 'string') {
      const text = data.text.substring(0, 500);
      console.log(`[CHAT] ${players[socket.id].name}: ${text}`);

      const payload = {
        id: socket.id,
        name: players[socket.id].name,
        text: text,
      };
      console.log(`[CHAT] Broadcast chat:message à tous sauf ${socket.id}:`, JSON.stringify(payload));
      socket.broadcast.emit('chat:message', payload);
    } else {
      console.warn(`[CHAT] Données invalides — data.text:`, typeof data.text, data.text);
    }
  });

  /**
   * Event: screenshare:state
   * Le joueur démarre ou arrête le partage d'écran
   */
  socket.on('screenshare:state', (data) => {
    console.log(`[SCREENSHARE] Reçu screenshare:state de ${socket.id}:`, JSON.stringify(data));
    if (!players[socket.id]) {
      console.warn(`[SCREENSHARE] Joueur ${socket.id} introuvable dans players — état ignoré`);
      return;
    }
    console.log(`[SCREENSHARE] ${players[socket.id].name} ${data.sharing ? 'partage son écran' : 'a arrêté le partage'}`);

    const payload = {
      id: socket.id,
      name: players[socket.id].name,
      sharing: !!data.sharing,
    };
    console.log(`[SCREENSHARE] Broadcast screenshare:state:`, JSON.stringify(payload));
    socket.broadcast.emit('screenshare:state', payload);
  });

  /**
   * Event: peer:register
   * Le client communique son PeerJS ID pour les connexions WebRTC
   */
  socket.on('peer:register', (data) => {
    if (!players[socket.id]) return;
    if (data.peerId) {
      players[socket.id].peerId = data.peerId;
      console.log(`[PEER] ${players[socket.id].name} (${socket.id}) enregistré avec peerId: ${data.peerId}`);

      // Broadcaster le peerId aux autres joueurs
      socket.broadcast.emit('peer:registered', {
        id: socket.id,
        peerId: data.peerId,
      });

      // Envoyer tous les peerIds existants à ce client
      // (pour qu'il connaisse les peerIds des joueurs déjà connectés)
      for (const id in players) {
        if (id !== socket.id && players[id].peerId) {
          socket.emit('peer:registered', {
            id: id,
            peerId: players[id].peerId,
          });
          console.log(`[PEER] Envoi peerId existant à ${players[socket.id].name}: ${players[id].name} → ${players[id].peerId}`);
        }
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
