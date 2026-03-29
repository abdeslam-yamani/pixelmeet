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

## 🛠 Technologies

### Backend
| Techno | Rôle |
|---|---|
| **Node.js** v22 | Runtime JavaScript |
| **Express** 4 | Serveur HTTP + fichiers statiques |
| **Socket.IO** 4 | Communication temps réel (WebSocket) |
| **PeerJS Server** | Signaling WebRTC |
| **nginx** | Reverse proxy SSL |
| **coturn** | Serveur TURN relay (NAT traversal) |

### Frontend
| Techno | Rôle |
|---|---|
| **JavaScript vanilla** (ES6) | Logique client, aucun framework |
| **Canvas 2D** | Rendu carte + sprites + vidéos |
| **PeerJS** v1.5.4 | Client WebRTC P2P |
| **getUserMedia** | Capture caméra 1280×720 @ 30fps |
| **getDisplayMedia** | Capture écran 1920×1080 @ 15fps |

## 📂 Structure du projet

```
├── client/                    # Frontend
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   │   ├── main.js            # Point d'entrée, orchestration
│   │   ├── network.js         # Couche Socket.IO
│   │   ├── game.js            # Boucle de jeu (update + render)
│   │   ├── map.js             # Carte 60×40, collisions, zones
│   │   ├── player.js          # Sprite, mouvement, vidéo
│   │   ├── media.js           # getUserMedia (caméra/micro)
│   │   ├── webrtc.js          # PeerJS (appels P2P)
│   │   ├── proximity.js       # Détection proximité + audio
│   │   ├── chat.js            # Chat textuel
│   │   ├── screenshare.js     # Partage d'écran
│   │   └── debug.js           # Panel debug (F2)
│   └── assets/
├── server/
│   ├── server.js              # Serveur Node.js
│   └── package.json
├── pixelmeet.conf             # Config nginx
├── .gitlab-ci.yml             # Pipeline CI/CD
└── DOCUMENTATION_TECHNIQUE.md # 📖 Documentation technique détaillée
```

## ⚙️ Comment ça fonctionne

### Connexion & monde 2D
1. Le joueur entre un pseudo et rejoint la partie
2. Le serveur lui attribue une position, une couleur, et envoie l'état de tous les joueurs connectés
3. Le client dessine la carte (générée procéduralement) et les sprites sur un Canvas 2D
4. Les déplacements (ZQSD / flèches) sont envoyés au serveur via Socket.IO, qui les broadcast à tous

### Visioconférence de proximité
1. Quand deux joueurs sont à moins de **200px**, une connexion WebRTC P2P est établie automatiquement
2. PeerJS gère le signaling (échange SDP + ICE candidates)
3. La vidéo s'affiche dans une bulle au-dessus de l'avatar, le volume audio varie avec la distance
4. Au-delà de **250px**, la connexion se coupe (hystérésis)

### Chat textuel
- Les messages transitent par Socket.IO (pas du P2P) → visibles par tous
- Chaque message s'affiche aussi en bulle 5s au-dessus de l'avatar

### Partage d'écran
- Utilise `getDisplayMedia` puis envoie le flux via un appel PeerJS séparé (distingué par `metadata.type = 'screenshare'`)
- Les autres joueurs voient un overlay plein écran

## 🏗 Déploiement

L'application est déployée sur une **VM OpenStack** (ubuntu@192.168.166.120) :

- **nginx** écoute sur le port 80 en SSL, proxie vers Node.js sur le port 3000
- **coturn** fournit le relay TURN sur le port 3478 pour traverser les NAT/firewalls
- **CI/CD GitLab** : push sur `partie5` → déploiement automatique via SSH/SCP

## 📖 Documentation technique

Pour une description exhaustive de l'architecture, des modules, des protocoles et des choix techniques, voir :

👉 **[DOCUMENTATION_TECHNIQUE.md](DOCUMENTATION_TECHNIQUE.md)**

## 👥 Auteurs

- **BOUHEDDADJ Ahmed**
- **YAMANI Abdeslam**
