// ============================================================
// PixelMeet — chat.js — Chat textuel entre joueurs
// ============================================================
// Gère l'interface de chat : envoi/réception de messages,
// affichage dans le panneau, et bulles au-dessus des joueurs.
// ============================================================

const Chat = (() => {
  let isOpen = false;
  let chatPanel = null;
  let chatMessages = null;
  let chatInput = null;
  let chatToggle = null;
  let unreadCount = 0;
  let chatBadge = null;

  // Messages en bulle au-dessus des joueurs (temporaires)
  // { [playerId]: { text, timestamp } }
  const playerBubbles = {};
  const BUBBLE_DURATION = 5000; // 5 secondes

  /**
   * Initialise le chat : crée le DOM et bind les events
   */
  function init() {
    chatPanel = document.getElementById('chat-panel');
    chatMessages = document.getElementById('chat-messages');
    chatInput = document.getElementById('chat-input');
    chatToggle = document.getElementById('chat-toggle');
    chatBadge = document.getElementById('chat-badge');

    if (!chatPanel || !chatInput || !chatToggle) {
      console.error('[CHAT] Éléments DOM manquants — chatPanel:', !!chatPanel, 'chatInput:', !!chatInput, 'chatToggle:', !!chatToggle, 'chatMessages:', !!chatMessages);
      return;
    }

    // Toggle le panneau
    chatToggle.addEventListener('click', () => {
      toggle();
    });

    // Envoi de message
    chatInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && chatInput.value.trim()) {
        sendMessage(chatInput.value.trim());
        chatInput.value = '';
      }
    });

    // Empêcher les touches de jeu quand le chat est focus
    chatInput.addEventListener('focus', () => {
      chatInput.dataset.focused = 'true';
    });
    chatInput.addEventListener('blur', () => {
      chatInput.dataset.focused = 'false';
    });

    // Raccourci clavier : Entrée pour ouvrir le chat
    window.addEventListener('keydown', (e) => {
      // Ne pas intercepter si un input est focus
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (!isOpen) {
          toggle();
        }
        chatInput.focus();
      }
      if (e.key === 'Escape' && isOpen) {
        toggle();
        chatInput.blur();
      }
    });

    console.log('[CHAT] Initialisé');
  }

  /**
   * Ouvre/ferme le panneau de chat
   */
  function toggle() {
    isOpen = !isOpen;
    chatPanel.classList.toggle('open', isOpen);
    chatToggle.classList.toggle('active', isOpen);

    if (isOpen) {
      unreadCount = 0;
      updateBadge();
      chatInput.focus();
      // Scroll en bas
      chatMessages.scrollTop = chatMessages.scrollHeight;
    } else {
      chatInput.blur();
    }
  }

  /**
   * Envoie un message via le réseau
   */
  function sendMessage(text) {
    if (!text || text.length > 500) {
      console.warn('[CHAT] Message ignoré (vide ou trop long):', text ? text.length : 'vide');
      return;
    }

    console.log('[CHAT] Envoi message:', text.substring(0, 50));
    try {
      Network.sendChatMessage(text);
      console.log('[CHAT] Message envoyé via Network.sendChatMessage OK');
    } catch (err) {
      console.error('[CHAT] Erreur envoi message:', err.message);
    }

    // Afficher localement
    const localPlayer = Game.getLocalPlayer();
    const name = localPlayer ? localPlayer.name : 'Moi';
    addMessage(name, text, true);

    // Bulle au-dessus du joueur local
    if (localPlayer) {
      setBubble(localPlayer.id, text);
    }
  }

  /**
   * Reçoit un message d'un autre joueur
   */
  function receiveMessage(data) {
    console.log('[CHAT] Message reçu de', data.name, ':', (data.text || '').substring(0, 50));
    addMessage(data.name, data.text, false);

    // Bulle au-dessus du joueur distant
    setBubble(data.id, data.text);

    // Notification si le chat est fermé
    if (!isOpen) {
      unreadCount++;
      updateBadge();
    }
  }

  /**
   * Ajoute un message à la liste
   */
  function addMessage(name, text, isLocal) {
    if (!chatMessages) return;

    const msgEl = document.createElement('div');
    msgEl.className = 'chat-msg' + (isLocal ? ' chat-msg-local' : '');

    const nameEl = document.createElement('span');
    nameEl.className = 'chat-msg-name';
    nameEl.textContent = name;

    const textEl = document.createElement('span');
    textEl.className = 'chat-msg-text';
    textEl.textContent = text;

    const timeEl = document.createElement('span');
    timeEl.className = 'chat-msg-time';
    const now = new Date();
    timeEl.textContent = now.getHours().toString().padStart(2, '0') + ':' +
                         now.getMinutes().toString().padStart(2, '0');

    msgEl.appendChild(nameEl);
    msgEl.appendChild(textEl);
    msgEl.appendChild(timeEl);

    chatMessages.appendChild(msgEl);

    // Scroll en bas
    chatMessages.scrollTop = chatMessages.scrollHeight;

    // Limiter à 100 messages
    while (chatMessages.children.length > 100) {
      chatMessages.removeChild(chatMessages.firstChild);
    }
  }

  /**
   * Ajoute un message système (joueur rejoint, parti, etc.)
   */
  function addSystemMessage(text) {
    if (!chatMessages) return;

    const msgEl = document.createElement('div');
    msgEl.className = 'chat-msg chat-msg-system';
    msgEl.textContent = text;
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  /**
   * Met à jour le badge de notification
   */
  function updateBadge() {
    if (!chatBadge) return;
    if (unreadCount > 0) {
      chatBadge.textContent = unreadCount > 9 ? '9+' : unreadCount;
      chatBadge.style.display = 'block';
    } else {
      chatBadge.style.display = 'none';
    }
  }

  /**
   * Affiche une bulle de texte temporaire au-dessus d'un joueur
   */
  function setBubble(playerId, text) {
    playerBubbles[playerId] = {
      text: text.length > 60 ? text.substring(0, 57) + '...' : text,
      timestamp: Date.now(),
    };
  }

  /**
   * Retourne la bulle active d'un joueur (ou null si expirée)
   */
  function getBubble(playerId) {
    const bubble = playerBubbles[playerId];
    if (!bubble) return null;
    if (Date.now() - bubble.timestamp > BUBBLE_DURATION) {
      delete playerBubbles[playerId];
      return null;
    }
    return bubble;
  }

  /**
   * Vérifie si le chat input est focus (pour bloquer les contrôles jeu)
   */
  function isChatFocused() {
    return chatInput && chatInput.dataset.focused === 'true';
  }

  return {
    init,
    toggle,
    sendMessage,
    receiveMessage,
    addSystemMessage,
    getBubble,
    isChatFocused,
  };
})();

window.Chat = Chat;
