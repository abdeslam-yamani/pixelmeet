# PixelMeet — Documentation Technique

> Documentation exhaustive de l'architecture, des modules, des protocoles et des choix techniques du projet.

## 1. Présentation du Projet

**PixelMeet** est une application web de type « Gather.town » : un monde 2D pixel-art dans lequel les joueurs se déplacent librement et interagissent entre eux via **visioconférence WebRTC de proximité**, **chat textuel temps réel** et **partage d'écran**.

### Fonctionnalités principales
| Fonctionnalité | Partie | Technologie clé |
|---|---|---|
| Carte 2D + déplacement multi-joueurs | P1 | Canvas 2D, Socket.IO |
| Gestion des salles et zones nommées | P2 | Génération procédurale de carte |
| Visio/audio WebRTC de proximité | P3 | PeerJS, getUserMedia, Web Audio API |
| Bulles vidéo sur les avatars + contrôles | P4 | Canvas vidéo rendering, React components |
| Chat textuel + partage d'écran | P5 | Socket.IO + getDisplayMedia, pipeline Middleware |
| Architecture nginx + déploiement | Infra | nginx reverse proxy, Vite build, OpenStack VM |

---

## 2. Architecture Globale

### 2.1 Structure du dépôt

```
projet-gath-tiw8/
├── client/                        # Frontend React + Tailwind CSS
│   ├── index.html                 # Point d'entrée HTML (Vite injecte le bundle)
│   ├── package.json               # Dépendances (react, peerjs, socket.io-client, tailwindcss, vite)
│   ├── vite.config.js             # Config Vite — plugin React, proxy dev
│   ├── tailwind.config.js         # Config Tailwind — couleurs custom, animations
│   ├── postcss.config.js          # PostCSS — plugins Tailwind + Autoprefixer
│   ├── src/
│   │   ├── main.jsx               # Point d'entrée React (ReactDOM.createRoot)
│   │   ├── App.jsx                # Composant racine — routing Welcome → Game
│   │   ├── index.css              # Styles globaux + directives Tailwind
│   │   ├── components/
│   │   │   ├── WelcomeScreen.jsx  # Écran d'accueil — saisie pseudo
│   │   │   ├── GameScreen.jsx     # Écran principal — orchestre hooks + composants
│   │   │   ├── GameCanvas.jsx     # Canvas HTML5 — rendu carte, sprites, vidéos
│   │   │   ├── ChatPanel.jsx      # Panneau de chat temps réel
│   │   │   ├── MediaControls.jsx  # Contrôles micro/caméra/partage d'écran
│   │   │   ├── ScreenShareOverlay.jsx  # Overlay plein écran screen share
│   │   │   ├── HUD.jsx            # Affichage tête haute (zone, joueurs, pseudo)
│   │   │   └── DebugPanel.jsx     # Panel debug WebRTC (F2)
│   │   ├── hooks/
│   │   │   ├── useSocket.js       # Hook Socket.IO + middleware pipeline
│   │   │   ├── useMedia.js        # Hook getUserMedia
│   │   │   ├── useWebRTC.js       # Hook PeerJS — P2P, proximité, audio, screen share
│   │   │   └── useGameEngine.js   # Hook moteur de jeu
│   │   ├── engine/
│   │   │   ├── constants.js       # Constantes (tiles, proximité, vitesse)
│   │   │   ├── GameEngine.js      # Moteur de jeu (boucle RAF, input, rendu)
│   │   │   ├── GameMap.js         # Carte procédurale, collisions, zones
│   │   │   └── Player.js          # Joueur (sprite, mouvement, vidéo)
│   │   └── middleware/
│   │       └── middleware.js       # Pipeline de middlewares Express-style
│   ├── assets/                    # Ressources graphiques (tilesets PNG)
│   └── dist/                      # Build de production (Vite)
├── server/
│   ├── server.js                  # Serveur Node.js (Express + Socket.IO + PeerJS + TCP Mux)
│   └── package.json               # Dépendances serveur
├── pixelmeet.conf                 # Configuration nginx
├── .gitlab-ci.yml                 # Pipeline CI/CD GitLab
└── README.md
```

### 2.2 Séparation Client / Serveur

Le projet sépare clairement le client et le serveur :

- **`client/`** — Application frontend React 18 avec Tailwind CSS, construite avec Vite. Les dépendances npm incluent `react`, `react-dom`, `peerjs`, `socket.io-client`, `tailwindcss`, `vite`, `@vitejs/plugin-react`.
- **`server/`** — Serveur Node.js léger avec Express, Socket.IO, PeerJS Server et un multiplexeur TCP.

Le serveur Express sert les fichiers statiques du build React (`dist/`) :
```js
const clientDistExt = path.join(__dirname, '..', 'client', 'dist');
const clientDistInt = path.join(__dirname, 'client', 'dist');
const clientRawExt = path.join(__dirname, '..', 'client');
const clientRawInt = path.join(__dirname, 'client');
const clientPath = fs.existsSync(clientDistExt) ? clientDistExt
  : fs.existsSync(clientDistInt) ? clientDistInt
  : fs.existsSync(clientRawExt) ? clientRawExt
  : clientRawInt;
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

**Pourquoi nginx ?** — nginx assure la **terminaison SSL** sur le port 80 avec des certificats auto-signés, puis **proxie** tout le trafic HTTP/WebSocket vers Node.js en HTTP clair sur le port 3000. Cela simplifie le serveur Node.js et permet de bénéficier des optimisations nginx.

**Pourquoi le port 80 ?** — C'est le seul port ouvert sur la VM OpenStack. Tout le trafic passe par ce port unique.

**Configuration nginx (`pixelmeet.conf`) :**
```nginx
server {
    listen 80 ssl default_server;
    listen [::]:80 ssl default_server;
    server_name _;

    ssl_certificate /etc/nginx/cert.pem;
    ssl_certificate_key /etc/nginx/key.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Les headers `Upgrade` et `Connection "upgrade"` sont **critiques** — sans eux, Socket.IO et PeerJS ne pourraient pas établir de connexions WebSocket à travers nginx.

### 2.4 Multiplexeur TCP (mode alternatif)

Le serveur conserve un **multiplexeur TCP** intégré directement dans `server.js`, utilisé quand nginx n'est pas présent et que Node.js gère HTTPS directement. Ce mux inspecte le premier octet de chaque connexion TCP pour router :
- `0x16` (TLS ClientHello) ou `0x80+` (TLS Application Data) → Node.js HTTPS sur `127.0.0.1:8443`
- Autres octets (STUN/TURN) → coturn sur `127.0.0.1:3478`

Ce mode permet de faire cohabiter **HTTPS et TURN-over-TCP sur le même port** quand nginx n'est pas déployé.

---

## 3. Stack Technique

### 3.1 Backend (server/)

| Composant | Version | Rôle |
|---|---|---|
| **Node.js** | v22.14.0 | Runtime JavaScript côté serveur |
| **Express** | ^4.18.2 | Framework HTTP — sert le build React (dist/) et expose les endpoints REST (`/debug/log`, `/debug/logs`) |
| **Socket.IO** | ^4.7.4 | Serveur WebSocket — communication temps réel bidirectionnelle (positions, chat, signaling) |
| **peer** (ExpressPeerServer) | ^1.0.2 | Serveur de signaling WebRTC intégré (endpoint `/peerjs`) |
| **uuid** | ^9.0.0 | Génération d'identifiants uniques |
| **nginx** | — | Reverse proxy SSL — terminaison TLS, WebSocket upgrade |
| **coturn** | — | Serveur TURN relay (NAT traversal via TCP) |

### 3.2 Frontend (client/)

| Composant | Version | Rôle |
|---|---|---|
| **React** | ^18.2.0 | Bibliothèque UI — composants fonctionnels, hooks (`useState`, `useRef`, `useCallback`, `useEffect`, `useMemo`) |
| **ReactDOM** | ^18.2.0 | Rendu DOM — `ReactDOM.createRoot()` avec `StrictMode` |
| **Tailwind CSS** | ^3.4.0 | Framework CSS utilitaire — design system cohérent (bg-gradient, glass-panel, responsive) |
| **Vite** | ^5.0.8 | Bundler / dev server — HMR instantané, build optimisé (tree-shaking, minification), plugin React |
| **PostCSS** | ^8.4.32 | Processeur CSS — exécute les plugins Tailwind et Autoprefixer |
| **Autoprefixer** | ^10.4.16 | Ajout automatique des préfixes CSS vendor |
| **Canvas 2D** | — | API native — rendu carte pixel-art, sprites animés, bulles vidéo |
| **PeerJS** | ^1.5.4 | Client WebRTC — connexions P2P audio/vidéo et data channels |
| **Socket.IO Client** | ^4.7.4 | Client WebSocket — communication temps réel avec le serveur |
| **Web Audio API** | — | `AudioContext` + `MediaStreamSource` + `GainNode` — volume audio spatialisé en fonction de la distance |
| **getUserMedia** | — | Capture caméra 320×240 @ 15fps + micro (echoCancellation, noiseSuppression) |
| **getDisplayMedia** | — | Capture d'écran 1920×1080 @ 15fps pour le partage |

### 3.3 Dépendances

**Côté serveur** (npm) : `express`, `socket.io`, `peer`, `uuid`
**Côté client** (npm) : `react`, `react-dom`, `peerjs`, `socket.io-client`, `tailwindcss`, `vite`, `@vitejs/plugin-react`, `autoprefixer`, `postcss`

---

## 4. Fonctionnement Détaillé par Module

### 4.1 Architecture React — Composants et Hooks

L'application suit une architecture **React fonctionnelle** avec séparation claire entre composants UI et logique métier (hooks custom).

**Flux de données :**
```
main.jsx                            # ReactDOM.createRoot
  └── App.jsx                       # État: playerName, joined
       ├── WelcomeScreen.jsx        # Saisie pseudo → setJoined(true)
       └── GameScreen.jsx           # Orchestre tout
            ├── useSocket()         # Socket.IO + middleware pipeline
            ├── useMedia()          # getUserMedia (caméra/micro)
            ├── useWebRTC()         # PeerJS, proximité, audio spatialisé
            ├── useGameEngine()     # Moteur de jeu, boucle RAF
            ├── GameCanvas          # <canvas> ref
            ├── ChatPanel           # Messages + input
            ├── MediaControls       # Boutons micro/cam/screen
            ├── ScreenShareOverlay  # Overlay fullscreen
            ├── HUD                 # Zone, joueurs, pseudo
            └── DebugPanel          # F2 toggle
```

**`GameScreen.jsx`** est le composant central : il instancie les 4 hooks principaux, gère l'état UI (`chatOpen`, `screenShare`, etc.) et distribue les données aux composants enfants via props.

### 4.2 Carte et Monde (`GameMap.js`)

- **Taille** : 60×40 tiles de 32px → **1920×1280 pixels**
- **Génération procédurale** : la carte est générée côté client dans `generateOfficeMap()` — pas d'image externe
- **16 types de tiles** : sol couloir, parquet bureau, mur, bureau/table, chaise, plante, moquette salle meeting, porte, carrelage cafétéria, machine café, canapé, tableau blanc, écran, moquette détente, étagère, mur vitré
- **Collisions** : tiles bloquantes dans un `Set` (`BLOCKING_TILES = {2, 3, 5, 9, 10, 11, 12, 14, 15}`)
- **Zones nommées** : 11 zones (Hall, Open Space, Bureau A/B/C, Meeting 1/2, Cafétéria, Détente, Serveurs, Couloir) affichées dans le HUD
- **Cache d'image** : la carte complète est pré-rendue une seule fois dans un `OffscreenCanvas` au premier appel de `render()`, puis dessinée via un simple `drawImage()` à chaque frame → **performances optimales**
- **Anti-spawn-dans-les-murs** : `findNearestWalkable(x, y)` fait une recherche en spirale pour trouver la tile walkable la plus proche

### 4.3 Joueur (`Player.js`)

- **Classe unique** `Player` pour local et distant (`isLocal: true/false`)
- **Mouvement local** : ZQSD + flèches, vitesse 3px/frame, normalisation diagonale (×√2⁻¹)
- **Collisions** : vérification séparée X puis Y → permet de **glisser le long des murs**
- **Interpolation réseau** : joueurs distants utilisent LERP (`factor = 0.15`) vers leur position cible
- **Sprite pixel-art** : corps coloré (16×20px) + tête éclaircie (12px) + yeux animés selon la direction + jambes animées avec bounce sinusoïdal
- **Vidéo sur avatar** : si `showVideo === true`, dessine le flux vidéo dans une bulle au-dessus du sprite (16:9 ratio, 166×96px distants, 144×81px local)

### 4.4 Hook `useSocket.js` — Réseau Socket.IO + Middleware

Ce hook gère la connexion Socket.IO et intègre le **pipeline de middlewares**.

#### Middleware Pipeline

Avant chaque envoi via `emit()`, le message traverse un pipeline de middlewares :

```js
const pipeline = useMemo(() => {
  const p = createPipeline();
  p.use(validationMiddleware);   // Valide la structure
  p.use(sanitizeMiddleware);     // Échappe le HTML
  p.use(rateLimitMiddleware);    // Limite le débit
  p.use(timestampMiddleware);    // Ajoute un timestamp
  p.use(loggingMiddleware);      // Log en dev
  return p;
}, []);

const emit = useCallback((event, data) => {
  pipeline.process({ event, data: { ...data } }, (ctx) => {
    socketRef.current?.connected && socketRef.current.emit(ctx.event, ctx.data);
  });
}, [pipeline]);
```

Chaque middleware reçoit `(context, next)`. S'il n'appelle pas `next()`, le message est silencieusement rejeté.

#### Events Socket.IO

| Event | Direction | Données | Rôle |
|---|---|---|---|
| `player:join` | Client → Serveur | `{name}` | Rejoindre la partie |
| `init` | Serveur → Client | `{id, x, y, color, name, players}` | Initialisation complète |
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

### 4.5 Hook `useWebRTC.js` — WebRTC, Proximité et Audio

C'est le hook le plus complexe (~415 lignes). Il gère :

1. **Initialisation PeerJS** : connexion au serveur PeerJS intégré
2. **Appels P2P** : `peer.call()` pour l'audio/vidéo + écoute des appels entrants
3. **Proximité** : vérification toutes les 200ms de la distance entre le joueur local et les distants
4. **Audio spatialisé** : `AudioContext` → `createMediaStreamSource()` → `GainNode` → `destination` avec volume proportionnel à la distance
5. **Partage d'écran** : appels PeerJS séparés avec `metadata: { type: 'screenshare' }`

#### Proximité — seuils de distance

```
Distance (pixels)    Comportement
─────────────────────────────────────
0 - 80 px            Volume audio 100%, vidéo opacité 100%
80 - 150 px          Volume/opacité dégradés linéairement
150 - 200 px         Audio seulement (vidéo disparaît)
200+ px              Connexion WebRTC établie (mais vidéo cachée)
250+ px              Déconnexion WebRTC (hystérésis)
```

**Hystérésis** (CONNECT=200, DISCONNECT=250) : évite les connexions/déconnexions intempestives quand un joueur oscille à la frontière.

**Max 10 connexions simultanées** pour préserver les performances.

#### Audio spatialisé (Web Audio API)

```
MediaStream (du peer) 
    → AudioContext.createMediaStreamSource()
    → GainNode (volume = f(distance))
    → AudioContext.destination (hauts-parleurs)
```

Le `GainNode` est créé pour chaque peer et mis en cache dans `gainNodesRef`. Quand un peer se déconnecte, le GainNode est nettoyé pour qu'un nouveau soit créé lors d'une éventuelle reconnexion.

#### WebRTC — flux d'une connexion P2P

```
1. Joueur A entre dans la zone de proximité de B (distance < 200px)
2. useWebRTC._proximityCheck() détecte → _connectToPeer(peerId)
3. peer.call(peerId, localStream) → PeerJS signaling via le serveur
4. PeerJS échange SDP offer/answer + ICE candidates
5. Le navigateur tente les ICE candidates :
   a. host (réseau local)
   b. srflx (STUN → adresse publique)
   c. relay (TURN — coturn, TCP sur le port configuré)
6. Connexion établie → stream distant reçu  
7. Stream assigné au Player distant → bulle vidéo sur le Canvas
8. GainNode créé pour contrôler le volume audio
```

#### Configuration ICE

```js
iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:' + window.location.hostname + ':PORT?transport=tcp',
    username: 'pixelmeet',
    credential: 'pixelmeet123',
  },
]
```

**Pourquoi TURN est nécessaire ?** — Les navigateurs sur des réseaux universitaires/entreprise sont souvent derrière des NAT symétriques. STUN ne suffit pas dans ce cas. coturn sert de **relay** pour acheminer les flux média.

**Pourquoi TURN sur TCP ?** — Les pare-feux bloquent souvent l'UDP. TCP passe quasiment partout.

### 4.6 Hook `useMedia.js` — Capture Média

Ce hook gère l'acquisition des flux caméra/micro via `getUserMedia` :

- **Caméra** : 320×240 @ 15fps (optimisé pour les bulles vidéo pixel-art)
- **Micro** : `echoCancellation: true`, `noiseSuppression: true`
- **Fallback** : si la caméra échoue → tente audio seul → si audio échoue → `MediaStream` vide
- **Toggles** : `toggleMic()` et `toggleCam()` activent/désactivent les tracks individuellement

### 4.7 Hook `useGameEngine.js` — Moteur de Jeu

Ce hook crée et gère l'instance de `GameEngine` :

- **Boucle RAF** : `requestAnimationFrame` pour un rendu fluide
- **Gestion input** : ZQSD / flèches, avec mouvement normalisé en diagonale
- **Sync réseau** : envoie `player:move` throttlé à 15fps (66ms)
- **Cleanup** : arrête proprement le moteur et retire les event listeners à la destruction

### 4.8 Chat Textuel (`ChatPanel.jsx`)

Le chat fonctionne **entièrement via Socket.IO** (pas de WebRTC) :

- L'envoi passe par le middleware pipeline (validation, sanitize, rate-limit)
- Les messages sont broadcastés à tous les joueurs par le serveur
- L'affichage se fait dans un panneau dédié (`ChatPanel`) + bulle 5s au-dessus de l'avatar
- Compteur de messages non lus quand le panneau est fermé

### 4.9 Partage d'écran (`ScreenShareOverlay.jsx` + `useWebRTC.js`)

Le partage d'écran utilise une approche **PeerJS calls séparées** :

1. Le joueur clique sur le bouton « Partager l'écran » → `getDisplayMedia()`
2. Un **appel PeerJS séparé** est envoyé à chaque peer connecté avec `metadata: { type: 'screenshare' }`
3. Le serveur broadcast `screen:started` à tous
4. Les peers à proximité reçoivent le flux et affichent un `ScreenShareOverlay` plein écran
5. L'overlay se ferme avec la touche **Echap** ou le bouton de fermeture
6. Quand le partage s'arrête, les appels screen sont fermés et `screen:stopped` est émis

### 4.10 Middleware Pipeline (`middleware.js`)

Le pipeline de middlewares est inspiré d'Express.js. Il est utilisé **côté client** dans `useSocket.js` et **côté serveur** dans `server.js`.

#### Côté client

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
          done(context);
        }
      };
      next();
    },
  };
}
```

**Middlewares client :**
| Middleware | Fonction |
|---|---|
| `validationMiddleware` | Vérifie structure (text non vide, x/y numériques), tronque à 500 chars |
| `sanitizeMiddleware` | Échappe `&`, `<`, `>` (anti-XSS) |
| `rateLimitMiddleware` | 50ms pour `player:move`, 300ms pour `chat:message` |
| `timestampMiddleware` | Ajoute `data.timestamp = Date.now()` |
| `loggingMiddleware` | Console.log en dev (`import.meta.env.DEV`) |

#### Côté serveur

Le serveur a son propre pipeline indépendant qui traite les messages entrants :

```js
const msgPipeline = createServerMiddleware();
msgPipeline.use(/* validation: drop si joueur inexistant */);
msgPipeline.use(/* sanitize: tronquer texte, vérifier types */);
msgPipeline.use(/* rate-limit: 300ms pour chat */);
msgPipeline.use(/* timestamp + from: socket.id */);
msgPipeline.use(/* logging */);
```

Les events `player:move` et `chat:message` passent par ce pipeline avant d'être broadcastés. Si un middleware ne call pas `next()`, le message est rejeté silencieusement (joueur inexistant, rate limit, validation failed).

### 4.11 Debug Panel (`DebugPanel.jsx`)

Un panneau de debug activable par la touche **F2** qui affiche en temps réel :
- Nombre de connexions PeerJS actives
- Détails de chaque connexion (peerId, état)
- Logs WebRTC et Socket.IO préfixés (`[Peer]`, `[Socket]`, `[Screen]`, `[MW →]`)

---

## 5. Serveur Node.js (`server.js`)

### 5.1 Initialisation

Le serveur détecte automatiquement les certificats SSL :
- Si `cert.pem` + `key.pem` trouvés → HTTPS + multiplexeur TCP
- Sinon → HTTP simple (mode développement)

### 5.2 Middleware Socket.IO côté serveur

Un middleware de connexion logge chaque nouvelle connexion :
```js
io.use((socket, next) => {
  console.log(`[IO-MW] Nouvelle connexion depuis ${socket.handshake.address}`);
  next();
});
```

### 5.3 Gestion des joueurs

- **Stockage en mémoire** : `players = { [socketId]: { id, peerId, x, y, color, name } }`
- **Spawn** : position aléatoire dans le Hall d'entrée (zone sûre sans collision)
- **Couleurs** : palette de 12 couleurs pixel-art attribuées aléatoirement

### 5.4 Multiplexeur TCP

Le mux inspecte le premier octet de chaque connexion TCP pour router :

```
┌──────────────┐
│ Port externe │──── 0x16 ou 0x80+ ──→ HTTPS (127.0.0.1:8443)
│    (3000)    │──── Autre octet   ──→ coturn (127.0.0.1:3478)
└──────────────┘
```

---

## 6. Déploiement et Commandes

### 6.1 Développement local

```bash
# Terminal 1 — Serveur
cd server && npm install && npm start   # :3000

# Terminal 2 — Client Vite (avec proxy)
cd client && npm install && npm run dev # :5173, proxy → :3000
```

### 6.2 Build de production

```bash
cd client && npm run build   # → dist/
```

### 6.3 Déploiement sur VM

```bash
# Upload build
scp -i tiw8-projet2.pem -r client/dist/* ubuntu@192.168.166.120:~/pixelmeet/client/dist/

# Restart serveur
ssh -i tiw8-projet2.pem ubuntu@192.168.166.120
sudo fuser -k 8443/tcp 3000/tcp 2>/dev/null
cd ~/pixelmeet/server && sudo nohup node server.js > /tmp/pixelmeet.log 2>&1 &

# Vérifier
sudo tail -f /tmp/pixelmeet.log
```

### 6.4 Services système

```bash
sudo systemctl restart nginx    # Reverse proxy
sudo systemctl restart coturn   # TURN relay
```

---

## 7. Auteurs

- **BOUHEDDADJ Ahmed**
- **YAMANI Abdeslam**

> Projet TIW8 — Université Claude Bernard Lyon 1 — 2025/2026
