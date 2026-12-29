// Aplicación principal de Chat Local
// Interfaz tipo ChatGPT: conversaciones, streaming, adjuntos con RAG, configuración y temas.
(function () {
  "use strict";

  // ---------- Configuración por defecto ----------
  const DEFAULTS = {
    apiUrl: "http://127.0.0.1:8082/v1/chat/completions",
    apiKey: "gGPWXfOjrCKBlne1",
    model: "Qwen2.5-Coder-1.5B-Instruct-MNN",
    systemPrompt: "Eres un asistente útil, claro y directo. Responde siempre en español, salvo que el usuario te pida explícitamente otro idioma. Usa formato Markdown cuando aporte claridad (listas, negritas, tablas). Coloca SIEMPRE el código dentro de bloques con triple backtick e indicando el lenguaje; el texto normal debe ir fuera del bloque de código.",
    temperature: 0.7,
    maxTokens: 1024,
    ragMode: "auto"
  };

  const MAX_CONTEXT_CHARS = 22000;   // presupuesto de contexto enviado al modelo
  const TOTAL_FILES_BUDGET = 12000;  // caracteres aproximados destinados a archivos adjuntos

  const RAG_DESC = {
    auto: "Los archivos pequeños se envían completos y los grandes se dividen en fragmentos; se envían los más relevantes para tu pregunta.",
    rag: "Siempre se buscan y envían solo los fragmentos más relacionados con tu pregunta. Ideal para documentos extensos.",
    full: "Se envía el inicio del archivo completo (hasta el límite) aunque sea muy grande. Puede perder información del final."
  };

  const SUGGESTIONS = [
    {
      icon: "code",
      title: "Escribir código",
      subtitle: "Un ejemplo práctico en Python",
      prompt: "Escríbeme una función en Python que compruebe si una palabra es un palíndromo, con comentarios y un ejemplo de uso."
    },
    {
      icon: "lightbulb",
      title: "Explicar un concepto",
      subtitle: "De forma sencilla, con ejemplos",
      prompt: "Explícame de forma sencilla cómo funciona la inteligencia artificial generativa y ponme un ejemplo cotidiano."
    },
    {
      icon: "pen",
      title: "Mejorar un texto",
      subtitle: "Más claro, breve y profesional",
      prompt: "Mejora la redacción de este texto para que suene más profesional y claro:\n\n\"Hola, te escribo para decirte que el proyecto ya está casi listo, solo faltan un par de cosas por revisar.\""
    },
    {
      icon: "list",
      title: "Organizar un plan",
      subtitle: "Ideas clave en forma de lista",
      prompt: "Dame un plan de estudio de 7 días para aprender los fundamentos de programación desde cero, organizado por día y con objetivos claros."
    }
  ];

  const GROUPS_ORDER = ["Hoy", "Ayer", "7 días anteriores", "30 días anteriores", "Anteriores"];

  // ---------- Referencias al DOM ----------
  const $id = (id) => document.getElementById(id);
  const chatContainer = $id("chat-container");
  const chatInner = $id("chat-inner");
  const userInput = $id("user-input");
  const sendBtn = $id("send-btn");
  const stopBtn = $id("stop-btn");
  const attachBtn = $id("attach-btn");
  const fileInput = $id("file-input");
  const attachmentsBar = $id("attachments-bar");
  const composer = $id("composer");
  const dropOverlay = $id("drop-overlay");

  const sidebar = $id("sidebar");
  const sidebarBackdrop = $id("sidebar-backdrop");
  const sidebarToggle = $id("sidebar-toggle");
  const sidebarCloseBtn = $id("sidebar-close-btn");
  const convList = $id("conversation-list");
  const newChatBtn = $id("new-chat-btn");
  const deleteAllBtn = $id("delete-all-btn");
  const importBtn = $id("import-btn");
  const importInput = $id("import-input");
  const exportAllBtn = $id("export-all-btn");
  const searchConv = $id("search-conv");

  const settingsToggle = $id("settings-toggle");
  const themeToggle = $id("theme-toggle");
  const themeIcon = $id("theme-icon");
  const themeLabel = $id("theme-toggle-label");
  const settingsModal = $id("settings-modal");
  const setApiUrl = $id("set-api-url");
  const setModel = $id("set-model");
  const setApiKey = $id("set-api-key");
  const setSystemPrompt = $id("set-system-prompt");
  const setTemperature = $id("set-temperature");
  const tempValue = $id("temp-value");
  const setMaxTokens = $id("set-max-tokens");
  const setRagMode = $id("set-rag-mode");
  const ragModeDesc = $id("rag-mode-desc");
  const testConnBtn = $id("test-connection-btn");
  const testConnResult = $id("test-connection-result");
  const settingsResetBtn = $id("settings-reset-btn");
  const settingsSaveBtn = $id("settings-save-btn");

  const modelLabel = $id("model-label");
  const composerModel = $id("composer-model");
  const convSubtitle = $id("conv-subtitle");
  const statusDot = $id("status-dot");
  const topbarModel = $id("topbar-model");
  const exportCurrentBtn = $id("export-current-btn");

  const previewTitle = $id("preview-title");
  const previewMeta = $id("preview-meta");
  const previewBody = $id("preview-body");
  const previewCopy = $id("preview-copy");
  const previewRemove = $id("preview-remove");

  // ---------- Estado ----------
  const state = {
    currentConv: null,
    pendingFiles: [],
    processingTokens: [],
    isSending: false,
    preparing: false,
    currentAbort: null,
    generationPromise: null,
    searchQuery: "",
    previewIndex: -1,
    settings: Object.assign({}, DEFAULTS),
    theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
    lastConvId: null,
    searchTimer: null,
    pinnedBottom: true
  };

  let speakingBtn = null;

  // ---------- Utilidades ----------
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function formatBytes(n) {
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  function hostOf(url) {
    try { return new URL(url).host || url; } catch (_) { return String(url || ""); }
  }

  function isMobileView() {
    return window.innerWidth <= 768;
  }

  function isCoarsePointer() {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isNearBottom() {
    return chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < 100;
  }

  function scrollToBottom(force) {
    if (force || state.pinnedBottom) chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  function autoGrowInput() {
    userInput.style.height = "auto";
    const h = Math.min(Math.max(userInput.scrollHeight, 38), 200);
    userInput.style.height = h + "px";
    userInput.style.overflowY = userInput.scrollHeight > 200 ? "auto" : "hidden";
  }

  function updateSendState() {
    const hasText = userInput.value.trim().length > 0;
    const hasFiles = state.pendingFiles.length > 0;
    const processing = state.processingTokens.length > 0;
    sendBtn.disabled = state.isSending || processing || (!hasText && !hasFiles);
  }

  function setSendingUI(sending) {
    state.isSending = !!sending;
    sendBtn.classList.toggle("hidden", !!sending);
    stopBtn.classList.toggle("hidden", !sending);
    updateSendState();
  }

  // ---------- Tema ----------
  function applyTheme(theme) {
    state.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = state.theme;
    try { localStorage.setItem("chatbot-theme", state.theme); } catch (_) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", state.theme === "dark" ? "#212121" : "#ffffff");
    if (themeIcon) themeIcon.innerHTML = UI.icon(state.theme === "dark" ? "sun" : "moon");
    if (themeLabel) themeLabel.textContent = state.theme === "dark" ? "Modo claro" : "Modo oscuro";
  }

  // ---------- Estado de la conexión (punto de color en la cabecera) ----------
  function setStatus(status) {
    if (!statusDot) return;
    const labels = {
      unknown: "Estado de la conexión desconocido",
      checking: "Conectando con el servidor…",
      online: "Conectado al servidor",
      offline: "Sin conexión con el servidor"
    };
    statusDot.dataset.state = status;
    statusDot.title = labels[status] || "";
    if (topbarModel) topbarModel.title = statusDot.title;
  }

  function updateStaticUI() {
    const s = state.settings;
    if (modelLabel) modelLabel.textContent = s.model;
    if (composerModel) composerModel.textContent = s.model;
    if (convSubtitle) convSubtitle.textContent = "Local · " + hostOf(s.apiUrl);
  }

  // ---------- Configuración (carga / guardado) ----------
  async function loadSettings() {
    const values = await Promise.all([
      Storage.getMeta("apiUrl", DEFAULTS.apiUrl),
      Storage.getMeta("apiKey", DEFAULTS.apiKey),
      Storage.getMeta("modelName", DEFAULTS.model),
      Storage.getMeta("systemPrompt", DEFAULTS.systemPrompt),
      Storage.getMeta("temperature", DEFAULTS.temperature),
      Storage.getMeta("maxTokens", DEFAULTS.maxTokens),
      Storage.getMeta("ragMode", DEFAULTS.ragMode)
    ]);
    const temp = Number(values[4]);
    const maxTok = Number(values[5]);
    state.settings = {
      apiUrl: Api.normalizeUrl(values[0] || DEFAULTS.apiUrl),
      apiKey: typeof values[1] === "string" ? values[1] : DEFAULTS.apiKey,
      model: (typeof values[2] === "string" && values[2].trim()) ? values[2].trim() : DEFAULTS.model,
      systemPrompt: typeof values[3] === "string" ? values[3] : DEFAULTS.systemPrompt,
      temperature: Number.isFinite(temp) ? Math.min(1.5, Math.max(0, temp)) : DEFAULTS.temperature,
      maxTokens: Number.isFinite(maxTok) ? Math.min(8192, Math.max(64, Math.round(maxTok))) : DEFAULTS.maxTokens,
      ragMode: ["auto", "rag", "full"].indexOf(values[6]) !== -1 ? values[6] : DEFAULTS.ragMode
    };
    Api.configure({ url: state.settings.apiUrl, apiKey: state.settings.apiKey, model: state.settings.model });
    updateStaticUI();
  }

  async function persistSettings(s) {
    await Promise.all([
      Storage.setMeta("apiUrl", s.apiUrl),
      Storage.setMeta("apiKey", s.apiKey),
      Storage.setMeta("modelName", s.model),
      Storage.setMeta("systemPrompt", s.systemPrompt),
      Storage.setMeta("temperature", s.temperature),
      Storage.setMeta("maxTokens", s.maxTokens),
      Storage.setMeta("ragMode", s.ragMode)
    ]);
  }

  // ---------- Pantalla de bienvenida ----------
  function renderWelcome() {
    chatInner.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "welcome";
    wrap.innerHTML = `<div class="welcome-logo" aria-hidden="true">${UI.icon("logo")}</div>
      <h1>¿En qué puedo ayudarte?</h1>
      <p class="welcome-sub">Tu asistente de IA, ejecutándose en tu dispositivo. Sin nube y sin suscripciones.</p>
      <div class="suggestions">${SUGGESTIONS.map((s, i) => (
        `<button type="button" class="suggestion" data-i="${i}">
          <span class="suggestion-ic">${UI.icon(s.icon)}</span>
          <span class="suggestion-text"><strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.subtitle)}</small></span>
        </button>`
      )).join("")}</div>`;
    wrap.querySelectorAll(".suggestion").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = SUGGESTIONS[Number(btn.dataset.i)];
        if (!s) return;
        userInput.value = s.prompt;
        autoGrowInput();
        updateSendState();
        userInput.focus();
        try { userInput.setSelectionRange(userInput.value.length, userInput.value.length); } catch (_) {}
      });
    });
    chatInner.appendChild(wrap);
  }

  // ---------- Botones de acción de los mensajes ----------
  function actionButton(iconName, label, onClick, extraClass) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "act-btn" + (extraClass ? " " + extraClass : "");
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.dataset.label = label;
    btn.innerHTML = UI.icon(iconName);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick(btn, e);
    });
    return btn;
  }

  function flashButton(btn, ok, label) {
    if (!btn.dataset.orig) btn.dataset.orig = btn.innerHTML;
    clearTimeout(btn._flashTimer);
    btn.innerHTML = UI.icon(ok ? "check" : "x");
    btn.classList.toggle("ok", !!ok);
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn._flashTimer = setTimeout(() => {
      btn.innerHTML = btn.dataset.orig;
      btn.classList.remove("ok");
      const original = btn.dataset.label || "";
      btn.title = original;
      btn.setAttribute("aria-label", original);
    }, 1600);
  }

  // ---------- Mensajes del usuario ----------
  function normalizeUserMessage(m) {
    if (!m || m.role !== "user") return m;
    if (typeof m.text !== "string") {
      // Conversaciones antiguas: el contenido podía incluir el texto de los archivos adjuntos
      let t = typeof m.content === "string" ? m.content : "";
      const marker = t.search(/\n\n\[(Archivo adjunto|Archivo): /);
      if (marker > 0) t = t.slice(0, marker);
      m.text = t;
    }
    if (!Array.isArray(m.attachments)) m.attachments = [];
    return m;
  }

  function createUserMessageEl(m, index) {
    normalizeUserMessage(m);
    const article = document.createElement("article");
    article.className = "message user";
    article.dataset.index = String(index);

    const body = document.createElement("div");
    body.className = "msg-body";
    const bubble = document.createElement("div");
    bubble.className = "bubble";

    if (m.text) {
      const textEl = document.createElement("div");
      textEl.className = "bubble-text";
      textEl.textContent = m.text;
      bubble.appendChild(textEl);
    }
    if (Array.isArray(m.attachments) && m.attachments.length) {
      const files = document.createElement("div");
      files.className = "bubble-files";
      m.attachments.forEach((a) => {
        const chip = document.createElement("span");
        chip.className = "bubble-file";
        chip.title = a.name + (a.rag ? " · se enviaron los fragmentos relevantes (RAG)" : " · se envió el archivo completo");
        chip.innerHTML = UI.icon("file") + "<span></span>" + (a.rag ? '<em class="mini-tag">RAG</em>' : "");
        chip.querySelector("span").textContent = a.name;
        files.appendChild(chip);
      });
      bubble.appendChild(files);
    }
    if (!bubble.childNodes.length) {
      const textEl = document.createElement("div");
      textEl.className = "bubble-text";
      textEl.textContent = m.content || "";
      bubble.appendChild(textEl);
    }
    body.appendChild(bubble);

    const actions = document.createElement("div");
    actions.className = "msg-actions";
    actions.appendChild(actionButton("copy", "Copiar mensaje", async (btn) => {
      // Solo se copia el texto escrito por el usuario, nunca el contenido interno de los adjuntos
      const textToCopy = typeof m.text === "string" ? m.text : (m.content || "");
      const ok = await MarkdownRenderer.copyText(textToCopy);
      flashButton(btn, ok ? true : false, ok ? "Copiado" : "No se pudo copiar");
    }));
    actions.appendChild(actionButton("edit", "Editar mensaje", () => startEditUserMessage(index, article)));
    if (state.currentConv && state.currentConv.messages.length - 1 === index) {
      actions.appendChild(actionButton("refresh", "Regenerar respuesta", () => regenerateFrom(index), "act-regen-user"));
    }
    body.appendChild(actions);
    article.appendChild(body);
    return article;
  }

  // ---------- Lectura en voz alta (TTS del navegador) ----------
  function supportsTTS() {
    return typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined";
  }

  function stopSpeaking() {
    try { if (supportsTTS()) window.speechSynthesis.cancel(); } catch (_) {}
    if (speakingBtn) {
      speakingBtn.classList.remove("speaking");
      speakingBtn = null;
    }
  }

  function speakMessage(text, btn) {
    if (!supportsTTS()) {
      UI.toast("La lectura en voz alta no está disponible en este navegador.", "info");
      return;
    }
    const synth = window.speechSynthesis;
    if (speakingBtn === btn && (synth.speaking || synth.pending)) {
      synth.cancel();
      btn.classList.remove("speaking");
      speakingBtn = null;
      return;
    }
    synth.cancel();
    if (speakingBtn) speakingBtn.classList.remove("speaking");
    const clean = String(text || "")
      .replace(/```[\s\S]*?```/g, " bloque de código ")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[#*_>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4000);
    if (!clean) {
      UI.toast("No hay texto para leer.", "info");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = (navigator.language && /^es/i.test(navigator.language)) ? navigator.language : "es-ES";
    utterance.rate = 1.05;
    btn.classList.add("speaking");
    speakingBtn = btn;
    const reset = () => {
      btn.classList.remove("speaking");
      if (speakingBtn === btn) speakingBtn = null;
    };
    utterance.onend = reset;
    utterance.onerror = reset;
    synth.speak(utterance);
  }

  // ---------- Edición en línea de mensajes del usuario ----------
  function startEditUserMessage(index, article) {
    if (state.isSending || !state.currentConv) return;
    const msg = state.currentConv.messages[index];
    if (!msg || msg.role !== "user") return;
    const body = article.querySelector(".msg-body");
    if (!body || body.querySelector(".edit-box")) return;
    const hasFiles = Array.isArray(msg.attachments) && msg.attachments.length > 0;

    const editor = document.createElement("div");
    editor.className = "edit-box";
    const ta = document.createElement("textarea");
    ta.className = "edit-textarea";
    ta.value = msg.text || "";
    ta.rows = Math.min(12, Math.max(2, ta.value.split("\n").length + 1));
    ta.setAttribute("aria-label", "Editar mensaje");
    const note = document.createElement("div");
    note.className = "edit-note";
    note.textContent = hasFiles
      ? "Los archivos adjuntos se conservarán. La respuesta se volverá a generar."
      : "La respuesta se volverá a generar.";
    const row = document.createElement("div");
    row.className = "edit-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-ghost btn-sm";
    cancelBtn.textContent = "Cancelar";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary btn-sm";
    saveBtn.textContent = "Enviar";
    row.appendChild(cancelBtn);
    row.appendChild(saveBtn);
    editor.appendChild(ta);
    editor.appendChild(note);
    editor.appendChild(row);

    const original = Array.from(body.children);
    original.forEach((el) => el.classList.add("hidden"));
    body.appendChild(editor);
    ta.focus();
    try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_) {}

    const restore = () => {
      editor.remove();
      original.forEach((el) => el.classList.remove("hidden"));
    };
    cancelBtn.addEventListener("click", restore);
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); restore(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveBtn.click(); }
    });
    saveBtn.addEventListener("click", () => applyEdit(index, ta.value));
  }

  async function applyEdit(index, newText) {
    if (state.isSending || !state.currentConv) return;
    const conv = state.currentConv;
    const msg = conv.messages[index];
    if (!msg || msg.role !== "user") return;
    const trimmed = String(newText || "").trim();
    const hasFiles = Array.isArray(msg.attachments) && msg.attachments.length > 0;
    if (!trimmed && !hasFiles) {
      UI.toast("El mensaje no puede estar vacío.", "info");
      return;
    }
    msg.text = trimmed;
    const payload = msg.attachmentPayload || "";
    msg.content = (trimmed || "Analiza el contenido de los archivos adjuntos y responde de forma clara.") + payload;
    conv.messages = conv.messages.slice(0, index + 1);
    try { await Storage.saveConversation(conv); } catch (_) {}
    renderCurrentConversation();
    loadConversations();
    await generateResponse();
  }

  // ---------- Mensajes del asistente ----------
  function setAssistantContent(contentEl, text, highlight) {
    contentEl.innerHTML = MarkdownRenderer.render(text || "");
    MarkdownRenderer.enhance(contentEl, { highlight: highlight !== false });
  }

  function buildAssistantActions(msg, index) {
    const actions = document.createElement("div");
    actions.className = "msg-actions";
    actions.appendChild(actionButton("copy", "Copiar respuesta", async (btn) => {
      const ok = await MarkdownRenderer.copyText(msg.content || "");
      flashButton(btn, ok, ok ? "Copiado" : "No se pudo copiar");
    }));
    if (supportsTTS()) {
      actions.appendChild(actionButton("volume", "Leer en voz alta", (btn) => speakMessage(msg.content || "", btn)));
    }
    actions.appendChild(actionButton("refresh", "Volver a generar", () => regenerateFrom(index)));
    return actions;
  }

  function createAssistantMessageEl(msg, index) {
    const article = document.createElement("article");
    article.className = "message assistant";
    article.dataset.index = String(index);

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = UI.icon("logo");

    const body = document.createElement("div");
    body.className = "msg-body";
    const content = document.createElement("div");
    content.className = "msg-content markdown";
    setAssistantContent(content, msg.content || "", true);
    body.appendChild(content);

    if (msg.stopped) {
      const note = document.createElement("div");
      note.className = "msg-note";
      note.textContent = "Generación detenida por el usuario";
      body.appendChild(note);
    }
    body.appendChild(buildAssistantActions(msg, index));
    article.appendChild(avatar);
    article.appendChild(body);
    return article;
  }

  function removeUserRegenButtons() {
    chatInner.querySelectorAll(".act-regen-user").forEach((b) => b.remove());
  }

  function renderCurrentConversation() {
    chatInner.innerHTML = "";
    stopSpeaking();
    if (!state.currentConv) {
      renderWelcome();
      return;
    }
    const msgs = (state.currentConv.messages || []).filter((m) => m && (m.role === "user" || m.role === "assistant"));
    if (msgs.length === 0) {
      renderWelcome();
      return;
    }
    const frag = document.createDocumentFragment();
    msgs.forEach((m, i) => {
      frag.appendChild(m.role === "user" ? createUserMessageEl(m, i) : createAssistantMessageEl(m, i));
    });
    chatInner.appendChild(frag);
    state.pinnedBottom = true;
    requestAnimationFrame(() => { chatContainer.scrollTop = chatContainer.scrollHeight; });
  }

  // ---------- Conversaciones ----------
  function normalizeConversation(conv) {
    if (!conv) return conv;
    conv.messages = (conv.messages || []).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
    conv.messages.forEach((m) => { if (m.role === "user") normalizeUserMessage(m); });
    if (!conv.title) conv.title = "Nueva conversación";
    return conv;
  }

  function newConversation() {
    const now = Date.now();
    return { id: Storage.uuid(), title: "Nueva conversación", createdAt: now, updatedAt: now, messages: [] };
  }

  function groupLabelFor(ts) {
    const d = new Date(ts || Date.now());
    const now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff <= 0) return "Hoy";
    if (diff === 1) return "Ayer";
    if (diff <= 7) return "7 días anteriores";
    if (diff <= 30) return "30 días anteriores";
    return "Anteriores";
  }

  async function loadConversations() {
    let list;
    try {
      const q = state.searchQuery.trim();
      list = q ? await Storage.searchConversations(q) : await Storage.getAllConversations();
    } catch (err) {
      convList.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "conv-empty";
      empty.innerHTML = UI.icon("alert") + "<p></p>";
      empty.querySelector("p").textContent = "No se pudo cargar el historial.";
      convList.appendChild(empty);
      return;
    }

    convList.innerHTML = "";
    if (!list.length) {
      const q = state.searchQuery.trim();
      const empty = document.createElement("div");
      empty.className = "conv-empty";
      empty.innerHTML = UI.icon(q ? "search" : "message") + "<p></p>";
      empty.querySelector("p").textContent = q
        ? `No se encontraron chats para «${q}».`
        : "Aún no hay conversaciones. Escribe tu primer mensaje para empezar.";
      convList.appendChild(empty);
      return;
    }

    const groups = {};
    list.forEach((c) => {
      const g = groupLabelFor(c.updatedAt || c.createdAt);
      if (!groups[g]) groups[g] = [];
      groups[g].push(c);
    });

    const frag = document.createDocumentFragment();
    GROUPS_ORDER.forEach((label) => {
      const items = groups[label];
      if (!items || !items.length) return;
      const gl = document.createElement("div");
      gl.className = "conv-group-label";
      gl.textContent = label;
      frag.appendChild(gl);
      items.forEach((conv) => {
        const item = document.createElement("div");
        item.className = "conv-item" + (state.currentConv && state.currentConv.id === conv.id ? " active" : "");
        item.dataset.id = conv.id;
        item.tabIndex = 0;
        item.setAttribute("role", "button");
        item.title = conv.title || "Sin título";
        const title = document.createElement("span");
        title.className = "conv-title";
        title.textContent = conv.title || "Sin título";
        const actions = document.createElement("span");
        actions.className = "conv-actions";
        actions.innerHTML =
          `<button type="button" class="conv-act" data-act="rename" title="Renombrar" aria-label="Renombrar">${UI.icon("edit")}</button>` +
          `<button type="button" class="conv-act" data-act="export" title="Exportar en Markdown" aria-label="Exportar en Markdown">${UI.icon("download")}</button>` +
          `<button type="button" class="conv-act" data-act="delete" title="Eliminar" aria-label="Eliminar">${UI.icon("trash")}</button>`;
        item.appendChild(title);
        item.appendChild(actions);
        frag.appendChild(item);
      });
    });
    convList.appendChild(frag);
  }

  // ---------- Barra lateral ----------
  function setSidebarCollapsed(collapsed) {
    document.body.classList.toggle("sidebar-collapsed", !!collapsed);
    try { localStorage.setItem("chatbot-sidebar-collapsed", collapsed ? "1" : "0"); } catch (_) {}
  }

  function openSidebar() {
    if (isMobileView()) {
      document.body.classList.add("sidebar-open");
      sidebarBackdrop.hidden = false;
    } else {
      setSidebarCollapsed(false);
    }
  }

  function closeSidebar() {
    if (isMobileView()) {
      document.body.classList.remove("sidebar-open");
      sidebarBackdrop.hidden = true;
    } else {
      setSidebarCollapsed(true);
    }
  }

  function closeSidebarOnMobile() {
    if (isMobileView()) {
      document.body.classList.remove("sidebar-open");
      sidebarBackdrop.hidden = true;
    }
  }

  function toggleSidebar() {
    if (isMobileView()) {
      if (document.body.classList.contains("sidebar-open")) closeSidebar();
      else openSidebar();
    } else {
      setSidebarCollapsed(!document.body.classList.contains("sidebar-collapsed"));
    }
  }

  // ---------- Detener generación ----------
  async function stopGeneration() {
    if (state.currentAbort) {
      try { state.currentAbort.abort(); } catch (_) {}
    }
  }

  async function stopAndWait() {
    await stopGeneration();
    if (state.generationPromise) {
      try { await state.generationPromise; } catch (_) {}
    }
    if (state.isSending) setSendingUI(false);
  }

  // ---------- Cambiar / crear conversación ----------
  async function startNewConversation(saveCurrent) {
    await stopAndWait();
    const prev = state.currentConv;
    if (saveCurrent !== false && prev && prev.messages.length > 0) {
      try { await Storage.saveConversation(prev); } catch (_) {}
      loadConversations();
    }
    if (prev && prev.messages.length === 0) {
      // Ya existe un chat nuevo vacío: no crear otro
      closeSidebarOnMobile();
      renderCurrentConversation();
      try { userInput.focus(); } catch (_) {}
      return;
    }
    state.currentConv = newConversation();
    state.pinnedBottom = true;
    renderCurrentConversation();
    loadConversations();
    closeSidebarOnMobile();
    try { userInput.focus(); } catch (_) {}
  }

  async function switchConversation(id) {
    if (!id) return;
    if (state.currentConv && state.currentConv.id === id) {
      closeSidebarOnMobile();
      return;
    }
    await stopAndWait();
    let conv = null;
    try { conv = await Storage.getConversation(id); } catch (_) { conv = null; }
    if (!conv) {
      UI.toast("La conversación ya no existe.", "error");
      loadConversations();
      return;
    }
    normalizeConversation(conv);
    state.currentConv = conv;
    state.lastConvId = conv.id;
    Storage.setMeta("lastConvId", conv.id);
    renderCurrentConversation();
    loadConversations();
    closeSidebarOnMobile();
  }

  async function deleteConv(id) {
    let conv = null;
    try { conv = await Storage.getConversation(id); } catch (_) { conv = null; }
    const isCurrent = !!(state.currentConv && state.currentConv.id === id);
    const title = (conv && conv.title) || (isCurrent ? state.currentConv.title : "esta conversación");
    const ok = await UI.confirm({
      title: "Eliminar conversación",
      message: `¿Seguro que quieres eliminar «${title}»? Esta acción no se puede deshacer.`,
      okText: "Eliminar",
      cancelText: "Cancelar",
      danger: true
    });
    if (!ok) return;
    if (isCurrent) await stopAndWait();
    try {
      await Storage.deleteConversation(id);
    } catch (err) {
      UI.toast("No se pudo eliminar la conversación.", "error");
      return;
    }
    if (state.lastConvId === id) {
      state.lastConvId = null;
      Storage.setMeta("lastConvId", null);
    }
    if (isCurrent) {
      state.currentConv = null;
      await startNewConversation(false);
    } else {
      loadConversations();
    }
    UI.toast("Conversación eliminada.", "success");
  }

  async function renameConv(id) {
    let conv = (state.currentConv && state.currentConv.id === id) ? state.currentConv : null;
    if (!conv) {
      try { conv = await Storage.getConversation(id); } catch (_) { conv = null; }
    }
    if (!conv) return;
    const value = await UI.prompt({
      title: "Renombrar conversación",
      message: "Escribe un nuevo título:",
      value: conv.title || "",
      placeholder: "Título de la conversación",
      okText: "Guardar",
      multiline: false
    });
    if (value === null) return;
    const title = value.trim().slice(0, 100);
    if (!title) {
      UI.toast("El título no puede estar vacío.", "info");
      return;
    }
    conv.title = title;
    if (state.currentConv && state.currentConv.id === id) state.currentConv.title = title;
    try {
      await Storage.saveConversation(conv, false);
    } catch (err) {
      UI.toast("No se pudo guardar el título.", "error");
    }
    loadConversations();
  }

  async function deleteAllConversations() {
    let all = [];
    try { all = await Storage.getAllConversations(); } catch (_) {}
    const hasCurrent = !!(state.currentConv && state.currentConv.messages.length > 0);
    if (!all.length && !hasCurrent) {
      UI.toast("No hay conversaciones para borrar.", "info");
      return;
    }
    const ok = await UI.confirm({
      title: "Borrar todas las conversaciones",
      message: `Se eliminarán ${all.length || 1} conversación(es) de forma permanente. Esta acción no se puede deshacer.`,
      okText: "Borrar todo",
      cancelText: "Cancelar",
      danger: true
    });
    if (!ok) return;
    await stopAndWait();
    try {
      await Storage.deleteAll();
    } catch (err) {
      UI.toast("No se pudieron borrar las conversaciones.", "error");
      return;
    }
    state.lastConvId = null;
    Storage.setMeta("lastConvId", null);
    state.currentConv = null;
    await startNewConversation(false);
    UI.toast("Se borraron todas las conversaciones.", "success");
  }

  // ---------- Exportar e importar ----------
  function safeName(s) {
    return String(s || "conversacion")
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "conversacion";
  }

  function dateStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function exportConversationMD(conv) {
    const lines = [
      `# ${conv.title || "Conversación"}`,
      "",
      `> Exportado el ${new Date().toLocaleString()} · Modelo: ${state.settings.model}`,
      ""
    ];
    (conv.messages || []).forEach((m) => {
      if (m.role !== "user" && m.role !== "assistant") return;
      lines.push(m.role === "user" ? "## Usuario" : "## Asistente", "");
      if (m.role === "user") {
        let body = typeof m.text === "string" ? m.text : (m.content || "");
        if (Array.isArray(m.attachments) && m.attachments.length) {
          const files = m.attachments
            .map((a) => `- Archivo adjunto: ${a.name}${a.rag ? " (fragmentos relevantes · RAG)" : ""}`)
            .join("\n");
          body += (body ? "\n\n" : "") + files;
        }
        lines.push(body, "");
      } else {
        lines.push(m.content || "", "");
      }
    });
    downloadBlob(new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" }), `${safeName(conv.title || "conversacion")}.md`);
  }

  async function exportConvMD(id) {
    let conv = null;
    if (state.currentConv && state.currentConv.id === id) conv = state.currentConv;
    else {
      try { conv = await Storage.getConversation(id); } catch (_) { conv = null; }
    }
    if (!conv || !(conv.messages || []).length) {
      UI.toast("No hay nada que exportar.", "info");
      return;
    }
    exportConversationMD(conv);
    UI.toast("Conversación exportada en Markdown.", "success");
  }

  async function exportAllConversations() {
    let all;
    try { all = await Storage.getAllConversations(); } catch (_) { all = null; }
    if (!all) {
      UI.toast("No se pudo leer el historial.", "error");
      return;
    }
    if (!all.length) {
      UI.toast("No hay conversaciones para exportar.", "info");
      return;
    }
    const payload = { app: "chat-local", version: 1, exportedAt: new Date().toISOString(), conversations: all };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
      `chat-local-conversaciones-${dateStamp()}.json`
    );
    UI.toast(`Se exportaron ${all.length} conversación(es).`, "success");
  }

  async function importFromFile(file) {
    try {
      const text = await file.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error("el archivo no es un JSON válido");
      }
      const imported = await Storage.importConversations(data);
      if (!imported.length) {
        UI.toast("No se encontraron conversaciones válidas en el archivo.", "error");
        return;
      }
      await loadConversations();
      UI.toast(`Se importaron ${imported.length} conversación(es).`, "success");
    } catch (err) {
      UI.toast("No se pudo importar: " + (err && err.message ? err.message : "archivo no válido"), "error");
    }
  }

  // ---------- Adjuntos (barra del compositor) ----------
  function renderAttachmentsBar() {
    attachmentsBar.innerHTML = "";
    const total = state.pendingFiles.length + state.processingTokens.length;
    if (total === 0) {
      attachmentsBar.classList.add("hidden");
      updateSendState();
      return;
    }
    attachmentsBar.classList.remove("hidden");

    state.pendingFiles.forEach((f, idx) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      chip.tabIndex = 0;
      chip.setAttribute("role", "button");
      chip.title = "Ver el contenido de " + f.name;
      const info = f.chunked
        ? `${formatBytes(f.fileSize)} · RAG (${f.chunks.length} fragmentos)`
        : formatBytes(f.fileSize);
      chip.innerHTML = `<span class="chip-ic">${UI.icon("file")}</span>` +
        `<span class="chip-main"><strong></strong><small></small></span>` +
        `<button type="button" class="chip-remove" title="Quitar" aria-label="Quitar archivo">${UI.icon("x")}</button>`;
      chip.querySelector("strong").textContent = f.name;
      chip.querySelector("small").textContent = info;
      chip.querySelector(".chip-remove").addEventListener("click", (e) => {
        e.stopPropagation();
        const i = state.pendingFiles.indexOf(f);
        if (i >= 0) state.pendingFiles.splice(i, 1);
        renderAttachmentsBar();
      });
      chip.addEventListener("click", () => openPreview(idx));
      chip.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPreview(idx);
        }
      });
      attachmentsBar.appendChild(chip);
    });

    state.processingTokens.forEach((tok) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip processing";
      chip.innerHTML = `<span class="spinner" aria-hidden="true"></span>` +
        `<span class="chip-main"><strong></strong><small>Procesando…</small></span>`;
      chip.querySelector("strong").textContent = tok.name;
      attachmentsBar.appendChild(chip);
    });
    updateSendState();
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const file of files) {
      const token = { name: file.name || "archivo" };
      state.processingTokens.push(token);
      renderAttachmentsBar();
      // Dejar que el navegador pinte el indicador de "Procesando…"
      await new Promise((r) => setTimeout(r, 20));
      try {
        const processed = await Files.process(file);
        state.pendingFiles.push(processed);
      } catch (err) {
        UI.toast(`No se pudo leer «${token.name}»: ${err && err.message ? err.message : "error desconocido"}`, "error", 5000);
      } finally {
        const i = state.processingTokens.indexOf(token);
        if (i >= 0) state.processingTokens.splice(i, 1);
        renderAttachmentsBar();
      }
    }
    updateSendState();
  }

  function openPreview(idx) {
    const f = state.pendingFiles[idx];
    if (!f) return;
    state.previewIndex = idx;
    previewTitle.textContent = f.name;
    const meta = f.meta || {};
    const typeLabel = meta.type === "pdf" ? "PDF"
      : meta.type === "docx" ? "DOCX"
        : meta.type === "code" ? (meta.language || meta.ext || "Código").toUpperCase()
          : (meta.ext || "Texto").toUpperCase();
    const badges = [
      { text: typeLabel },
      { text: formatBytes(f.fileSize) }
    ];
    if (meta.totalPages) badges.push({ text: `${meta.totalPages} página(s)` });
    if (meta.lines) badges.push({ text: `${meta.lines.toLocaleString("es-ES")} líneas` });
    badges.push({ text: `${f.size.toLocaleString("es-ES")} caracteres` });
    if (f.chunked) badges.push({ text: `RAG · ${f.chunks.length} fragmentos`, cls: "rag" });
    previewMeta.innerHTML = badges
      .map((b) => `<span class="badge ${b.cls || ""}">${escapeHtml(b.text)}</span>`)
      .join("");
    const limit = 30000;
    previewBody.textContent = f.text.length > limit
      ? f.text.slice(0, limit) + `\n\n[… vista previa truncada: se muestran ${limit.toLocaleString("es-ES")} de ${f.size.toLocaleString("es-ES")} caracteres …]`
      : f.text;
    UI.openModal("file-preview-modal");
  }

  // ---------- Construcción del prompt con archivos adjuntos ----------
  function buildUserContent(text, files, mode) {
    if (!files || files.length === 0) return { content: text, attachments: [], payload: "" };
    const perFileBudget = Math.floor(TOTAL_FILES_BUDGET / files.length);
    const topK = Math.max(1, Math.min(6, Math.round(perFileBudget / Files.CHUNK_SIZE)));
    let payload = "";
    const attachments = [];

    files.forEach((f) => {
      const useRag = mode === "rag" || (mode === "auto" && f.chunked);
      let part = "";
      let usedRag = false;
      if (useRag) {
        const index = Files.getIndex(f);
        // Si no hay texto, query vacía: RAG devuelve fragmentos distribuidos del documento
        const relevant = Rag.search(index, text || "", topK);
        part = Rag.combine(relevant, f);
        usedRag = true;
      } else {
        let content = f.text;
        const limit = Math.min(Files.MAX_TEXT_CHARS, Math.max(2000, Math.floor(TOTAL_FILES_BUDGET / files.length) + 2000));
        if (content.length > limit) {
          content = content.slice(0, limit) +
            `\n\n[... archivo truncado: se omitieron ${(f.size - limit).toLocaleString("es-ES")} de ${f.size.toLocaleString("es-ES")} caracteres. Cambia a modo RAG en Configuración para analizarlo completo ...]`;
        }
        const lang = f.meta && f.meta.language ? f.meta.language : "";
        part = `[INICIO DEL ARCHIVO ADJUNTO: ${f.name}${lang ? " (" + lang + ")" : ""}]\n${content}\n[FIN DEL ARCHIVO ADJUNTO: ${f.name}]`;
      }
      payload += `\n\n${part}`;
      attachments.push({ name: f.name, size: f.fileSize || 0, rag: usedRag });
    });

    const instruction = text || "Analiza el contenido de los archivos adjuntos y responde de forma clara.";
    const footer = "\n\n[Usa la información de los archivos adjuntos para responder a la petición. Si lo que se pide no aparece en ellos, indícalo y responde con tu conocimiento general.]";
    return { content: instruction + payload + footer, attachments, payload: payload + footer };
  }

  function makeTitle(text, files) {
    let base = String(text || "").replace(/[#*_`>~|]+/g, " ").replace(/\s+/g, " ").trim();
    if (!base) base = files && files.length ? "Análisis de " + files[0].name : "Nueva conversación";
    if (base.length > 42) {
      base = base.slice(0, 42);
      const sp = base.lastIndexOf(" ");
      if (sp > 24) base = base.slice(0, sp);
      base += "…";
    }
    return base || "Nueva conversación";
  }

  // Mensajes enviados a la API: sistema + historial reciente dentro del presupuesto de contexto
  function buildApiMessages(conv) {
    const out = [];
    const sp = String(state.settings.systemPrompt || "").trim();
    if (sp) out.push({ role: "system", content: sp });
    const msgs = (conv.messages || []).filter((m) =>
      (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length > 0
    );
    const picked = [];
    let total = 0;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const len = msgs[i].content.length;
      if (picked.length > 0 && total + len > MAX_CONTEXT_CHARS) break;
      picked.unshift(msgs[i]);
      total += len;
    }
    while (picked.length && picked[0].role !== "user") picked.shift();
    picked.forEach((m) => out.push({ role: m.role, content: m.content }));
    return out;
  }

  // ---------- Enviar mensaje ----------
  async function sendMessage() {
    if (state.isSending || state.preparing) return;
    if (state.processingTokens.length > 0) {
      UI.toast("Espera a que terminen de procesarse los archivos.", "info");
      return;
    }
    const text = userInput.value.trim();
    const files = state.pendingFiles.slice();
    if (!text && files.length === 0) return;
    if (!state.currentConv) state.currentConv = newConversation();
    const conv = state.currentConv;

    const built = buildUserContent(text, files, state.settings.ragMode);
    const msg = { role: "user", content: built.content, text, attachments: built.attachments };
    if (built.payload) msg.attachmentPayload = built.payload;
    conv.messages.push(msg);
    if (conv.messages.filter((m) => m.role === "user").length === 1) {
      conv.title = makeTitle(text, files);
    }

    state.pendingFiles = [];
    renderAttachmentsBar();
    userInput.value = "";
    autoGrowInput();
    stopSpeaking();

    const welcome = chatInner.querySelector(".welcome");
    if (welcome) welcome.remove();
    removeUserRegenButtons();
    chatInner.appendChild(createUserMessageEl(msg, conv.messages.length - 1));
    state.pinnedBottom = true;
    scrollToBottom(true);

    // Guardar ya el mensaje del usuario para no perderlo si se cierra la app
    state.preparing = true;
    try { await Storage.saveConversation(conv); } catch (_) {}
    state.preparing = false;
    state.lastConvId = conv.id;
    Storage.setMeta("lastConvId", conv.id);
    loadConversations();

    await generateResponse();
  }

  // ---------- Generación de respuestas (streaming) ----------
  function createStreamingPlaceholder() {
    const article = document.createElement("article");
    article.className = "message assistant streaming";
    article.innerHTML = `<div class="msg-avatar" aria-hidden="true">${UI.icon("logo")}</div>
      <div class="msg-body">
        <div class="msg-content markdown"><span class="thinking-dots" role="status" aria-label="Generando respuesta"><span></span><span></span><span></span></span></div>
        <div class="msg-actions"></div>
      </div>`;
    chatInner.appendChild(article);
    state.pinnedBottom = true;
    scrollToBottom(true);
    return article;
  }

  function showGenerationError(botEl, err) {
    const info = Api.describeError(err);
    botEl.classList.remove("streaming");
    botEl.classList.add("has-error");
    const body = botEl.querySelector(".msg-body");
    if (!body) return;
    const host = hostOf(state.settings.apiUrl);
    body.innerHTML = `<div class="error-card" role="alert">
        <div class="error-head">${UI.icon("alert")}<span class="error-title"></span></div>
        <p class="error-msg"></p>
        <ul class="error-tips">
          <li>Comprueba que el servidor local esté encendido y accesible en <code>${escapeHtml(host)}</code>.</li>
          <li>Revisa la URL, el modelo y la clave API en <strong>Configuración</strong>.</li>
          <li>Si abres la app desde el navegador, el servidor debe permitir peticiones CORS.</li>
        </ul>
        <div class="error-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-err="retry">${UI.icon("refresh")}<span>Reintentar</span></button>
          <button type="button" class="btn btn-ghost btn-sm" data-err="settings">${UI.icon("settings")}<span>Abrir configuración</span></button>
        </div>
      </div>`;
    body.querySelector(".error-title").textContent = info.title || "No se pudo obtener la respuesta";
    body.querySelector(".error-msg").textContent = info.message || "Error desconocido.";
    body.querySelector('[data-err="retry"]').addEventListener("click", () => {
      if (state.isSending) return;
      botEl.remove();
      generateResponse();
    });
    body.querySelector('[data-err="settings"]').addEventListener("click", () => openSettingsModal());
    scrollToBottom(false);
  }

  async function generateResponse() {
    if (state.isSending || !state.currentConv) return;
    const conv = state.currentConv;
    const controller = new AbortController();
    state.currentAbort = controller;
    setSendingUI(true);
    setStatus("checking");

    const botEl = createStreamingPlaceholder();
    const contentEl = botEl.querySelector(".msg-content");
    let accumulated = "";
    let renderTimer = null;

    const renderStream = () => {
      renderTimer = null;
      if (!accumulated) return;
      contentEl.innerHTML = MarkdownRenderer.render(accumulated) + '<span class="stream-cursor" aria-hidden="true"></span>';
      MarkdownRenderer.enhance(contentEl, { highlight: false });
      scrollToBottom(false);
    };
    const scheduleRender = () => {
      if (renderTimer) return;
      renderTimer = setTimeout(renderStream, 60);
    };
    const clearRenderTimer = () => {
      if (renderTimer) {
        clearTimeout(renderTimer);
        renderTimer = null;
      }
    };

    const run = async () => {
      try {
        const reply = await Api.chat(
          buildApiMessages(conv),
          { temperature: state.settings.temperature, maxTokens: state.settings.maxTokens },
          (delta, isFull) => {
            accumulated = isFull ? String(delta || "") : accumulated + String(delta || "");
            if (conv === state.currentConv) scheduleRender();
          },
          controller.signal
        );

        clearRenderTimer();
        const finalText = String(reply || accumulated || "").trim();
        if (!finalText) {
          throw new Error("El modelo no devolvió ninguna respuesta. Puede que el contexto sea demasiado largo o que el límite de tokens sea muy bajo.");
        }
        conv.messages.push({ role: "assistant", content: finalText });
        if (conv === state.currentConv) {
          removeUserRegenButtons();
          botEl.replaceWith(createAssistantMessageEl(conv.messages[conv.messages.length - 1], conv.messages.length - 1));
        }
        setStatus("online");
        try { await Storage.saveConversation(conv); } catch (_) {}
        state.lastConvId = conv.id;
        Storage.setMeta("lastConvId", conv.id);
        if (conv === state.currentConv) {
          loadConversations();
          state.pinnedBottom = true;
          scrollToBottom(true);
        }
      } catch (err) {
        clearRenderTimer();
        if (err && err.name === "AbortError") {
          const partial = accumulated.trim();
          if (partial) {
            setStatus("online");
            conv.messages.push({ role: "assistant", content: partial, stopped: true });
            if (conv === state.currentConv) {
              removeUserRegenButtons();
              botEl.replaceWith(createAssistantMessageEl(conv.messages[conv.messages.length - 1], conv.messages.length - 1));
            }
            try { await Storage.saveConversation(conv); } catch (_) {}
            if (conv === state.currentConv) loadConversations();
          } else {
            // Detenida antes de recibir texto: el estado de la conexión queda pendiente
            if (statusDot && statusDot.dataset.state === "checking") setStatus("unknown");
            if (conv === state.currentConv) {
              botEl.remove();
              renderCurrentConversation();
            }
          }
        } else {
          const rawMsg = String(err && err.message ? err.message : (err || ""));
          const isNetwork = !(err && err.status) && ((err && err.name === "TypeError") ||
            /Failed to fetch|NetworkError|Load failed|Network request failed|fetch failed/i.test(rawMsg));
          setStatus(isNetwork ? "offline" : "online");
          if (conv === state.currentConv) showGenerationError(botEl, err);
        }
      }
    };

    const p = run();
    state.generationPromise = p;
    try {
      await p;
    } finally {
      if (state.generationPromise === p) state.generationPromise = null;
      if (state.currentAbort === controller) state.currentAbort = null;
      setSendingUI(false);
      scrollToBottom(false);
    }
  }

  async function regenerateFrom(index) {
    if (state.isSending || !state.currentConv) return;
    const conv = state.currentConv;
    const msgs = conv.messages;
    const msg = msgs[index];
    if (!msg) return;
    if (msg.role === "assistant") {
      conv.messages = msgs.slice(0, index);
      while (conv.messages.length && conv.messages[conv.messages.length - 1].role !== "user") conv.messages.pop();
    } else if (msg.role === "user") {
      conv.messages = msgs.slice(0, index + 1);
    } else {
      return;
    }
    if (!conv.messages.length) return;
    stopSpeaking();
    try { await Storage.saveConversation(conv); } catch (_) {}
    renderCurrentConversation();
    loadConversations();
    await generateResponse();
  }

  // ---------- Modal de configuración ----------
  function updateRagDesc() {
    ragModeDesc.textContent = RAG_DESC[setRagMode.value] || RAG_DESC.auto;
  }

  function setTestResult(html) {
    testConnResult.innerHTML = html || "";
  }

  function fillSettingsForm(s) {
    setApiUrl.value = s.apiUrl || "";
    setModel.value = s.model || "";
    setApiKey.value = s.apiKey || "";
    setSystemPrompt.value = s.systemPrompt || "";
    setTemperature.value = String(s.temperature);
    tempValue.textContent = String(Number(s.temperature));
    setMaxTokens.value = String(s.maxTokens);
    setRagMode.value = s.ragMode || "auto";
    updateRagDesc();
    setTestResult("");
  }

  function readSettingsForm() {
    const rawUrl = setApiUrl.value.trim();
    if (!rawUrl) return { error: "Escribe la URL de la API." };
    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") throw new Error("protocolo");
    } catch (_) {
      return { error: "La URL de la API no es válida. Debe empezar por http:// o https://", focus: "url" };
    }
    const model = setModel.value.trim();
    if (!model) return { error: "Escribe el nombre del modelo.", focus: "model" };
    let temp = parseFloat(setTemperature.value);
    if (!Number.isFinite(temp)) temp = DEFAULTS.temperature;
    temp = Math.min(1.5, Math.max(0, temp));
    let maxTokens = parseInt(setMaxTokens.value, 10);
    if (!Number.isFinite(maxTokens)) maxTokens = DEFAULTS.maxTokens;
    maxTokens = Math.min(8192, Math.max(64, maxTokens));
    const ragMode = ["auto", "rag", "full"].indexOf(setRagMode.value) !== -1 ? setRagMode.value : "auto";
    return {
      settings: {
        apiUrl: Api.normalizeUrl(rawUrl),
        apiKey: setApiKey.value.trim(),
        model,
        systemPrompt: setSystemPrompt.value.trim() || DEFAULTS.systemPrompt,
        temperature: temp,
        maxTokens,
        ragMode
      }
    };
  }

  function openSettingsModal() {
    closeSidebarOnMobile();
    fillSettingsForm(state.settings);
    UI.openModal("settings-modal");
  }

  async function runConnectionTest() {
    const rawUrl = setApiUrl.value.trim();
    if (!rawUrl) {
      setTestResult('<span class="test-dot bad"></span><span>Escribe primero la URL de la API.</span>');
      return;
    }
    setTestResult('<span class="spinner" aria-hidden="true"></span><span>Probando conexión…</span>');
    testConnBtn.disabled = true;
    try {
      const url = Api.normalizeUrl(rawUrl);
      const res = await Api.testConnection({
        url,
        apiKey: setApiKey.value.trim(),
        model: setModel.value.trim()
      });
      if (res.ok) {
        const dot = res.modelFound === false ? "bad" : (res.warning ? "warn" : "ok");
        let html = `<span class="test-dot ${dot}"></span><span>Conectado · ${res.latency} ms</span>`;
        if (res.models && res.models.length) {
          html += `<span>· ${res.models.length} modelo(s)</span>`;
          if (res.modelFound === false) {
            const alt = res.models[0];
            html += `<span>· El servidor anuncia «${escapeHtml(alt)}»</span>` +
              `<button type="button" class="link-btn" data-use-model="${escapeHtml(alt)}">Usar este modelo</button>`;
          }
        }
        if (res.warning) html += `<span>· ${escapeHtml(res.warning)}</span>`;
        setTestResult(html);
        const useBtn = testConnResult.querySelector("[data-use-model]");
        if (useBtn) {
          useBtn.addEventListener("click", () => {
            const chosen = useBtn.getAttribute("data-use-model") || "";
            setModel.value = chosen;
            setTestResult(`<span class="test-dot ok"></span><span>Modelo cambiado a «${escapeHtml(chosen)}». Pulsa «Guardar cambios».</span>`);
          });
        }
        if (state.settings.apiUrl === url) setStatus("online");
      } else {
        setTestResult(`<span class="test-dot bad"></span><span>${escapeHtml(res.error || "No se pudo conectar.")}</span>`);
        if (state.settings.apiUrl === Api.normalizeUrl(rawUrl)) setStatus("offline");
      }
    } catch (err) {
      setTestResult(`<span class="test-dot bad"></span><span>${escapeHtml("Error inesperado: " + (err && err.message ? err.message : err))}</span>`);
    } finally {
      testConnBtn.disabled = false;
    }
  }

  async function saveSettingsFromForm() {
    const parsed = readSettingsForm();
    if (parsed.error) {
      UI.toast(parsed.error, "error");
      try { (parsed.focus === "model" ? setModel : setApiUrl).focus(); } catch (_) {}
      return;
    }
    state.settings = parsed.settings;
    Api.configure({ url: state.settings.apiUrl, apiKey: state.settings.apiKey, model: state.settings.model });
    updateStaticUI();
    try { await persistSettings(state.settings); } catch (_) {}
    UI.closeModal("settings-modal");
    UI.toast("Configuración guardada.", "success");
    checkConnection(true);
  }

  function resetSettingsForm() {
    fillSettingsForm(Object.assign({}, DEFAULTS));
    UI.toast("Valores por defecto cargados. Pulsa «Guardar cambios» para aplicarlos.", "info");
  }

  async function checkConnection(silent) {
    setStatus("checking");
    let res;
    try {
      res = await Api.testConnection();
    } catch (err) {
      res = { ok: false, error: "No se pudo comprobar la conexión." };
    }
    setStatus(res.ok ? "online" : "offline");
    if (!silent && !res.ok) UI.toast(res.error || "No se pudo conectar con el servidor.", "error");
    return res;
  }

  // ---------- Arrastrar y soltar archivos ----------
  let dragDepth = 0;

  function hasFiles(e) {
    const dt = e.dataTransfer;
    if (!dt || !dt.types) return false;
    for (let i = 0; i < dt.types.length; i++) {
      if (dt.types[i] === "Files") return true;
    }
    return false;
  }

  function hideDropOverlay() {
    dragDepth = 0;
    dropOverlay.hidden = true;
    composer.classList.remove("dragging");
  }

  // ---------- Guardado silencioso ----------
  function saveCurrentSilently() {
    if (state.currentConv && state.currentConv.messages.length > 0) {
      try { Storage.saveConversation(state.currentConv); } catch (_) {}
    }
  }

  // ---------- Eventos ----------
  function bindEvents() {
    // Barra lateral
    newChatBtn.addEventListener("click", () => { startNewConversation(true); });
    sidebarToggle.addEventListener("click", toggleSidebar);
    sidebarCloseBtn.addEventListener("click", closeSidebarOnMobile);
    sidebarBackdrop.addEventListener("click", closeSidebarOnMobile);

    // Lista de conversaciones (delegación de eventos)
    convList.addEventListener("click", (e) => {
      const item = e.target.closest(".conv-item");
      if (!item) return;
      const id = item.dataset.id;
      const actBtn = e.target.closest("button[data-act]");
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === "delete") deleteConv(id);
        else if (act === "rename") renameConv(id);
        else if (act === "export") exportConvMD(id);
        return;
      }
      switchConversation(id);
    });
    convList.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target.closest("button")) return;
      const item = e.target.closest(".conv-item");
      if (!item) return;
      e.preventDefault();
      switchConversation(item.dataset.id);
    });

    // Buscador
    searchConv.addEventListener("input", () => {
      state.searchQuery = searchConv.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => { loadConversations(); }, 120);
    });
    searchConv.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (searchConv.value) {
        searchConv.value = "";
        state.searchQuery = "";
        loadConversations();
      } else {
        searchConv.blur();
      }
    });

    // Compositor
    userInput.addEventListener("input", () => {
      autoGrowInput();
      updateSendState();
    });
    userInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !isCoarsePointer()) {
        e.preventDefault();
        sendMessage();
      }
    });
    sendBtn.addEventListener("click", sendMessage);
    stopBtn.addEventListener("click", () => { stopGeneration(); });

    // Adjuntos
    attachBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const files = Array.from(fileInput.files || []);
      fileInput.value = "";
      handleFiles(files);
      if (state.isSending && files.length) UI.toast("Los archivos se adjuntarán en tu próximo mensaje.", "info");
    });

    // Vista previa de archivo
    previewCopy.addEventListener("click", async () => {
      const f = state.pendingFiles[state.previewIndex];
      if (!f) return;
      const ok = await MarkdownRenderer.copyText(f.text);
      UI.toast(ok ? "Texto copiado al portapapeles." : "No se pudo copiar el texto.", ok ? "success" : "error");
    });
    previewRemove.addEventListener("click", () => {
      const idx = state.previewIndex;
      const f = state.pendingFiles[idx];
      if (!f) return;
      state.pendingFiles.splice(idx, 1);
      state.previewIndex = -1;
      UI.closeModal("file-preview-modal");
      renderAttachmentsBar();
      UI.toast(`Se quitó «${f.name}».`, "info");
    });

    // Cerrar modales con [data-close]
    document.querySelectorAll("[data-close]").forEach((el) => {
      el.addEventListener("click", () => UI.closeModal(el.getAttribute("data-close")));
    });

    // Exportar / importar / borrar todo
    exportCurrentBtn.addEventListener("click", () => {
      if (!state.currentConv || !state.currentConv.messages.length) {
        UI.toast("No hay nada que exportar en esta conversación.", "info");
        return;
      }
      exportConvMD(state.currentConv.id);
    });
    exportAllBtn.addEventListener("click", exportAllConversations);
    importBtn.addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      const file = importInput.files && importInput.files[0];
      importInput.value = "";
      if (file) importFromFile(file);
    });
    deleteAllBtn.addEventListener("click", deleteAllConversations);

    // Tema y configuración
    themeToggle.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    settingsToggle.addEventListener("click", openSettingsModal);
    setTemperature.addEventListener("input", () => {
      tempValue.textContent = String(Number(setTemperature.value));
    });
    setRagMode.addEventListener("change", updateRagDesc);
    testConnBtn.addEventListener("click", runConnectionTest);
    settingsSaveBtn.addEventListener("click", saveSettingsFromForm);
    settingsResetBtn.addEventListener("click", resetSettingsForm);

    // Scroll del chat: seguir el streaming solo si el usuario está abajo
    chatContainer.addEventListener("scroll", () => {
      state.pinnedBottom = isNearBottom();
    }, { passive: true });

    // Arrastrar y soltar archivos
    window.addEventListener("dragenter", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      dropOverlay.hidden = false;
      composer.classList.add("dragging");
    });
    window.addEventListener("dragover", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    });
    window.addEventListener("dragleave", (e) => {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) hideDropOverlay();
    });
    window.addEventListener("drop", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      hideDropOverlay();
      const files = e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files : null;
      if (files && files.length) {
        handleFiles(files);
        if (state.isSending) UI.toast("Los archivos se adjuntarán en tu próximo mensaje.", "info");
      }
    });

    // Escape: cerrar barra lateral en móvil o detener generación
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (isMobileView() && document.body.classList.contains("sidebar-open")) {
        closeSidebarOnMobile();
        return;
      }
      if (state.isSending) {
        stopGeneration();
        UI.toast("Generación detenida.", "info", 1800);
      }
    });

    // Redimensionar: limpiar estado móvil al pasar a escritorio
    window.addEventListener("resize", () => {
      if (!isMobileView()) {
        document.body.classList.remove("sidebar-open");
        sidebarBackdrop.hidden = true;
      }
    });

    // Guardar al ocultar o cerrar la página
    window.addEventListener("pagehide", saveCurrentSilently);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveCurrentSilently();
    });
  }

  // ---------- Inicio ----------
  async function init() {
    UI.hydrateIcons();
    bindEvents();
    applyTheme(state.theme);
    try {
      if (localStorage.getItem("chatbot-sidebar-collapsed") === "1") {
        document.body.classList.add("sidebar-collapsed");
      }
    } catch (_) {}

    try {
      await loadSettings();
    } catch (err) {
      console.error(err);
      state.settings = Object.assign({}, DEFAULTS);
      Api.configure({ url: state.settings.apiUrl, apiKey: state.settings.apiKey, model: state.settings.model });
      updateStaticUI();
      UI.toast("No se pudo cargar la configuración; se usarán los valores por defecto.", "error");
    }

    autoGrowInput();
    updateSendState();

    // Restaurar la última conversación abierta (si existe)
    let restored = null;
    try {
      const lastId = await Storage.getMeta("lastConvId", null);
      if (lastId) {
        const conv = await Storage.getConversation(lastId);
        if (conv) restored = normalizeConversation(conv);
      }
    } catch (_) {}
    state.currentConv = restored || newConversation();
    if (restored) state.lastConvId = restored.id;

    renderCurrentConversation();
    try { await loadConversations(); } catch (_) {}
    checkConnection(true);
    if (!isMobileView()) {
      try { userInput.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  init().catch((err) => {
    console.error(err);
    try {
      UI.toast("Error al iniciar la aplicación: " + (err && err.message ? err.message : err), "error", 6000);
    } catch (_) {}
  });
})();
