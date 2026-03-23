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
const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const path = require('path');

// ── Configuration ──────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const MAP_WIDTH = 800;
const MAP_HEIGHT = 600;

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
const server = http.createServer(app);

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

// Servir les fichiers statiques depuis le dossier public/
app.use(express.static(path.join(__dirname, 'public')));

// Route principale — sert index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
  return {
    x: Math.floor(Math.random() * 500) + 150, // 150-650
    y: Math.floor(Math.random() * 300) + 150, // 150-450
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

// ── Démarrage du serveur ───────────────────────────────────
server.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║       🎮 PixelMeet — Serveur lancé       ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  URL locale : http://localhost:${PORT}       ║`);
  console.log(`║  PeerJS     : http://localhost:${PORT}/peerjs ║`);
  console.log('║  Socket.IO  : actif                       ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');
  console.log('En attente de connexions...');
});
