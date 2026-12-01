import { state } from '../services/state.js';
import { handleAddToCartClick } from '../services/cartActions.js';
import { navigate } from '../services/nav.js';
import { escapeHtml } from '../utils/escapeHtml.js';

function formatReply(rawText, hasProducts) {
  let text = String(rawText || '');
  if (hasProducts) {
    const lines = text
      .split('\n')
      .filter((line) => !line.trim().startsWith('|') && !line.trim().startsWith('!['));
    text = lines.join('\n').trim() || 'Here are the matching items from our catalog:';
  }
  const escaped = escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return escaped
    .split(/\n{2,}/)
    .map((p) => `<p dir="auto">${p.replaceAll('\n', '<br/>')}</p>`)
    .join('');
}

export function mountChatWidget() {
  const host = document.getElementById('chat-widget-root');
  if (!host) return;

  host.innerHTML = `
    <button type="button" class="chat-fab" id="chatToggleBtn" aria-label="Open AI Shopping Concierge">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
      </svg>
      <span>AI Concierge</span>
    </button>

    <section class="chat-drawer" id="chatDrawer" hidden aria-label="AI Shopping Assistant">
      <header class="chat-drawer-header">
        <div>
          <div class="chat-drawer-title">LUXE AI Concierge</div>
          <div class="chat-drawer-sub">Ask in English or Arabic</div>
        </div>
        <div class="chat-drawer-actions">
          <button type="button" class="chat-icon-btn" id="chatResetBtn" title="New Conversation">New</button>
          <button type="button" class="chat-icon-btn" id="chatCloseBtn" aria-label="Close chat">X</button>
        </div>
      </header>

      <div class="chat-quick-chips">
        <button type="button" class="chat-chip" data-q="Blue jeans for men under 2000">Men jeans &lt; 2000</button>
        <button type="button" class="chat-chip" data-q="عايز تيشيرت رجالي تحت 700 جنيه">تيشيرت تحت 700</button>
        <button type="button" class="chat-chip" data-q="Kurti for women under 1000">Women kurti &lt; 1000</button>
      </div>

      <div class="chat-messages" id="chatMessages">
        <div class="chat-msg bot">
          <p dir="auto">Welcome to LUXE. Describe what you want (department, color, size, or EGP budget) in English or Arabic.</p>
        </div>
      </div>

      <form class="chat-form" id="chatWidgetForm">
        <input
          id="chatWidgetInput"
          type="text"
          dir="auto"
          autocomplete="off"
          placeholder="Ask for clothes or prices..."
          required
        />
        <button type="submit" class="chat-send-btn" id="chatWidgetSend">Send</button>
      </form>
    </section>
  `;

  const toggleBtn = document.getElementById('chatToggleBtn');
  const drawer = document.getElementById('chatDrawer');
  const closeBtn = document.getElementById('chatCloseBtn');
  const resetBtn = document.getElementById('chatResetBtn');
  const messagesEl = document.getElementById('chatMessages');
  const form = document.getElementById('chatWidgetForm');
  const input = document.getElementById('chatWidgetInput');
  const sendBtn = document.getElementById('chatWidgetSend');

  let threadNonce = sessionStorage.getItem('luxe_chat_nonce') || '1';

  const getThreadId = () => `store-${state.sessionId || 'guest'}-${threadNonce}`;

  function appendBotOrUser(role, text, products = [], blocked = false, blockReason = '') {
    const wrapper = document.createElement('div');
    wrapper.className = `chat-msg ${role}${blocked ? ' blocked' : ''}`;

    let html = '';
    if (blocked) {
      html += `<div class="chat-guard-tag">Blocked: ${escapeHtml(blockReason || 'guardrail')}</div>`;
    }
    const hasProducts = Array.isArray(products) && products.length > 0;
    html += formatReply(text, hasProducts);

    if (hasProducts) {
      html += `<div class="chat-cards">`;
      for (const p of products) {
        const pid = escapeHtml(p.id);
        const pname = escapeHtml(p.name);
        html += `
          <div class="chat-card" data-id="${pid}">
            <img src="${escapeHtml(p.image)}" alt="${pname}" class="chat-card-img" />
            <div class="chat-card-info">
              <div class="chat-card-name">${pname}</div>
              <div class="chat-card-price">EGP ${escapeHtml(p.price)}</div>
              <div class="chat-card-actions">
                <button type="button" class="chat-view-btn" data-id="${pid}">View</button>
                <button type="button" class="chat-add-btn" data-name="${pname}">Add to Cart</button>
              </div>
            </div>
          </div>
        `;
      }
      html += `</div>`;
    }

    wrapper.innerHTML = html;
    wrapper.querySelectorAll('.chat-view-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`#/product/${btn.dataset.id}`));
    });
    wrapper.querySelectorAll('.chat-add-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await handleAddToCartClick(btn, btn.dataset.name);
      });
    });

    messagesEl.appendChild(wrapper);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function submitPrompt(promptText) {
    appendBotOrUser('user', promptText);
    input.value = '';
    sendBtn.disabled = true;

    const typing = document.createElement('div');
    typing.className = 'chat-msg bot chat-typing';
    typing.textContent = 'Searching catalog...';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    try {
      const res = await fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: promptText, session_id: getThreadId() }),
      });
      typing.remove();
      if (!res.ok) {
        appendBotOrUser('bot', `Unable to reach assistant (${res.status}).`, [], true, 'http_error');
        return;
      }
      const data = await res.json();
      appendBotOrUser('bot', data.reply, data.products || [], data.blocked, data.block_reason);
    } catch (err) {
      typing.remove();
      appendBotOrUser('bot', 'Network error contacting /chat.', [], true, 'network');
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  toggleBtn.addEventListener('click', () => {
    const isHidden = drawer.hasAttribute('hidden');
    if (isHidden) {
      drawer.removeAttribute('hidden');
      input.focus();
    } else {
      drawer.setAttribute('hidden', '');
    }
  });

  closeBtn.addEventListener('click', () => drawer.setAttribute('hidden', ''));

  resetBtn.addEventListener('click', () => {
    threadNonce = String(Date.now());
    sessionStorage.setItem('luxe_chat_nonce', threadNonce);
    messagesEl.innerHTML = `
      <div class="chat-msg bot">
        <p dir="auto">Started a fresh conversation. Ask in English or Arabic.</p>
      </div>
    `;
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (val) submitPrompt(val);
  });

  host.querySelectorAll('.chat-chip').forEach((chip) => {
    chip.addEventListener('click', () => submitPrompt(chip.dataset.q));
  });
}
