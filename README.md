# 🎮 PixelMeet

**Application web collaborative de type Gather.town** — un monde 2D pixel-art dans lequel les joueurs se déplacent librement et interagissent via visioconférence WebRTC de proximité, chat textuel temps réel et partage d'écran.

> Projet TIW8 — Université Claude Bernard Lyon 1 — 2025/2026

## 🚀 Accès à l'application

| | |
|---|---|
| **URL** | [https://192.168.166.120:80/](https://192.168.166.120:80/) |
| **Navigateurs** | Google Chrome ou Mozilla Firefox (recommandé) |
| **Note SSL** | Certificat auto-signé — cliquez sur « Avancé » → « Continuer » |

## 📸 Aperçu

- Monde 2D pixel-art avec carte bureau open-space (60×40 tiles)
- Visioconférence P2P automatique quand deux joueurs sont proches
- Chat textuel avec bulles au-dessus des avatars
- Partage d'écran en un clic
- Audio spatialisé (volume selon la distance)

---

## 🛠 Technologies

### Frontend

| Techno | Version | Rôle |
|---|---|---|
| **React** | 18.2 | Bibliothèque UI — composants fonctionnels + hooks (`useState`, `useRef`, `useCallback`, `useEffect`, `useMemo`) |
| **Tailwind CSS** | 3.4 | Framework CSS utilitaire — design system cohérent, classes responsives, pas de CSS custom |
| **Vite** | 5.0 | Bundler ultra-rapide — HMR instantané en dev, build optimisé pour la prod (tree-shaking, minification) |
| **Canvas 2D** | — | API native du navigateur pour le rendu de la carte pixel-art, sprites animés et bulles vidéo |
| **PeerJS** | 1.5.4 | Abstraction WebRTC — simplifie l'établissement de connexions P2P (appels audio/vidéo, data channels) |
| **Socket.IO Client** | 4.7.4 | Client WebSocket avec fallback polling — communication temps réel avec le serveur |
| **Web Audio API** | — | `AudioContext` + `GainNode` pour le contrôle fin du volume audio en fonction de la distance (audio spatialisé) |
| **getUserMedia** | — | Capture caméra (320×240 @ 15fps) + microphone avec `echoCancellation` et `noiseSuppression` |
| **getDisplayMedia** | — | Capture d'écran (1920×1080 @ 15fps) pour le partage d'écran |

### Backend

| Techno | Version | Rôle |
|---|---|---|
| **Node.js** | 22.14 | Runtime JavaScript côté serveur |
| **Express** | 4.18 | Framework HTTP — sert les fichiers statiques (build React) et expose les endpoints REST (`/debug/log`, `/debug/logs`) |
| **Socket.IO** | 4.7.4 | Serveur WebSocket — gère les événements temps réel (positions, chat, signaling, screen share) |
| **PeerJS Server** (`peer`) | 1.0.2 | Serveur de signaling WebRTC intégré — échange des SDP offers/answers et ICE candidates entre peers |
| **nginx** | — | Reverse proxy SSL — terminaison TLS sur le port 80, proxie HTTP/WebSocket vers Node.js (:3000) |
| **coturn** | — | Serveur TURN relay — permet la traversée NAT/firewall via TCP sur le port 3478 |

### Middleware (Express-style)

L'envoi de messages passe par un **pipeline de middlewares** côté client, inspiré d'Express.js :

| Middleware | Rôle |
|---|---|
| `validationMiddleware` | Vérifie la structure des messages — rejette les messages vides, tronque à 500 caractères, valide les coordonnées `x`/`y` |
| `sanitizeMiddleware` | Échappe les entités HTML (`&`, `<`, `>`) pour prévenir les injections XSS |
| `rateLimitMiddleware` | Limite le débit d'envoi — 50ms pour `player:move`, 300ms pour `chat:message` |
| `timestampMiddleware` | Ajoute un `timestamp` à chaque message sortant |
| `loggingMiddleware` | Affiche les messages dans la console en mode développement (`import.meta.env.DEV`) |

Le pipeline fonctionne comme un `app.use()` Express : chaque middleware reçoit `(context, next)` et appelle `next()` pour passer au suivant. Si un middleware ne call pas `next()`, le message est silencieusement rejeté (rate limit, validation failed, etc.).

---

## 📂 Structure du projet

```
projet-gath-tiw8/
├── client/                        # Frontend React + Tailwind
│   ├── index.html                 # Point d'entrée HTML (Vite injecte le bundle)
│   ├── package.json               # Dépendances (react, peerjs, socket.io-client, tailwindcss, vite)
│   ├── vite.config.js             # Config Vite — plugin React, proxy dev (/socket.io, /peerjs)
│   ├── tailwind.config.js         # Config Tailwind — couleurs custom, animations
│   ├── postcss.config.js          # PostCSS — plugins Tailwind + Autoprefixer
│   ├── src/
│   │   ├── main.jsx               # Point d'entrée React (ReactDOM.createRoot)
│   │   ├── App.jsx                # Composant racine — routing Welcome → Game
│   │   ├── index.css              # Styles globaux + directives Tailwind (@tailwind base/components/utilities)
│   │   ├── components/
│   │   │   ├── WelcomeScreen.jsx  # Écran d'accueil — saisie pseudo, design glassmorphism
│   │   │   ├── GameScreen.jsx     # Écran principal — orchestre tous les hooks et composants enfants
│   │   │   ├── GameCanvas.jsx     # Canvas HTML5 — rendu carte, sprites, vidéos
│   │   │   ├── ChatPanel.jsx      # Panneau de chat — messages temps réel
│   │   │   ├── MediaControls.jsx  # Contrôles micro/caméra/partage d'écran
│   │   │   ├── ScreenShareOverlay.jsx  # Overlay plein écran pour le partage d'écran entrant
│   │   │   ├── HUD.jsx            # Affichage tête haute — zone, nombre de joueurs, pseudo
│   │   │   └── DebugPanel.jsx     # Panel debug WebRTC (F2) — connexions, stats, logs
│   │   ├── hooks/
│   │   │   ├── useSocket.js       # Hook Socket.IO — connexion, événements, middleware pipeline
│   │   │   ├── useMedia.js        # Hook getUserMedia — caméra, micro, toggles
│   │   │   ├── useWebRTC.js       # Hook PeerJS — appels P2P, proximité, audio spatialisé, screen share
│   │   │   └── useGameEngine.js   # Hook moteur de jeu — boucle update/render, gestion des joueurs
│   │   ├── engine/
│   │   │   ├── constants.js       # Constantes — tailles tiles, seuils proximité, couleurs
│   │   │   ├── GameEngine.js      # Moteur de jeu — boucle RAF, input, rendu
│   │   │   ├── GameMap.js         # Carte — génération procédurale, collisions, zones
│   │   │   └── Player.js          # Joueur — sprite pixel-art, mouvement, bulle vidéo
│   │   └── middleware/
│   │       └── middleware.js       # Pipeline de middlewares (validation, sanitize, rate-limit, etc.)
│   ├── assets/                    # Ressources graphiques (tilesets PNG)
│   └── dist/                      # Build de production (généré par `npm run build`)
├── server/
│   ├── server.js                  # Serveur Node.js — Express + Socket.IO + PeerJS + TCP Mux
│   └── package.json               # Dépendances (express, socket.io, peer, uuid)
├── pixelmeet.conf                 # Configuration nginx (reverse proxy SSL)
├── .gitlab-ci.yml                 # Pipeline CI/CD GitLab
├── DOCUMENTATION_TECHNIQUE.md     # 📖 Documentation technique détaillée
└── README.md                      # Ce fichier
```

---

## ⚙️ Comment ça fonctionne

### Connexion & monde 2D
1. Le joueur saisit un pseudo sur l'écran d'accueil (`WelcomeScreen`)
2. React monte `GameScreen` qui initialise les hooks : `useSocket`, `useMedia`, `useWebRTC`, `useGameEngine`
3. Socket.IO se connecte au serveur → réception de l'event `init` avec position, couleur et liste des joueurs
4. Le `GameEngine` démarre la boucle `requestAnimationFrame` : la carte (générée procéduralement) et les sprites sont rendus sur un Canvas 2D
5. Les déplacements (ZQSD / flèches) sont envoyés au serveur **via le pipeline middleware** → `player:move`, broadcast à tous

### Visioconférence de proximité
1. Quand deux joueurs sont à moins de **200px**, `useWebRTC` établit une connexion PeerJS P2P automatiquement
2. PeerJS échange les SDP offer/answer + ICE candidates via le serveur PeerJS intégré
3. La vidéo s'affiche dans une bulle au-dessus de l'avatar, le volume audio est contrôlé par la **Web Audio API** (`GainNode`) en fonction de la distance
4. Au-delà de **250px**, la connexion se coupe (hystérésis pour éviter le clignotement)

### Chat textuel
- Les messages transitent par Socket.IO (pas du P2P) → visibles par tous
- Chaque message passe par le pipeline middleware (validation, sanitize, rate-limit)
- Le message s'affiche aussi en bulle 5s au-dessus de l'avatar du joueur

### Partage d'écran
- Utilise `getDisplayMedia` puis envoie le flux via un **appel PeerJS séparé** (distingué par `metadata: { type: 'screenshare' }`)
- Les joueurs à proximité reçoivent automatiquement le flux screen share
- Un overlay plein écran (`ScreenShareOverlay`) affiche le partage (fermeture par Echap)

---

## 🏗 Déploiement

L'application est déployée sur une **VM OpenStack** :

| Composant | Hôte | Port |
|---|---|---|
| **nginx** (reverse proxy SSL) | `192.168.166.120` | **80** (seul port ouvert) |
| **Node.js** (Express + Socket.IO + PeerJS) | `127.0.0.1` | **3000** |
| **coturn** (TURN relay TCP) | `127.0.0.1` | **3478** |
| **Node.js HTTPS** (mode sans nginx) | `127.0.0.1` | **8443** |

### Architecture réseau

```
Client (navigateur)
    │ HTTPS (port 80)
    ▼
nginx (terminaison SSL, reverse proxy)
    │ HTTP (port 3000)
    ▼
Node.js (Express + Socket.IO + PeerJS Server)
    │
    └── coturn (TURN relay, port 3478)
```

---

## 🚀 Commandes — Développement local

### Prérequis
- **Node.js** v22+
- **npm** v10+

### Installation

```bash
# Installer les dépendances client
cd client
npm install

# Installer les dépendances serveur
cd ../server
npm install
```

### Lancer en développement

```bash
# Terminal 1 — Serveur (port 3000)
cd server
npm start

# Terminal 2 — Client Vite (port 5173, proxy vers serveur)
cd client
npm run dev
```

Ouvrir `http://localhost:5173` dans le navigateur.

### Build de production

```bash
cd client
npm run build    # → Génère client/dist/
```

---

## 🖥 Commandes — Serveur de production (VM)

### Connexion SSH

```bash
ssh -i tiw8-projet2.pem ubuntu@192.168.166.120
```

### Déployer une nouvelle version

```bash
# 1. Build le client en local
cd client
npm run build

# 2. Uploader les fichiers build sur la VM
scp -i tiw8-projet2.pem -r client/dist/* ubuntu@192.168.166.120:~/pixelmeet/client/dist/

# 3. (Optionnel) Uploader le serveur si modifié
scp -i tiw8-projet2.pem server/server.js server/package.json ubuntu@192.168.166.120:~/pixelmeet/server/
```

### Redémarrer le serveur

```bash
# Sur la VM :
# 1. Arrêter les anciens processus
sudo fuser -k 8443/tcp 2>/dev/null
sudo fuser -k 3000/tcp 2>/dev/null

# 2. Relancer le serveur
cd ~/pixelmeet/server
sudo nohup node server.js > /tmp/pixelmeet.log 2>&1 &

# 3. Vérifier les logs
sudo tail -f /tmp/pixelmeet.log
```

### Redémarrer nginx

```bash
sudo systemctl restart nginx
sudo systemctl status nginx
```

### Redémarrer coturn

```bash
sudo systemctl restart coturn
sudo systemctl status coturn
```

### Vérifier que tout fonctionne

```bash
# Vérifier les processus
sudo lsof -i :3000   # Node.js
sudo lsof -i :80     # nginx
sudo lsof -i :3478   # coturn

# Vérifier les logs serveur
sudo tail -50 /tmp/pixelmeet.log
```

---

## 📖 Documentation technique

Pour une description exhaustive de l'architecture, des modules, des protocoles et des choix techniques, voir :

👉 **[DOCUMENTATION_TECHNIQUE.md](DOCUMENTATION_TECHNIQUE.md)**

---

## 👥 Auteurs

- **BOUHEDDADJ Ahmed**
- **YAMANI Abdeslam**
