// Persistencia local con IndexedDB: conversaciones y configuración (meta)
window.Storage = (function () {
  "use strict";

  const DB_NAME = "chatbot-mnn";
  const DB_VERSION = 1;
  const STORE_CONV = "conversations";
  const STORE_META = "meta";
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB no está disponible en este navegador"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_CONV)) {
          const s = db.createObjectStore(STORE_CONV, { keyPath: "id" });
          s.createIndex("updatedAt", "updatedAt");
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("No se pudo abrir la base de datos"));
      req.onblocked = () => reject(new Error("La base de datos está bloqueada por otra pestaña"));
    });
    return dbPromise;
  }

  function tx(store, mode) {
    return open().then((db) => db.transaction(store, mode).objectStore(store));
  }

  function uuid() {
    return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9);
  }

  function sanitizeAttachments(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((a) => a && typeof a.name === "string")
      .map((a) => ({
        name: a.name.slice(0, 200),
        size: Number.isFinite(a.size) ? a.size : 0,
        rag: !!a.rag
      }));
  }

  // Deja solo mensajes válidos (usuario/asistente) y conserva metadatos de adjuntos
  function sanitizeMessages(messages) {
    if (!Array.isArray(messages)) return [];
    const out = [];
    messages.forEach((m) => {
      if (!m || (m.role !== "user" && m.role !== "assistant")) return;
      if (typeof m.content !== "string") return;
      if (m.role === "user") {
        const msg = { role: "user", content: m.content };
        if (typeof m.text === "string") msg.text = m.text;
        const atts = sanitizeAttachments(m.attachments);
        if (atts.length) msg.attachments = atts;
        if (typeof m.attachmentPayload === "string" && m.attachmentPayload) msg.attachmentPayload = m.attachmentPayload;
        out.push(msg);
      } else {
        const msg = { role: "assistant", content: m.content };
        if (m.stopped) msg.stopped = true;
        out.push(msg);
      }
    });
    return out;
  }

  function sanitizeConversation(conv) {
    if (!conv || typeof conv !== "object") return null;
    const now = Date.now();
    const messages = sanitizeMessages(conv.messages);
    if (!messages.length) return null;
    return {
      id: typeof conv.id === "string" && conv.id ? conv.id : uuid(),
      title: typeof conv.title === "string" && conv.title.trim() ? conv.title.trim().slice(0, 120) : "Nueva conversación",
      createdAt: Number.isFinite(conv.createdAt) ? conv.createdAt : now,
      updatedAt: Number.isFinite(conv.updatedAt) ? conv.updatedAt : now,
      messages
    };
  }

  async function getAllConversations() {
    const store = await tx(STORE_CONV, "readonly");
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getConversation(id) {
    if (!id) return null;
    const store = await tx(STORE_CONV, "readonly");
    return new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  // Guarda la conversación. touch=false conserva updatedAt (p. ej. al renombrar)
  async function saveConversation(conv, touch) {
    if (!conv) return conv;
    if (touch !== false) conv.updatedAt = Date.now();
    // Nunca guardamos mensajes de sistema: se inyectan al enviar
    if (Array.isArray(conv.messages)) {
      conv.messages = conv.messages.filter((m) => m && (m.role === "user" || m.role === "assistant"));
    }
    const store = await tx(STORE_CONV, "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(conv);
      req.onsuccess = () => resolve(conv);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteConversation(id) {
    const store = await tx(STORE_CONV, "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteAll() {
    const store = await tx(STORE_CONV, "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function getMeta(key, fallback) {
    const fb = fallback === undefined ? null : fallback;
    try {
      const store = await tx(STORE_META, "readonly");
      return await new Promise((resolve) => {
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result && req.result.value !== undefined ? req.result.value : fb);
        req.onerror = () => resolve(fb);
      });
    } catch (_) {
      return fb;
    }
  }

  async function setMeta(key, value) {
    try {
      const store = await tx(STORE_META, "readwrite");
      return await new Promise((resolve) => {
        const req = store.put({ key, value });
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    } catch (_) {
      // Sin IndexedDB disponible: se ignora silenciosamente
    }
  }

  function normalizeSearch(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  // Búsqueda por título y contenido, ignorando mayúsculas y acentos
  async function searchConversations(query) {
    const q = normalizeSearch(query).trim();
    const all = await getAllConversations();
    if (!q) return all;
    const terms = q.split(/\s+/).filter(Boolean);
    return all.filter((c) => {
      const haystack = normalizeSearch(
        (c.title || "") + "\n" + (c.messages || []).map((m) => m.content || "").join("\n")
      );
      return terms.every((t) => haystack.includes(t));
    });
  }

  // Importa conversaciones desde JSON (objeto, array o { conversations: [...] })
  async function importConversations(data) {
    let list;
    if (Array.isArray(data)) list = data;
    else if (data && Array.isArray(data.conversations)) list = data.conversations;
    else if (data && typeof data === "object") list = [data];
    else list = [];

    const imported = [];
    for (const item of list) {
      const conv = sanitizeConversation(item);
      if (!conv) continue;
      const existing = await getConversation(conv.id);
      if (existing) conv.id = uuid();
      const store = await tx(STORE_CONV, "readwrite");
      await new Promise((resolve, reject) => {
        const req = store.put(conv);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      imported.push(conv);
    }
    return imported;
  }

  return {
    getAllConversations,
    getConversation,
    saveConversation,
    deleteConversation,
    deleteAll,
    getMeta,
    setMeta,
    uuid,
    searchConversations,
    importConversations,
    normalizeSearch
  };
})();
