# PixelMeet — Documentation Technique

> Documentation exhaustive de l'architecture, des modules, des protocoles et des choix techniques du projet.

## 1. Présentation du Projet

**PixelMeet** est une application web de type « Gather.town » : un monde 2D pixel-art dans lequel les joueurs se déplacent librement et interagissent entre eux via **visioconférence WebRTC de proximité**, **chat textuel temps réel** et **partage d'écran**.

### Fonctionnalités principales
| Fonctionnalité | Partie | Technologie clé |
|---|---|---|
| Carte 2D + déplacement multi-joueurs | P1 | Canvas 2D, Socket.IO |
| Gestion des salles et zones nommées | P2 | Génération procédurale de carte |
| Visio/audio WebRTC de proximité | P3 | PeerJS, getUserMedia |
| Bulles vidéo sur les avatars + contrôles | P4 | Canvas vidéo rendering |
| Chat textuel + partage d'écran | P5 | Socket.IO + getDisplayMedia |
| CI/CD + architecture nginx | Infra | GitLab CI, nginx reverse proxy |

---

## 2. Architecture Globale

### 2.1 Structure du dépôt

```
projet-gath-tiw8/
├── client/                    # Frontend (HTML/CSS/JS vanilla)
│   ├── index.html             # Point d'entrée
│   ├── css/style.css          # Styles
│   ├── js/
│   │   ├── main.js            # Orchestration, point d'entrée JS
│   │   ├── network.js         # Couche Socket.IO (envoi/réception events)
│   │   ├── game.js            # Boucle de jeu (update + render)
│   │   ├── map.js             # Carte 60×40 tiles, collisions, zones
│   │   ├── player.js          # Classe Player (sprite, mouvement, vidéo)
│   │   ├── media.js           # getUserMedia (caméra/micro)
│   │   ├── webrtc.js          # PeerJS P2P (appels, streams)
│   │   ├── proximity.js       # Détection proximité + volume audio
│   │   ├── chat.js            # Chat textuel (panneau + bulles)
│   │   ├── screenshare.js     # Partage d'écran (getDisplayMedia)
│   │   └── debug.js           # Panel debug WebRTC (F2)
│   └── assets/                # Ressources graphiques
├── server/
│   ├── server.js              # Serveur Node.js (Express + Socket.IO + PeerJS)
│   └── package.json           # Dépendances serveur
├── pixelmeet.conf             # Configuration nginx (reverse proxy SSL)
├── .gitlab-ci.yml             # Pipeline CI/CD
└── README.md
```

### 2.2 Séparation Client / Serveur

Le projet a été **refactoré** pour séparer clairement le client du serveur :

- **`client/`** — Code purement frontend. Aucune dépendance npm, tout est en JavaScript vanilla + bibliothèques chargées via CDN (PeerJS) ou servies par Express (Socket.IO client).
- **`server/`** — Serveur Node.js léger. Ne contient que `server.js` et `package.json`.

Le serveur Express sert les fichiers statiques du dossier `client/` et gère la résolution du chemin automatiquement :
```js
const clientPath = fs.existsSync(path.join(__dirname, '..', 'client'))
  ? path.join(__dirname, '..', 'client')   // Structure locale
  : path.join(__dirname, 'client');         // Structure VM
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
│              │ ├─ Express       │  ← Fichiers statiques   │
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

**Pourquoi nginx ?** — nginx assure la **terminaison SSL** sur le port 80 avec des certificats auto-signés, puis **proxie** tout le trafic HTTP/WebSocket vers Node.js en HTTP clair sur le port 3000. Cela simplifie le serveur Node.js (plus besoin de gérer HTTPS directement) et permet de bénéficier des optimisations nginx (buffering, headers, etc.).

**Pourquoi le port 80 ?** — C'est le seul port ouvert sur la VM OpenStack. Tout le trafic passe par ce port unique.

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
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Les headers `Upgrade` et `Connection "upgrade"` sont **critiques** — sans eux, Socket.IO et PeerJS ne pourraient pas établir de connexions WebSocket à travers nginx.

### 2.4 Multiplexeur TCP (mode alternatif)

Le serveur conserve aussi un **multiplexeur TCP** intégré directement dans `server.js`, utilisé quand nginx n'est pas présent et que Node.js gère HTTPS directement. Ce mux inspecte le premier octet de chaque connexion TCP pour router :
- `0x16` (TLS ClientHello) → Node.js HTTPS sur `127.0.0.1:8443`
- Autres octets (STUN/TURN) → coturn sur `127.0.0.1:3478`

Ce mode permet de faire cohabiter **HTTPS et TURN-over-TCP sur le même port 80** quand nginx n'est pas déployé.

---

## 3. Stack Technique

### 3.1 Backend (server/)

| Composant | Version | Rôle |
|---|---|---|
| **Node.js** | v22.14.0 | Runtime JavaScript |
| **Express** | ^4.18.2 | Serveur HTTP + fichiers statiques |
| **Socket.IO** | ^4.7.4 | Communication temps réel bidirectionnelle |
| **peer** (ExpressPeerServer) | ^1.0.2 | Serveur de signaling WebRTC |
| **nginx** | — | Reverse proxy SSL |
| **coturn** | — | Serveur TURN relay (NAT traversal) |

### 3.2 Frontend (client/)

| Composant | Rôle |
|---|---|
| **JavaScript vanilla** (ES6, IIFE modules) | Pas de framework, code modulaire |
| **Canvas 2D** | Rendu de la carte et des sprites |
| **PeerJS** v1.5.4 (CDN) | Client WebRTC simplifié |
| **Socket.IO client** (servi par Express) | Communication avec le serveur |
| **getUserMedia** | Capture caméra 1280×720@30fps + micro |
| **getDisplayMedia** | Capture écran 1920×1080@15fps |

### 3.3 Dépendances

**Côté serveur** (npm) : `express`, `socket.io`, `peer`, `uuid`
**Côté client** : zéro dépendance npm — tout est en vanilla JS + CDN PeerJS

---

## 4. Fonctionnement Détaillé par Module

### 4.1 Carte et Monde (`map.js`)

- **Taille** : 60×40 tiles de 32px → **1920×1280 pixels**
- **Génération procédurale** : la carte est générée côté client dans `generateOfficeMap()` — pas d'image externe
- **16 types de tiles** : sol couloir, parquet bureau, mur, bureau/table, chaise, plante, moquette salle meeting, porte, carrelage cafétéria, machine café, canapé, tableau blanc, écran, moquette détente, étagère, mur vitré
- **Collisions** : tiles bloquantes dans un `Set` (`BLOCKING_TILES = {2, 3, 5, 9, 10, 11, 12, 14, 15}`)
- **Zones nommées** : 11 zones (Hall, Open Space, Bureau A/B/C, Meeting 1/2, Cafétéria, Détente, Serveurs, Couloir) affichées dans le HUD
- **Cache d'image** : la carte complète est pré-rendue une seule fois dans un `OffscreenCanvas` au premier appel de `render()`, puis dessinée via un simple `drawImage()` à chaque frame → **performances optimales**
- **Anti-spawn-dans-les-murs** : `findNearestWalkable(x, y)` fait une recherche en spirale pour trouver la tile walkable la plus proche

### 4.2 Joueur (`player.js`)

- **Classe unique** `Player` pour local et distant (`isLocal: true/false`)
- **Mouvement local** : ZQSD + flèches, vitesse 3px/frame, normalisation diagonale (×√2⁻¹)
- **Collisions** : vérification séparée X puis Y → permet de **glisser le long des murs**
- **Interpolation réseau** : joueurs distants utilisent LERP (`factor = 0.15`) vers leur position cible
- **Sprite pixel-art** : corps coloré (16×20px) + tête éclaircie (12px) + yeux animés selon la direction + jambes animées avec bounce sinusoïdal
- **Vidéo sur avatar** : si `showVideo === true`, dessine le flux vidéo dans une bulle au-dessus du sprite (16:9 ratio, 160×90px distants, 144×81px local)

### 4.3 Réseau (`network.js`)

Module Socket.IO gérant tous les événements :

| Event | Direction | Données | Rôle |
|---|---|---|---|
| `init` | Serveur → Client | `{id, player, players, mapData}` | Initialisation |
| `player:joined` | Serveur → Tous | `{id, x, y, color, name, peerId}` | Nouveau joueur |
| `player:move` | Client → Serveur | `{x, y}` | Position (throttle 15fps / 66ms) |
| `player:moved` | Serveur → Tous | `{id, x, y}` | Broadcast position |
| `player:name` | Client → Serveur | `{name}` | Changement pseudo |
| `player:left` | Serveur → Tous | `{id}` | Déconnexion |
| `peer:register` | Client → Serveur | `{peerId}` | Enregistrement PeerJS ID |
| `peer:registered` | Serveur → Tous | `{id, peerId}` | Broadcast PeerJS ID |
| `chat:message` | Bidirectionnel | `{text}` / `{id, name, text}` | Message chat |
| `screenshare:state` | Bidirectionnel | `{sharing}` / `{id, name, sharing}` | État partage écran |

### 4.4 WebRTC et Proximité (`webrtc.js` + `proximity.js`)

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

**Max 5 connexions simultanées** pour préserver les performances.

#### WebRTC — flux d'une connexion P2P

```
1. Joueur A entre dans la zone de proximité de B (distance < 200px)
2. proximity.js détecte → appelle WebRTC.connectToPeer(playerIdB, peerIdB)
3. webrtc.js : peer.call(peerIdB, localStream) → PeerJS signaling via le serveur
4. PeerJS échange SDP offer/answer + ICE candidates
5. Le navigateur tente les ICE candidates :
   a. host (réseau local)
   b. srflx (STUN — Google STUN servers)
   c. relay (TURN — coturn sur le port 80, transport TCP)
6. Connexion établie → stream distant reçu  
7. webrtc.js stocke le stream, l'assigne au Player distant
8. game.js dessine la vidéo dans une bulle au-dessus de l'avatar
```

#### Configuration ICE

```js
iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: 'turn:<hostname>:80?transport=tcp',  // TURN via port 80
    username: 'pixelmeet',
    credential: 'pixelmeet123',
  }
]
```

**Pourquoi TURN est nécessaire ?** — Les navigateurs sur des réseaux universitaires/entreprise sont souvent derrière des NAT symétriques. STUN ne suffit pas dans ce cas. Le serveur TURN (coturn) sert de **relay** pour acheminer les flux média quand une connexion P2P directe est impossible.

**Pourquoi TURN sur le port 80 en TCP ?** — Les pare-feux bloquent souvent les ports non-standard et l'UDP. TCP sur le port 80 passe quasiment partout.

#### Gestion du volume audio

L'audio WebRTC est **spatialisé** : le volume diminue progressivement avec la distance. Un élément `<audio>` caché est créé pour chaque peer, et son `volume` est ajusté dynamiquement par `proximity.js` à chaque vérification (toutes les 200ms).

### 4.5 Chat Textuel (`chat.js`)

Le chat fonctionne **entièrement via Socket.IO** (pas de WebRTC) :

```
Envoi :  chatInput → Chat.sendMessage(text) → Network.sendChatMessage(text)
         → socket.emit('chat:message', { text })
         → Serveur broadcast → socket.broadcast.emit('chat:message', { id, name, text })

Réception : socket.on('chat:message') → callback onChatMessage → Chat.receiveMessage(data)
```

**Caractéristiques :**
- **Panneau latéral** : s'ouvre/ferme avec le bouton 💬 ou la touche `Entrée`
- **Messages limités** à 500 caractères, historique capé à 100 messages
- **Badge de notification** : compteur de messages non lus quand le panel est fermé
- **Bulles au-dessus des joueurs** : chaque message s'affiche pendant **5 secondes** au-dessus de l'avatar du joueur (tronqué à 60 caractères)
- **Isolation clavier** : quand le `chatInput` est focus, les touches du jeu (ZQSD/flèches) sont désactivées pour ne pas déplacer le personnage en tapant
- **Messages système** : `Chat.addSystemMessage()` pour les notifications "X a rejoint" / "X a quitté" / "X partage son écran"
- Horodatage HH:MM affiché à côté de chaque message
- **Aucune librairie externe** — tout est en DOM vanilla

### 4.6 Partage d'Écran (`screenshare.js`)

Le partage d'écran utilise l'API **`getDisplayMedia`** du navigateur et **PeerJS** pour le transport P2P :

#### Flux de partage

```
1. Le joueur clique sur 🖥 → ScreenShare.startSharing()
2. navigator.mediaDevices.getDisplayMedia({
     video: { width: 1920, height: 1080, frameRate: 15 }, audio: false
   })
3. Le navigateur affiche le sélecteur d'écran/fenêtre/onglet
4. Si accepté :
   a. Notification à tous via Socket.IO : Network.sendScreenShareState(true)
      → screenshare:state { sharing: true } → broadcast aux autres
   b. Envoi du flux aux peers connectés via un APPEL PeerJS SÉPARÉ :
      peer.call(peerId, screenStream, { metadata: { type: 'screenshare' } })
   c. Le metadata.type='screenshare' permet de DISTINGUER l'appel screen
      de l'appel visio normal dans webrtc.js
```

#### Réception côté destinataire

```
1. webrtc.js reçoit un appel entrant (peer.on('call'))
2. Vérifie call.metadata.type === 'screenshare'
   → Si oui : redirige vers ScreenShare.handleIncomingScreenShare(call)
   → Sinon : traitement visio normal (handleIncomingCall)
3. ScreenShare répond à l'appel avec un stream vide (requis par PeerJS)
4. À la réception du stream : affiche un OVERLAY plein écran
   avec la vidéo du partage + nom du partageur
5. L'overlay se ferme avec ✕ ou Échap
```

#### Gestion de l'arrêt

- Si le joueur clique à nouveau sur 🖥 : `stopSharing()` arrête les tracks, ferme les appels screen, notifie via Socket.IO
- Si le navigateur détecte l'arrêt (l'utilisateur clique "Arrêter le partage" dans la barre du navigateur) : l'event `ended` sur le video track déclenche automatiquement `stopSharing()`
- Quand un nouveau peer se connecte alors qu'un partage est en cours : `onPeerConnected()` lui envoie automatiquement le screen stream après 1s de délai

**Aucune librairie externe** — tout repose sur les APIs Web natives (`getDisplayMedia`) et PeerJS (déjà utilisé pour la visio).

### 4.7 Bulles Vidéo et Layout Intelligent (`game.js`)

Quand plusieurs joueurs sont proches, leurs bulles vidéo risquent de se superposer. Un **algorithme de clustering BFS** répartit les bulles :

1. Collecte tous les joueurs avec vidéo active
2. Regroupe en clusters les joueurs dont la distance < `BUBBLE_W + 20` (186px)
3. Pour chaque cluster : trie les joueurs par position X, calcule un layout en éventail horizontal
4. Si plus de 3 joueurs dans un cluster : empile sur 2 rangées (3 par rangée)

**Dimensions des bulles** : 160×90px (distant) / 144×81px (local), ratio 16:9, gap de 6px.

### 4.8 Serveur (`server.js`)

Le serveur gère :

1. **Fichiers statiques** : Express sert le dossier `client/` avec `no-cache`
2. **Socket.IO** : gestion de la connexion/déconnexion, broadcast des positions, noms, chat, screen share state, enregistrement des PeerJS IDs
3. **PeerJS Server** intégré : endpoint `/peerjs`, signaling WebRTC centralisé
4. **Spawn** : position aléatoire dans le Hall d'entrée (row 3, cols 23-31), zone garantie sans murs
5. **Couleurs** : palette de 12 couleurs pixel-art attribuées aléatoirement
6. **Endpoint debug** : `POST /debug/log` et `GET /debug/logs` pour recevoir les logs client en production

---

## 5. CI/CD — Déploiement Automatique

### Pipeline GitLab CI (`.gitlab-ci.yml`)

Le pipeline se déclenche **sur push vers la branche `partie5`** et effectue :

```yaml
stages:
  - deploy

deploy:
  stage: deploy
  only:
    - partie5
  script:
    # 1. Créer la structure sur la VM
    - ssh ubuntu@192.168.166.120 "mkdir -p ~/pixelmeet/server ~/pixelmeet/client/js ..."

    # 2. Copier les fichiers via SCP
    - scp server/server.js server/package.json → VM:~/pixelmeet/server/
    - scp client/index.html → VM:~/pixelmeet/client/
    - scp client/css/style.css → VM:~/pixelmeet/client/css/
    - scp client/js/*.js → VM:~/pixelmeet/client/js/
    - scp -r client/assets/ → VM:~/pixelmeet/client/

    # 3. Installer dépendances + redémarrer
    - ssh → cd ~/pixelmeet/server && npm install --omit=dev
    - ssh → sudo killall -9 node; PORT=80 nohup node server.js &
```

**Variables CI protégées** :
- `$SSH_PRIVATE_KEY_FILE` : clé SSH pour accéder à la VM

**Flux de déploiement** :
```
git push (branche partie5) → GitLab Runner → SSH + SCP vers la VM → npm install → restart Node.js
```

---

## 6. Points Techniques Clés à Retenir pour la Soutenance

### Pourquoi pas de framework frontend ?
Le projet utilise du **JavaScript vanilla** avec des **IIFE modules** (`const Module = (() => { ... })()`) pour l'encapsulation. Chaque module exporte une API publique via `window.ModuleName`. C'est un choix délibéré pour :
- Comprendre les mécanismes bas niveau (Canvas, WebRTC, WebSocket)
- Éviter la complexité d'un bundler (webpack/vite)
- Garder le code léger et explicite

### Pourquoi PeerJS et pas WebRTC natif ?
PeerJS **simplifie** le signaling WebRTC (échange SDP + ICE) en fournissant un serveur de signaling intégré (`ExpressPeerServer`). Sans PeerJS, il faudrait implémenter manuellement tout le protocole d'échange d'offres/réponses SDP via Socket.IO.

### Pourquoi des certificats auto-signés ?
`getUserMedia()` (caméra/micro) et `getDisplayMedia()` (partage d'écran) **exigent un contexte sécurisé** (HTTPS ou localhost). Sur une VM sans nom de domaine, on utilise des certificats auto-signés. Le navigateur affiche un avertissement, mais les APIs fonctionnent.

### Pourquoi Socket.IO pour le chat et pas WebRTC DataChannel ?
Le chat est une **fonctionnalité globale** : tous les joueurs peuvent voir les messages, pas seulement ceux connectés en P2P (qui sont dans un rayon de 200px). Socket.IO via le serveur permet de **broadcaster** à tous. De plus, Socket.IO gère automatiquement la reconnexion et garantit la fiabilité de la livraison des messages.

### Comment le partage d'écran se distingue de l'appel visio ?
Les deux passent par PeerJS (`peer.call()`), mais le partage d'écran utilise un **`metadata: { type: 'screenshare' }`**. Côté réception, `webrtc.js` vérifie ce metadata pour router l'appel vers `ScreenShare.handleIncomingScreenShare()` au lieu du traitement visio normal. Les deux appels coexistent en parallèle.

### Rendu Canvas — pourquoi deux modes de lissage ?
- **`imageSmoothingEnabled = false`** pour le rendu de la carte (tiles pixel-art nettes)
- **`imageSmoothingEnabled = true` + `quality = 'high'`** pour les joueurs et vidéos (éviter la pixélisation des flux WebRTC)

---

## 7. Résumé des Technologies

```
Frontend        : JavaScript vanilla ES6, Canvas 2D, HTML5, CSS3
Backend         : Node.js 22, Express 4, Socket.IO 4, PeerJS/peer 1
WebRTC          : PeerJS client (CDN), STUN (Google), TURN (coturn)
Médias          : getUserMedia (1280×720@30fps), getDisplayMedia (1920×1080@15fps)
Reverse Proxy   : nginx (SSL termination, WebSocket proxy)
Déploiement     : OpenStack VM, GitLab CI/CD (SSH + SCP)
Versioning      : Git, GitLab Forge Lyon 1
```
