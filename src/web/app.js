const messagesEl = document.getElementById("messages");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const sessionLabel = document.getElementById("sessionLabel");
const newSessionBtn = document.getElementById("newSessionBtn");

function getSessionId() {
  let id = sessionStorage.getItem("poc_session_id");
  if (!id) {
    id = "poc-" + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem("poc_session_id", id);
  }
  return id;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatReplyText(rawText, hasProducts) {
  let cleaned = String(rawText || "");
  if (hasProducts) {
    // Strip raw Markdown tables/images when structured product cards are already shown.
    const lines = cleaned
      .split("\n")
      .filter((line) => !line.trim().startsWith("|") && !line.trim().startsWith("!["));
    cleaned = lines.join("\n").trim();
    if (!cleaned) {
      cleaned = "Here are the matching items from the LUXE catalog:";
    }
  }
  const escaped = escapeHtml(cleaned).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  return escaped
    .split(/\n{2,}/)
    .map((para) => `<p>${para.replaceAll("\n", "<br/>")}</p>`)
    .join("");
}

function appendMessage(role, text, products = [], blocked = false, blockReason = "") {
  const row = document.createElement("div");
  row.className = `msg-row ${role}`;

  const label = document.createElement("div");
  label.className = "msg-label";
  label.textContent = role === "user" ? "You" : "LUXE Concierge";
  row.appendChild(label);

  const box = document.createElement("div");
  box.className = `msg ${role}${blocked ? " blocked" : ""}`;

  let html = "";
  if (blocked) {
    html += `<div class="guard-badge">Guardrail Blocked: ${escapeHtml(blockReason || "policy")}</div>`;
  }

  const hasProducts = Array.isArray(products) && products.length > 0;
  html += `<div class="reply-text">${formatReplyText(text, hasProducts)}</div>`;

  if (hasProducts) {
    html += `<div class="cards">`;
    for (const p of products) {
      const sizes = (p.size || [])
        .map((s) => `<span class="tag">${escapeHtml(s)}</span>`)
        .join("");
      html += `
        <article class="card">
          <div class="card-media">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />
          </div>
          <div class="card-body">
            <div class="card-dept">${escapeHtml(p.category)}</div>
            <div class="card-title">${escapeHtml(p.name)}</div>
            <div class="card-desc">${escapeHtml(p.description || "")}</div>
            <div class="card-meta-row">
              <span class="card-price">INR ${escapeHtml(p.price)}</span>
              <div class="card-tags">${sizes}</div>
            </div>
          </div>
        </article>
      `;
    }
    html += `</div>`;
  }

  box.innerHTML = html;
  row.appendChild(box);
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function appendTypingIndicator() {
  const row = document.createElement("div");
  row.className = "msg-row bot";
  row.id = "typingIndicator";
  row.innerHTML = `
    <div class="msg-label">LUXE Concierge</div>
    <div class="msg bot">
      <div class="typing">
        <span>Checking guardrails and searching catalog</span>
        <span class="typing-dots"><span></span><span></span><span></span></span>
      </div>
    </div>
  `;
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function removeTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

async function sendQuery(text) {
  const sessionId = getSessionId();
  sessionLabel.textContent = sessionId;
  appendMessage("user", text);
  appendTypingIndicator();
  chatInput.value = "";
  sendBtn.disabled = true;

  try {
    const res = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, session_id: sessionId }),
    });
    removeTypingIndicator();
    if (!res.ok) {
      appendMessage("bot", `Request failed (${res.status})`, [], true, "http_error");
      return;
    }
    const data = await res.json();
    appendMessage("bot", data.reply, data.products || [], data.blocked, data.block_reason);
  } catch (err) {
    removeTypingIndicator();
    appendMessage("bot", "Network error while reaching /chat.", [], true, "network");
  } finally {
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (text) sendQuery(text);
});

document.querySelectorAll("button.prompt-btn").forEach((btn) => {
  btn.addEventListener("click", () => sendQuery(btn.dataset.prompt));
});

newSessionBtn.addEventListener("click", () => {
  sessionStorage.removeItem("poc_session_id");
  sessionLabel.textContent = getSessionId();
  const welcome = document.getElementById("welcomeBanner");
  messagesEl.innerHTML = "";
  if (welcome) messagesEl.appendChild(welcome);
});

sessionLabel.textContent = getSessionId();
