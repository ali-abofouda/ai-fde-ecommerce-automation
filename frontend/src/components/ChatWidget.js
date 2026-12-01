import { state } from '../services/state.js';
import { handleAddToCartClick } from '../services/cartActions.js';
import { navigate } from '../services/nav.js';
import { escapeHtml } from '../utils/escapeHtml.js';

const ICON_SPARKLES = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path>
  </svg>`;
const ICON_RESET = `
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
    <path d="M3 3v5h5"></path>
  </svg>`;
const ICON_CLOSE = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>`;
const ICON_SEND = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="22" y1="2" x2="11" y2="13"></line>
    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
  </svg>`;

function formatReply(rawText, hasProducts) {
  let text = String(rawText || '');
  if (hasProducts) {
    const lines = text
      .split('\n')
      .filter((line) => !line.trim().startsWith('|') && !line.trim().startsWith('!['));
    text = lines.join('\n').trim() || 'إليك القطع المناسبة لطلبك من كتالوج طابع:';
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
    <button type="button" class="chat-fab" id="chatToggleBtn" aria-label="افتح منسق طابع الذكي">
      ${ICON_SPARKLES}
      <span>منسق طابع الذكي</span>
    </button>

    <section class="chat-drawer" id="chatDrawer" hidden aria-label="مساعد التسوق الذكي من طابع">
      <header class="chat-drawer-header">
        <div class="chat-header-brand">
          <div class="chat-header-badge">${ICON_SPARKLES}</div>
          <div>
            <div class="chat-drawer-title">منسق طابع | Tab3</div>
            <div class="chat-drawer-sub">تحدث بالمصري أو الإنجليزي</div>
          </div>
        </div>
        <div class="chat-drawer-actions">
          <button type="button" class="chat-icon-btn" id="chatResetBtn" title="محادثة جديدة" aria-label="محادثة جديدة">
            ${ICON_RESET}
          </button>
          <button type="button" class="chat-icon-btn" id="chatCloseBtn" title="إغلاق" aria-label="إغلاق المساعد">
            ${ICON_CLOSE}
          </button>
        </div>
      </header>

      <div class="chat-quick-chips">
        <button type="button" class="chat-chip" data-q="عايز تيشيرت رجالي تحت 700 جنيه">تيشيرت رجالي &lt; 700</button>
        <button type="button" class="chat-chip" data-q="Blue jeans for men under 2000">جينز أزرق &lt; 2000</button>
        <button type="button" class="chat-chip" data-q="Kurti for women under 1000">حريمي &lt; 1000</button>
      </div>

      <div class="chat-messages" id="chatMessages">
        <div class="chat-msg bot">
          <p dir="auto">أهلاً بك في طابع (Tab3). اوصف لي القطعة التي تبحث عنها — القسم، اللون، المقاس، أو ميزانيتك بالجنيه المصري.</p>
        </div>
      </div>

      <form class="chat-form" id="chatWidgetForm">
        <input
          id="chatWidgetInput"
          type="text"
          dir="auto"
          autocomplete="off"
          placeholder="اسأل عن ملابس أو أسعار بالجنيه..."
          required
        />
        <button type="submit" class="chat-send-btn" id="chatWidgetSend" aria-label="إرسال">
          ${ICON_SEND}
        </button>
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

  let threadNonce = sessionStorage.getItem('tab3_chat_nonce') || '1';
  const getThreadId = () => `store-${state.sessionId || 'guest'}-${threadNonce}`;

  function openDrawer() {
    drawer.removeAttribute('hidden');
    input.focus();
  }

  function appendBotOrUser(role, text, products = [], blocked = false, blockReason = '') {
    const wrapper = document.createElement('div');
    wrapper.className = `chat-msg ${role}${blocked ? ' blocked' : ''}`;

    let html = '';
    if (blocked) {
      html += `<div class="chat-guard-tag">تنبيه: ${escapeHtml(blockReason || 'guardrail')}</div>`;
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
              <div class="chat-card-name" dir="auto">${pname}</div>
              <div class="chat-card-price">${escapeHtml(p.price)} ج.م</div>
              <div class="chat-card-actions">
                <button type="button" class="chat-view-btn" data-id="${pid}">معاينة</button>
                <button type="button" class="chat-add-btn" data-name="${pname}">أضف للحقيبة</button>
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
    typing.innerHTML = `
      <span class="typing-dots" aria-label="جاري البحث في الكتالوج">
        <span></span><span></span><span></span>
      </span>
    `;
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
        appendBotOrUser('bot', `تعذر الوصول للمساعد (${res.status}).`, [], true, 'http_error');
        return;
      }
      const data = await res.json();
      appendBotOrUser('bot', data.reply, data.products || [], data.blocked, data.block_reason);
    } catch (err) {
      typing.remove();
      appendBotOrUser('bot', 'حدث خطأ في الاتصال بالمساعد.', [], true, 'network');
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  toggleBtn.addEventListener('click', () => {
    if (drawer.hasAttribute('hidden')) {
      openDrawer();
    } else {
      drawer.setAttribute('hidden', '');
    }
  });

  closeBtn.addEventListener('click', () => drawer.setAttribute('hidden', ''));

  resetBtn.addEventListener('click', () => {
    threadNonce = String(Date.now());
    sessionStorage.setItem('tab3_chat_nonce', threadNonce);
    messagesEl.innerHTML = `
      <div class="chat-msg bot">
        <p dir="auto">بدأت محادثة جديدة. اسأل بالمصري أو الإنجليزي.</p>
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

  window.addEventListener('tab3:open-chat', (e) => {
    openDrawer();
    const prefill = e?.detail?.prompt;
    if (prefill) {
      submitPrompt(prefill);
    }
  });
}
