(function () {
  'use strict';

  // ── Config from script tag ──────────────────────────────────────────────────
  var script = document.currentScript || (function () {
    var scripts = document.getElementsByTagName('script');
    return scripts[scripts.length - 1];
  })();

  var TOKEN = script.getAttribute('data-token') || '';
  var WIDGET_NAME = script.getAttribute('data-name') || 'Asistente';
  var WIDGET_COLOR = script.getAttribute('data-color') || '#6366f1';
  var WIDGET_AVATAR = script.getAttribute('data-avatar') || '';
  var API_BASE = script.getAttribute('data-api') || (window.location.origin);

  if (!TOKEN) {
    console.warn('[Sellia Webchat] No se encontró data-token en el script.');
    return;
  }

  // ── Session ID ──────────────────────────────────────────────────────────────
  var SESSION_KEY = 'sellia_wc_session_' + TOKEN;
  var sessionId = localStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = 'wc_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(SESSION_KEY, sessionId);
  }

  // ── Shadow DOM host ─────────────────────────────────────────────────────────
  var host = document.createElement('div');
  host.id = 'sellia-webchat-host';
  host.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:2147483647;font-family:sans-serif;';
  document.body.appendChild(host);

  var shadow = host.attachShadow({ mode: 'open' });

  // ── Styles ──────────────────────────────────────────────────────────────────
  var style = document.createElement('style');
  style.textContent = [
    '*{box-sizing:border-box;margin:0;padding:0;}',
    /* Bubble button */
    '#bubble{width:56px;height:56px;border-radius:50%;background:' + WIDGET_COLOR + ';',
    'border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;',
    'box-shadow:0 4px 20px rgba(0,0,0,.25);transition:transform .15s,box-shadow .15s;',
    'position:relative;outline:none;}',
    '#bubble:hover{transform:scale(1.08);box-shadow:0 6px 28px rgba(0,0,0,.3);}',
    '#bubble svg{width:26px;height:26px;fill:white;}',
    '#unread-dot{position:absolute;top:2px;right:2px;width:14px;height:14px;',
    'background:#ef4444;border-radius:50%;border:2px solid white;',
    'font-size:8px;color:white;display:flex;align-items:center;justify-content:center;',
    'font-weight:700;}',
    /* Panel */
    '#panel{position:absolute;bottom:68px;right:0;width:360px;height:560px;',
    'border-radius:16px;overflow:hidden;display:flex;flex-direction:column;',
    'box-shadow:0 8px 40px rgba(0,0,0,.22);background:#fff;',
    'transform-origin:bottom right;transition:transform .2s cubic-bezier(.34,1.56,.64,1),opacity .15s;',
    'transform:scale(.85);opacity:0;pointer-events:none;}',
    '#panel.open{transform:scale(1);opacity:1;pointer-events:auto;}',
    /* Header */
    '#header{padding:14px 16px;background:' + WIDGET_COLOR + ';display:flex;align-items:center;gap:10px;}',
    '#header-avatar{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.25);',
    'display:flex;align-items:center;justify-content:center;font-weight:700;color:white;font-size:14px;flex-shrink:0;}',
    '#header-avatar img{width:36px;height:36px;border-radius:50%;object-fit:cover;}',
    '#header-info{flex:1;min-width:0;}',
    '#header-name{color:white;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '#header-status{color:rgba(255,255,255,.75);font-size:11px;display:flex;align-items:center;gap:4px;}',
    '#status-dot{width:6px;height:6px;background:#4ade80;border-radius:50%;}',
    '#close-btn{background:none;border:none;cursor:pointer;padding:4px;border-radius:6px;',
    'display:flex;align-items:center;justify-content:center;transition:background .15s;}',
    '#close-btn:hover{background:rgba(255,255,255,.15);}',
    '#close-btn svg{width:18px;height:18px;fill:white;}',
    /* Messages */
    '#messages{flex:1;overflow-y:auto;padding:14px 12px;display:flex;flex-direction:column;gap:10px;background:#f8fafc;}',
    '#messages::-webkit-scrollbar{width:4px;}',
    '#messages::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:4px;}',
    '.msg{display:flex;align-items:flex-end;gap:6px;max-width:85%;}',
    '.msg.user{align-self:flex-end;flex-direction:row-reverse;}',
    '.msg.bot{align-self:flex-start;}',
    '.bubble-inner{padding:9px 12px;border-radius:14px;font-size:13px;line-height:1.5;word-break:break-word;}',
    '.msg.user .bubble-inner{background:' + WIDGET_COLOR + ';color:white;border-bottom-right-radius:4px;}',
    '.msg.bot .bubble-inner{background:white;color:#1e293b;border-bottom-left-radius:4px;',
    'box-shadow:0 1px 4px rgba(0,0,0,.08);}',
    '.msg-time{font-size:10px;color:#94a3b8;margin-top:2px;text-align:right;}',
    '.msg.bot .msg-time{text-align:left;}',
    '.bot-avatar{width:28px;height:28px;border-radius:50%;background:' + WIDGET_COLOR + ';',
    'display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;',
    'color:white;flex-shrink:0;margin-bottom:2px;}',
    /* Typing indicator */
    '#typing{display:none;align-self:flex-start;align-items:flex-end;gap:6px;}',
    '#typing.show{display:flex;}',
    '.typing-dots{background:white;border-radius:14px;border-bottom-left-radius:4px;padding:10px 14px;',
    'box-shadow:0 1px 4px rgba(0,0,0,.08);display:flex;gap:4px;align-items:center;}',
    '.dot{width:7px;height:7px;background:#94a3b8;border-radius:50%;',
    'animation:bounce .9s infinite ease-in-out;}',
    '.dot:nth-child(2){animation-delay:.2s;}',
    '.dot:nth-child(3){animation-delay:.4s;}',
    '@keyframes bounce{0%,80%,100%{transform:translateY(0);}40%{transform:translateY(-6px);}}',
    /* Input area */
    '#input-area{padding:10px 12px;background:white;border-top:1px solid #e2e8f0;display:flex;gap:8px;align-items:center;}',
    '#input{flex:1;border:1px solid #e2e8f0;border-radius:22px;padding:9px 14px;font-size:13px;',
    'outline:none;background:#f8fafc;color:#1e293b;transition:border-color .15s;}',
    '#input:focus{border-color:' + WIDGET_COLOR + ';background:white;}',
    '#send-btn{width:36px;height:36px;border-radius:50%;background:' + WIDGET_COLOR + ';border:none;',
    'cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;',
    'transition:opacity .15s;}',
    '#send-btn:disabled{opacity:.4;cursor:default;}',
    '#send-btn svg{width:16px;height:16px;fill:white;}',
    /* Empty state */
    '#empty{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:10px;color:#94a3b8;}',
    '#empty svg{width:40px;height:40px;fill:#cbd5e1;}',
    '#empty p{font-size:13px;}',
    /* Powered by */
    '#powered{text-align:center;font-size:10px;color:#cbd5e1;padding:4px 0 6px;}',
    '#powered a{color:#cbd5e1;text-decoration:none;}',
  ].join('');

  // ── HTML ────────────────────────────────────────────────────────────────────
  var avatarInner = WIDGET_AVATAR
    ? '<img src="' + WIDGET_AVATAR + '" alt="avatar" />'
    : WIDGET_NAME.charAt(0).toUpperCase();

  shadow.innerHTML = '';
  shadow.appendChild(style);

  var container = document.createElement('div');
  container.innerHTML = [
    '<div id="panel">',
    '  <div id="header">',
    '    <div id="header-avatar">' + avatarInner + '</div>',
    '    <div id="header-info">',
    '      <div id="header-name">' + escapeHtml(WIDGET_NAME) + '</div>',
    '      <div id="header-status"><span id="status-dot"></span>En línea</div>',
    '    </div>',
    '    <button id="close-btn" aria-label="Cerrar">',
    '      <svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" stroke="white" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
    '    </button>',
    '  </div>',
    '  <div id="messages">',
    '    <div id="empty">',
    '      <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    '      <p>¡Hola! ¿En qué puedo ayudarte?</p>',
    '    </div>',
    '  </div>',
    '  <div id="typing">',
    '    <div class="bot-avatar">' + WIDGET_NAME.charAt(0).toUpperCase() + '</div>',
    '    <div class="typing-dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>',
    '  </div>',
    '  <div id="input-area">',
    '    <input id="input" type="text" placeholder="Escribe tu mensaje..." autocomplete="off" />',
    '    <button id="send-btn" disabled aria-label="Enviar">',
    '      <svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2 15 22l-4-9-9-4 20-7z" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    '    </button>',
    '  </div>',
    '  <div id="powered"><a href="https://sellia.ai" target="_blank" rel="noopener">Powered by Sellia</a></div>',
    '</div>',
    '<button id="bubble" aria-label="Abrir chat">',
    '  <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    '</button>',
  ].join('');
  shadow.appendChild(container);

  // ── Element refs ────────────────────────────────────────────────────────────
  var panel = shadow.getElementById('panel');
  var bubble = shadow.getElementById('bubble');
  var closeBtn = shadow.getElementById('close-btn');
  var messagesEl = shadow.getElementById('messages');
  var emptyEl = shadow.getElementById('empty');
  var typingEl = shadow.getElementById('typing');
  var inputEl = shadow.getElementById('input');
  var sendBtn = shadow.getElementById('send-btn');

  var isOpen = false;
  var unreadCount = 0;

  // ── Utilities ───────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(dateStr) {
    var d = dateStr ? new Date(dateStr) : new Date();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function updateUnreadDot() {
    var existing = shadow.getElementById('unread-dot');
    if (unreadCount > 0 && !isOpen) {
      if (!existing) {
        var dot = document.createElement('span');
        dot.id = 'unread-dot';
        dot.textContent = unreadCount > 9 ? '9+' : unreadCount;
        bubble.appendChild(dot);
      } else {
        existing.textContent = unreadCount > 9 ? '9+' : unreadCount;
      }
    } else if (existing) {
      existing.remove();
    }
  }

  function appendMessage(role, content, timeStr) {
    // Hide empty state
    if (emptyEl && emptyEl.parentNode === messagesEl) {
      emptyEl.remove();
    }

    var isUser = role === 'user' || role === 'assistant' && false;
    var isBot = role === 'assistant';

    var wrapper = document.createElement('div');
    wrapper.className = 'msg ' + (role === 'user' ? 'user' : 'bot');

    var html = '';
    if (isBot) {
      html += '<div class="bot-avatar">' + WIDGET_NAME.charAt(0).toUpperCase() + '</div>';
    }
    html += '<div>';
    html += '<div class="bubble-inner">' + escapeHtml(content) + '</div>';
    html += '<div class="msg-time">' + (timeStr || formatTime(null)) + '</div>';
    html += '</div>';

    wrapper.innerHTML = html;
    messagesEl.appendChild(wrapper);
    scrollToBottom();
  }

  function showTyping(show) {
    if (show) {
      typingEl.classList.add('show');
      messagesEl.appendChild(typingEl);
      scrollToBottom();
    } else {
      typingEl.classList.remove('show');
    }
  }

  // ── Open / Close ────────────────────────────────────────────────────────────
  function openPanel() {
    isOpen = true;
    panel.classList.add('open');
    unreadCount = 0;
    updateUnreadDot();
    inputEl.focus();
  }

  function closePanel() {
    isOpen = false;
    panel.classList.remove('open');
  }

  bubble.addEventListener('click', function () {
    if (isOpen) closePanel(); else openPanel();
  });

  closeBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    closePanel();
  });

  // ── Input handling ───────────────────────────────────────────────────────────
  inputEl.addEventListener('input', function () {
    sendBtn.disabled = !inputEl.value.trim();
  });

  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && inputEl.value.trim()) {
      e.preventDefault();
      sendMessage();
    }
  });

  sendBtn.addEventListener('click', function () {
    if (inputEl.value.trim()) sendMessage();
  });

  // ── Send message ─────────────────────────────────────────────────────────────
  function sendMessage() {
    var text = inputEl.value.trim();
    if (!text) return;

    inputEl.value = '';
    sendBtn.disabled = true;

    appendMessage('user', text);
    showTyping(true);

    var payload = JSON.stringify({ token: TOKEN, session_id: sessionId, message: text });

    fetch(API_BASE + '/api/webchat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        showTyping(false);
        if (data.reply) {
          appendMessage('assistant', data.reply);
          if (!isOpen) {
            unreadCount++;
            updateUnreadDot();
          }
        }
      })
      .catch(function (err) {
        showTyping(false);
        appendMessage('assistant', 'Hubo un error al conectar. Intenta de nuevo.');
        console.error('[Sellia Webchat]', err);
      });
  }

  // ── Load history on init ─────────────────────────────────────────────────────
  function loadHistory() {
    fetch(API_BASE + '/api/webchat/history/' + encodeURIComponent(sessionId) + '?token=' + encodeURIComponent(TOKEN))
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var msgs = data.messages || [];
        if (msgs.length === 0) return;
        msgs.forEach(function (m) {
          appendMessage(m.role, m.content, formatTime(m.created_at));
        });
      })
      .catch(function () {/* silent */ });
  }

  loadHistory();
})();
