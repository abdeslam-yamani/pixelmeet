# PixelMeet — Mémo Technique pour la Soutenance

## 1. Présentation du Projet

**PixelMeet** est une application web de type « Gather.town » : un monde 2D pixel-art dans lequel les joueurs se déplacent librement et interagissent entre eux via **visioconférence WebRTC de proximité**, **chat textuel temps réel** et **partage d'écran**.

### Fonctionnalités principales
| Fonctionnalité | Partie | Technologie clé |
|---|---|---|
| Carte 2D + déplacement multi-joueurs | P1 | Canvas 2D, Socket.IO |
| Gestion des salles et zones nommées | P2 | Génération procédurale de carte |
| Visio/audio WebRTC de proximité | P3 | PeerJS, getUserMedia, Web Audio API |
| Bulles vidéo sur les avatars + contrôles | P4 | Canvas vidéo rendering, React components |
| Chat textuel + partage d'écran | P5 | Socket.IO + getDisplayMedia, Middleware pipeline |
| Architecture nginx + déploiement | Infra | nginx reverse proxy, Vite build, OpenStack VM |

---

## 2. Architecture Globale

### 2.1 Structure du dépôt

```
projet-gath-tiw8/
├── client/                        # Frontend React + Tailwind CSS
│   ├── index.html                 # Point d'entrée HTML (Vite injecte le bundle)
│   ├── package.json               # Dépendances npm
│   ├── vite.config.js             # Config Vite — plugin React, proxy dev
│   ├── tailwind.config.js         # Config Tailwind — couleurs, animations
│   ├── postcss.config.js          # PostCSS — Tailwind + Autoprefixer
│   ├── src/
│   │   ├── main.jsx               # Point d'entrée React (ReactDOM.createRoot)
│   │   ├── App.jsx                # Composant racine — routing Welcome → Game
│   │   ├── index.css              # Styles + directives Tailwind
│   │   ├── components/
│   │   │   ├── WelcomeScreen.jsx  # Écran d'accueil — saisie pseudo
│   │   │   ├── GameScreen.jsx     # Composant principal — orchestre hooks + enfants
│   │   │   ├── GameCanvas.jsx     # Canvas HTML5 — carte, sprites, vidéos
│   │   │   ├── ChatPanel.jsx      # Chat temps réel (panneau + bulles)
│   │   │   ├── MediaControls.jsx  # Contrôles micro/caméra/screen share
│   │   │   ├── ScreenShareOverlay.jsx  # Overlay plein écran partage
│   │   │   ├── HUD.jsx            # Affichage zone, joueurs, pseudo
│   │   │   └── DebugPanel.jsx     # Panel debug WebRTC (F2)
│   │   ├── hooks/
│   │   │   ├── useSocket.js       # Hook Socket.IO + middleware pipeline
│   │   │   ├── useMedia.js        # Hook getUserMedia (caméra/micro)
│   │   │   ├── useWebRTC.js       # Hook PeerJS — P2P, proximité, audio, screen share
│   │   │   └── useGameEngine.js   # Hook moteur de jeu — boucle RAF
│   │   ├── engine/
│   │   │   ├── constants.js       # Constantes (tiles, proximité, vitesse)
│   │   │   ├── GameEngine.js      # Moteur de jeu (boucle RAF, input, rendu)
│   │   │   ├── GameMap.js         # Carte procédurale, collisions, zones
│   │   │   └── Player.js          # Joueur (sprite, mouvement, vidéo)
│   │   └── middleware/
│   │       └── middleware.js       # Pipeline de middlewares Express-style
│   ├── assets/                    # Tilesets PNG
│   └── dist/                      # Build de production (Vite)
├── server/
│   ├── server.js                  # Serveur Node.js (Express + Socket.IO + PeerJS + TCP Mux)
│   └── package.json               # Dépendances serveur
├── pixelmeet.conf                 # Configuration nginx
├── .gitlab-ci.yml                 # Pipeline CI/CD GitLab
└── README.md
```

### 2.2 Séparation Client / Serveur

- **`client/`** — Application React 18 construite avec Vite. Dépendances npm : `react`, `react-dom`, `peerjs`, `socket.io-client`, `tailwindcss`, `@vitejs/plugin-react`.
- **`server/`** — Serveur Node.js léger avec Express, Socket.IO et PeerJS Server intégré.

Le serveur sert le build React (`dist/`) en production :
```js
const clientDistExt = path.join(__dirname, '..', 'client', 'dist');
const clientPath = fs.existsSync(clientDistExt) ? clientDistExt : ...;
```

### 2.3 Architecture de Déploiement (Production)

```
┌─── Internet ────────────────────────────────────────────┐
│  Client (navigateur)                                     │
│  https://192.168.166.120:80                              │
└───────────────┬─────────────────────────────────────────┘
                │ TLS (port 80)
                ▼
┌─── VM OpenStack (ubuntu@192.168.166.120) ───────────────┐
│                                                          │
│  ┌── nginx (pixelmeet.conf) ────────────────────────┐   │
│  │  listen 80 ssl                                     │   │
│  │  ssl_certificate /etc/nginx/cert.pem               │   │
│  │  Proxy pass → http://127.0.0.1:3000                │   │
│  │  + WebSocket Upgrade headers                       │   │
│  └────────────────────┬─────────────────────────────┘   │
│                       │                                   │
│              ┌────────▼────────┐                         │
│              │ Node.js :3000    │                         │
│              │ ├─ Express       │  ← Build React (dist/)  │
│              │ ├─ Socket.IO     │  ← Signaling temps réel │
│              │ └─ PeerJS Server │  ← WebRTC signaling     │
│              └─────────────────┘                         │
│                                                          │
│              ┌─────────────────┐                         │
│              │ coturn :3478     │  ← TURN relay (TCP)     │
│              │ user: pixelmeet  │                         │
│              └─────────────────┘                         │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**nginx** — terminaison SSL sur le port 80, proxie HTTP/WebSocket vers Node.js (:3000).
**Port 80** — seul port ouvert sur la VM OpenStack.

**Configuration nginx (`pixelmeet.conf`) :**
```nginx
server {
    listen 80 ssl default_server;
    ssl_certificate /etc/nginx/cert.pem;
    ssl_certificate_key /etc/nginx/key.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";   # ← essentiel pour WebSocket
        proxy_set_header Host $host;
    }
}
```

Les headers `Upgrade` et `Connection "upgrade"` sont **critiques** pour Socket.IO et PeerJS (WebSocket).

### 2.4 Multiplexeur TCP (mode alternatif)

Sans nginx, `server.js` intègre un mux TCP qui inspecte le 1er octet de chaque connexion :
- `0x16` / `0x80+` (TLS) → Node.js HTTPS (`127.0.0.1:8443`)
- Autres (STUN/TURN) → coturn (`127.0.0.1:3478`)

Permet de faire cohabiter **HTTPS et TURN-over-TCP sur le même port**.

---

## 3. Stack Technique

### 3.1 Backend (server/)

| Composant | Version | Rôle |
|---|---|---|
| **Node.js** | v22.14.0 | Runtime JavaScript côté serveur |
| **Express** | ^4.18.2 | Framework HTTP — sert le build React (dist/) + endpoints REST |
| **Socket.IO** | ^4.7.4 | Serveur WebSocket — événements temps réel (positions, chat, signaling) |
| **peer** (ExpressPeerServer) | ^1.0.2 | Serveur de signaling WebRTC intégré (endpoint `/peerjs`) |
| **uuid** | ^9.0.0 | Génération d'identifiants uniques |
| **nginx** | — | Reverse proxy SSL + WebSocket upgrade |
| **coturn** | — | Serveur TURN relay (NAT traversal) |

### 3.2 Frontend (client/)

| Composant | Version | Rôle |
|---|---|---|
| **React** | ^18.2.0 | Bibliothèque UI — composants fonctionnels + hooks (`useState`, `useRef`, `useCallback`, `useEffect`, `useMemo`) |
| **Tailwind CSS** | ^3.4.0 | Framework CSS utilitaire — design system (couleurs, responsive, glass-panel) |
| **Vite** | ^5.0.8 | Bundler / dev server — HMR instantané, build optimisé, plugin React |
| **Canvas 2D** | — | API native — rendu carte pixel-art, sprites animés, bulles vidéo |
| **PeerJS** | ^1.5.4 | Client WebRTC — connexions P2P audio/vidéo et data channels |
| **Socket.IO Client** | ^4.7.4 | Client WebSocket — communication temps réel avec le serveur |
| **Web Audio API** | — | `AudioContext` + `GainNode` — volume audio spatialisé par distance |
| **getUserMedia** | — | Capture caméra 320×240 @ 15fps + micro (echoCancellation, noiseSuppression) |
| **getDisplayMedia** | — | Capture d'écran 1920×1080 @ 15fps |

### 3.3 Dépendances

**Côté serveur** (npm) : `express`, `socket.io`, `peer`, `uuid`
**Côté client** (npm) : `react`, `react-dom`, `peerjs`, `socket.io-client`, `tailwindcss`, `vite`, `@vitejs/plugin-react`, `autoprefixer`, `postcss`

---

## 4. Fonctionnement Détaillé par Module

### 4.1 Architecture React — Composants et Hooks

L'application suit une architecture **React fonctionnelle** :

```
main.jsx  →  App.jsx  →  WelcomeScreen (pseudo) / GameScreen (jeu)
                              │
                              ├── useSocket()       ← Socket.IO + middleware
                              ├── useMedia()        ← getUserMedia
                              ├── useWebRTC()       ← PeerJS, proximité, audio
                              ├── useGameEngine()   ← Moteur de jeu
                              │
                              ├── GameCanvas        ← <canvas> ref
                              ├── ChatPanel         ← Messages
                              ├── MediaControls     ← Boutons mic/cam/screen
                              ├── ScreenShareOverlay← Overlay fullscreen
                              ├── HUD               ← Zone, joueurs
                              └── DebugPanel        ← F2 toggle
```

**`GameScreen.jsx`** est le composant central : il instancie les 4 hooks, gère l'état UI et distribue les données aux composants enfants via props.

### 4.2 Carte et Monde (`GameMap.js`)

- **Taille** : 60×40 tiles de 32px → **1920×1280 pixels**
- **Génération procédurale** : `generateOfficeMap()` côté client
- **16 types de tiles** : sol, parquet, mur, bureau, chaise, plante, moquette, porte, carrelage, machine café, canapé, tableau, écran, moquette détente, étagère, mur vitré
- **Collisions** : `BLOCKING_TILES = {2, 3, 5, 9, 10, 11, 12, 14, 15}`
- **11 zones nommées** : Hall, Open Space, Bureau A/B/C, Meeting 1/2, Cafétéria, Détente, Serveurs, Couloir
- **Cache image** : carte pré-rendue dans un `OffscreenCanvas` → `drawImage()` chaque frame
- **Anti-spawn murs** : `findNearestWalkable(x, y)` — recherche en spirale

### 4.3 Joueur (`Player.js`)

- **Mouvement** : ZQSD + flèches, 3px/frame, normalisation diagonale
- **Collisions** : vérification X puis Y → glissement le long des murs
- **LERP** : joueurs distants interpolés (factor = 0.15)
- **Sprite** : corps 16×20px + tête 12px + yeux + jambes animées (bounce sinusoïdal)
- **Vidéo** : bulle 166×96px (distants), 144×81px (local), ratio 16:9

### 4.4 Middleware Pipeline (`middleware.js`)

**Concept clé** : l'envoi de messages passe par un **pipeline de middlewares Express-style**, côté client ET côté serveur.

#### Comment ça fonctionne

```js
export function createPipeline() {
  const _middlewares = [];
  return {
    use(fn) { _middlewares.push(fn); },
    process(context, done) {
      let idx = 0;
      const next = () => {
        if (idx < _middlewares.length) {
          _middlewares[idx++](context, next);
        } else {
          done(context);   // Tous les middlewares passés → envoi final
        }
      };
      next();
    },
  };
}
```

Chaque middleware reçoit `(context, next)`. S'il n'appelle pas `next()`, le message est **rejeté silencieusement** (rate limit, validation failed, etc.).

#### Middlewares côté client (useSocket.js)

| Middleware | Rôle |
|---|---|
| `validationMiddleware` | Vérifie structure (text non vide, x/y numériques), tronque à 500 chars |
| `sanitizeMiddleware` | Échappe `&`, `<`, `>` → prévention XSS |
| `rateLimitMiddleware` | 50ms pour `player:move`, 300ms pour `chat:message` |
| `timestampMiddleware` | Ajoute `data.timestamp = Date.now()` |
| `loggingMiddleware` | Console.log en dev (`import.meta.env.DEV`) |

#### Middlewares côté serveur (server.js)

Le serveur a un pipeline indépendant pour `player:move` et `chat:message` :
1. **Validation** : rejette si joueur inexistant
2. **Sanitize** : tronque texte, vérifie types
3. **Rate-limit** : 300ms pour le chat
4. **Timestamp** : ajoute timestamp + `from: socket.id`
5. **Logging** : log chaque event

#### Middleware Socket.IO (connexion)

Le serveur utilise aussi un middleware Socket.IO de connexion :
```js
io.use((socket, next) => {
  console.log(`[IO-MW] Nouvelle connexion depuis ${socket.handshake.address}`);
  next();
});
```

### 4.5 Hook `useSocket.js` — Réseau + Middleware

Le hook intègre le pipeline côté client dans `useMemo` (stable across renders) et expose `emit()` :

```js
const emit = useCallback((event, data) => {
  pipeline.process({ event, data: { ...data } }, (ctx) => {
    socketRef.current?.connected && socketRef.current.emit(ctx.event, ctx.data);
  });
}, [pipeline]);
```

#### Events Socket.IO

| Event | Direction | Données | Rôle |
|---|---|---|---|
| `player:join` | Client → Serveur | `{name}` | Rejoindre la partie |
| `init` | Serveur → Client | `{id, x, y, color, name, players}` | Initialisation |
| `player:joined` | Serveur → Tous | `{id, x, y, color, name, peerId}` | Nouveau joueur |
| `player:move` | Client → Serveur | `{x, y}` | Position (via middleware) |
| `player:moved` | Serveur → Tous | `{id, x, y}` | Broadcast position |
| `player:name` | Client → Serveur | `{name}` | Changement pseudo |
| `player:named` | Serveur → Tous | `{id, name}` | Broadcast pseudo |
| `player:left` | Serveur → Tous | `{id}` | Déconnexion |
| `player:peer-id` | Bidirectionnel | `{peerId}` / `{id, peerId}` | Enregistrement PeerJS ID |
| `chat:message` | Bidirectionnel | `{text}` / `{id, name, text}` | Message chat (via middleware) |
| `screen:started` | Bidirectionnel | `{peerId}` / `{id, peerId, name}` | Début partage écran |
| `screen:stopped` | Bidirectionnel | `{peerId}` / `{id, peerId}` | Fin partage écran |

### 4.6 WebRTC et Proximité (`useWebRTC.js`)

Hook principal (~415 lignes) gérant PeerJS, proximité, audio spatialisé et screen share.

#### Proximité — seuils de distance

```
Distance (pixels)    Comportement
─────────────────────────────────────
0 - 80 px            Volume 100%, vidéo opacité 100%
80 - 150 px          Volume/opacité dégradés linéairement
150 - 200 px         Audio seulement (vidéo disparaît)
200+ px              Connexion WebRTC établie (vidéo cachée)
250+ px              Déconnexion WebRTC (hystérésis)
```

**Hystérésis** (CONNECT=200, DISCONNECT=250) : évite le clignotement.

**Max 10 connexions simultanées.**

#### Audio spatialisé (Web Audio API)

```
MediaStream (peer)
    → AudioContext.createMediaStreamSource()
    → GainNode (volume = f(distance))
    → AudioContext.destination (hauts-parleurs)
```

Le `GainNode` est créé pour chaque peer et mis en cache dans `gainNodesRef`. Nettoyé à la déconnexion pour permettre la recréation lors d'une reconnexion.

#### Flux WebRTC

```
1. Joueur A entre dans la zone de B (< 200px)
2. useWebRTC._proximityCheck() → _connectToPeer(peerId)
3. peer.call(peerId, localStream) → signaling PeerJS
4. Échange SDP offer/answer + ICE candidates
5. ICE: host → srflx (STUN Google) → relay (TURN coturn TCP)
6. Stream reçu → assigné au Player → bulle vidéo Canvas
7. GainNode créé pour l'audio spatialisé
```

#### Configuration ICE

```js
iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:<hostname>:<port>?transport=tcp',
    username: 'pixelmeet',
    credential: 'pixelmeet123',
  }
]
```

**TURN nécessaire** : NAT symétriques en réseau universitaire → STUN ne suffit pas, coturn fait relay.

### 4.7 Chat Textuel (`ChatPanel.jsx`)

- Fonctionne via **Socket.IO** (pas WebRTC) → visible par tous
- Passe par le **middleware pipeline** (validation, sanitize, rate-limit)
- Messages broadcastés par le serveur
- Bulle 5s au-dessus de l'avatar
- Badge de messages non lus
- Isolation clavier : ZQSD désactivé quand l'input chat est focus

### 4.8 Partage d'Écran (`ScreenShareOverlay.jsx` + `useWebRTC.js`)

**Approche** : appels PeerJS séparés avec `metadata: { type: 'screenshare' }` pour distinguer du flux visio.

```
1. Clic bouton → getDisplayMedia()
2. Appel PeerJS séparé à chaque peer connecté (metadata screenshare)
3. Socket.IO broadcast screen:started
4. Réception : overlay plein écran (fermeture Echap)
5. Arrêt : tracks stoppées, screen calls fermées, screen:stopped émis
```

Quand un nouveau peer se connecte pendant un partage → flux envoyé automatiquement après 1s.

### 4.9 Hook `useMedia.js` — Capture Média

- Caméra : 320×240 @ 15fps (optimisé pour bulles pixel-art)
- Micro : echoCancellation + noiseSuppression
- Fallback : caméra échoue → audio seul → MediaStream vide
- Toggles : `toggleMic()`, `toggleCam()` activent/désactivent les tracks

### 4.10 Hook `useGameEngine.js` — Moteur de Jeu

- Boucle RAF (`requestAnimationFrame`) pour rendu fluide
- Input ZQSD / flèches, normalisation diagonale (×√2⁻¹)
- Envoi `player:move` throttlé à 15fps (66ms) via middleware
- Cleanup propre à la destruction (event listeners)

---

## 5. Points Techniques Clés pour la Soutenance

### Pourquoi React + Tailwind ?
- **React 18** : architecture composants/hooks, état réactif, re-renders optimisés
- **Tailwind CSS 3.4** : design system utilitaire, prototypage rapide, pas de CSS custom à maintenir
- **Vite 5** : bundler ultra-rapide, HMR instantané, tree-shaking en production

### Pourquoi PeerJS ?
Simplifie le signaling WebRTC (échange SDP + ICE) via un serveur intégré (`ExpressPeerServer`). Sans PeerJS → implémentation manuelle du protocole SDP via Socket.IO.

### Pourquoi la Web Audio API ?
Un simple `audio.volume = x` ne permet pas un contrôle fin et progressif. `AudioContext` → `MediaStreamSource` → `GainNode` permet un contrôle échantillon-par-échantillon du volume, avec une transition douce basée sur la distance.

### Pourquoi les certificats auto-signés ?
`getUserMedia()` et `getDisplayMedia()` exigent HTTPS. Sur une VM sans domaine → certificats auto-signés + avertissement navigateur.

### Pourquoi Socket.IO pour le chat ?
Chat = fonctionnalité **globale** (tous les joueurs), pas seulement les peers WebRTC proches. Socket.IO broadcast via le serveur + gestion automatique reconnexion.

### Comment le partage d'écran se distingue ?
`metadata: { type: 'screenshare' }` sur l'appel PeerJS → routage distinct côté réception. Les deux appels (visio + screen) coexistent en parallèle.

### Comment fonctionne le middleware ?
Pipeline Express-style : chaque middleware reçoit `(ctx, next)`, appelle `next()` pour passer au suivant. Si un middleware ne call pas `next()`, le message est rejeté silencieusement. Utilisé côté client (useSocket.js) et côté serveur (server.js) pour validation, sanitize, rate-limit, timestamp, logging.

---

## 6. Commandes de Déploiement

### Développement local
```bash
cd server && npm install && npm start          # :3000
cd client && npm install && npm run dev        # :5173 (proxy → :3000)
```

### Build production
```bash
cd client && npm run build                     # → dist/
```

### Déploiement VM
```bash
# Upload
scp -i tiw8-projet2.pem -r client/dist/* ubuntu@192.168.166.120:~/pixelmeet/client/dist/

# Restart
ssh -i tiw8-projet2.pem ubuntu@192.168.166.120
sudo fuser -k 8443/tcp 3000/tcp 2>/dev/null
cd ~/pixelmeet/server && sudo nohup node server.js > /tmp/pixelmeet.log 2>&1 &
sudo tail -f /tmp/pixelmeet.log

# Services
sudo systemctl restart nginx
sudo systemctl restart coturn
```

---

## 7. Résumé des Technologies

```
Frontend        : React 18, Tailwind CSS 3.4, Vite 5, Canvas 2D
Backend         : Node.js 22, Express 4, Socket.IO 4, PeerJS Server
WebRTC          : PeerJS 1.5.4, STUN (Google), TURN (coturn TCP)
Audio           : Web Audio API (AudioContext, GainNode)
Médias          : getUserMedia (320×240@15fps), getDisplayMedia (1920×1080@15fps)
Middleware      : Pipeline Express-style client + serveur (validation, sanitize, rate-limit)
Reverse Proxy   : nginx (SSL termination, WebSocket upgrade)
Déploiement     : OpenStack VM, GitLab CI/CD (SSH + SCP)
Versioning      : Git, GitLab Forge Lyon 1
```
