// Cliente para servidores locales compatibles con la API de OpenAI (MNN, llama.cpp, Ollama…)
// - Streaming SSE con lectura robusta (comentarios keep-alive, saltos CRLF, [DONE])
// - Respuesta JSON sin streaming como alternativa
// - Configuración dinámica (URL, clave y modelo) y prueba de conexión
window.Api = (function () {
  "use strict";

  const DEFAULTS = {
    url: "http://127.0.0.1:8082/v1/chat/completions",
    apiKey: "gGPWXfOjrCKBlne1",
    model: "Qwen2.5-Coder-1.5B-Instruct-MNN"
  };

  const config = { url: DEFAULTS.url, apiKey: DEFAULTS.apiKey, model: DEFAULTS.model };
  let streamSupported = null; // null = desconocido, true = sí, false = no

  class HttpError extends Error {
    constructor(message, status, body) {
      super(message);
      this.name = "HttpError";
      this.status = status;
      this.body = body || "";
    }
  }

  // ---------- Configuración ----------
  function normalizeUrl(u) {
    let url = String(u == null ? "" : u).trim();
    if (!url) return DEFAULTS.url;
    url = url.replace(/\/+$/, "");
    if (/\/chat\/completions$/i.test(url)) return url;
    if (/\/v1$/i.test(url)) return url + "/chat/completions";
    try {
      const parsed = new URL(url);
      if (parsed.pathname === "/" || parsed.pathname === "" || parsed.pathname === "/v1/") {
        return url + (parsed.pathname === "/v1/" ? "chat/completions" : "/v1/chat/completions");
      }
    } catch (_) {}
    return url;
  }

  function baseOf(url) {
    return normalizeUrl(url).replace(/\/chat\/completions$/i, "");
  }

  function modelsUrlOf(url) {
    return baseOf(url) + "/models";
  }

  function configure(next) {
    if (!next) return getConfig();
    const url = next.url || next.apiUrl;
    if (url) config.url = normalizeUrl(url);
    if (typeof next.apiKey === "string") config.apiKey = next.apiKey.trim();
    const model = next.model || next.modelName;
    if (model && String(model).trim()) config.model = String(model).trim();
    return getConfig();
  }

  function getConfig() {
    return { url: config.url, apiKey: config.apiKey, model: config.model };
  }

  function authHeaders(apiKey) {
    const h = { "Content-Type": "application/json" };
    if (apiKey) h.Authorization = "Bearer " + apiKey;
    return h;
  }

  // ---------- Utilidades ----------
  function extractReply(data) {
    if (!data) return "";
    if (typeof data === "string") return data;
    const choice = data.choices && data.choices[0];
    if (!choice) return "";
    if (choice.message && typeof choice.message.content === "string") return choice.message.content;
    if (typeof choice.text === "string") return choice.text;
    if (choice.delta && typeof choice.delta.content === "string") return choice.delta.content;
    return "";
  }

  async function httpError(res) {
    let body = "";
    try { body = await res.text(); } catch (_) {}
    body = String(body || "").trim();
    if (body.length > 400) body = body.slice(0, 400) + "…";
    return new HttpError(`HTTP ${res.status}: ${body || res.statusText || "Error"}`, res.status, body);
  }

  // ---------- Streaming ----------
  async function streamChat(body, onDelta, signal) {
    const res = await fetch(config.url, {
      method: "POST",
      headers: authHeaders(config.apiKey),
      body: JSON.stringify(Object.assign({}, body, { stream: true })),
      signal
    });
    if (!res.ok) throw await httpError(res);

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/event-stream") || !res.body) {
      // El servidor ignoró stream:true y devolvió JSON
      let data = null;
      try { data = await res.json(); } catch (_) {}
      const reply = extractReply(data);
      if (reply) onDelta(reply, true);
      return { text: reply, sawData: !!reply, notStreamed: true };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let full = "";
    let sawData = false;

    const handleLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line || line.startsWith(":")) return; // keep-alive u otro comentario SSE
      if (!line.startsWith("data:")) return;
      const payload = line.slice(5).trim();
      if (!payload) return;
      if (payload === "[DONE]") { sawData = true; return; }
      let json;
      try {
        json = JSON.parse(payload);
      } catch (_) {
        return; // línea incompleta o no JSON: se ignora
      }
      if (json && json.error) {
        const msg = typeof json.error === "string" ? json.error : (json.error.message || JSON.stringify(json.error));
        throw new Error("El servidor devolvió un error: " + msg);
      }
      const choice = json && json.choices && json.choices[0];
      if (!choice) return;
      const delta = (choice.delta && typeof choice.delta.content === "string")
        ? choice.delta.content
        : (choice.message && typeof choice.message.content === "string")
          ? choice.message.content
          : (typeof choice.text === "string" ? choice.text : "");
      sawData = true;
      if (delta) {
        full += delta;
        onDelta(delta, false);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        handleLine(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleLine(buffer);

    return { text: full, sawData, notStreamed: false };
  }

  // ---------- Sin streaming (respaldo) ----------
  async function nonStreamChat(body, signal) {
    const res = await fetch(config.url, {
      method: "POST",
      headers: authHeaders(config.apiKey),
      body: JSON.stringify(Object.assign({}, body, { stream: false })),
      signal
    });
    if (!res.ok) throw await httpError(res);
    const data = await res.json();
    return extractReply(data);
  }

  // ---------- API principal ----------
  async function chat(messages, opts, onToken, signal) {
    const o = opts || {};
    const tokenCb = typeof onToken === "function" ? onToken : function () {};
    const body = {
      model: config.model,
      messages,
      temperature: typeof o.temperature === "number" ? o.temperature : 0.7,
      max_tokens: typeof o.maxTokens === "number" ? o.maxTokens : 1024
    };

    if (streamSupported !== false) {
      const r = await streamChat(body, tokenCb, signal);
      if (r.notStreamed) {
        streamSupported = false;
        return r.text;
      }
      if (r.sawData || r.text) {
        streamSupported = true;
        return r.text;
      }
      // El servidor aceptó SSE pero no envió nada: reintentar sin streaming
      streamSupported = false;
    }

    const reply = await nonStreamChat(body, signal);
    tokenCb(reply, true);
    return reply;
  }

  // ---------- Prueba de conexión ----------
  async function testConnection(override) {
    const o = override || {};
    const url = normalizeUrl(o.url || o.apiUrl || config.url);
    const apiKey = typeof o.apiKey === "string" ? o.apiKey : config.apiKey;
    const model = (o.model || o.modelName || config.model || "").trim();
    const now = () => ((window.performance && performance.now) ? performance.now() : Date.now());
    const t0 = now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 5000);

    let res;
    try {
      res = await fetch(modelsUrlOf(url), { method: "GET", headers: authHeaders(apiKey), signal: ctrl.signal });
    } catch (err) {
      clearTimeout(timer);
      const latency = Math.round(now() - t0);
      if (err && err.name === "AbortError") {
        return { ok: false, latency, error: "Tiempo de espera agotado (5 s): el servidor no respondió." };
      }
      return {
        ok: false, latency,
        error: `No se pudo conectar con ${baseOf(url)}. Comprueba que el servidor esté encendido y que la URL sea correcta.`
      };
    }

    let data = null;
    try { data = await res.json(); } catch (_) {}
    clearTimeout(timer);
    const latency = Math.round(now() - t0);

    const models = [];
    if (data) {
      const arr = Array.isArray(data) ? data
        : Array.isArray(data.data) ? data.data
          : Array.isArray(data.models) ? data.models : [];
      arr.forEach((m) => {
        const id = typeof m === "string" ? m : (m && (m.id || m.name || m.model));
        if (id) models.push(String(id));
      });
    }

    if (res.ok) {
      return {
        ok: true, latency, models,
        modelFound: models.length === 0 ? true : models.includes(model),
        warning: models.length === 0 ? "El servidor respondió, pero no devolvió la lista de modelos." : ""
      };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, latency, error: `El servidor rechazó la clave API (HTTP ${res.status}).` };
    }
    // El servidor está accesible aunque /models no exista (p. ej. solo implementa /chat/completions)
    return {
      ok: true, latency, models, modelFound: true,
      warning: `El servidor respondió HTTP ${res.status} en /models, pero está accesible.`
    };
  }

  // ---------- Mensajes de error amigables ----------
  function describeError(err) {
    if (!err) return { title: "Error desconocido", message: "Ocurrió un error inesperado." };
    const raw = String(err.message || err);
    if (err.name === "AbortError") {
      return { title: "Solicitud cancelada", message: "La operación tardó demasiado o se canceló." };
    }
    const status = err.status;
    if (status) {
      const detail = String(err.body || "").replace(/\s+/g, " ").trim();
      if (status === 401 || status === 403) {
        return { title: `Error de autenticación (HTTP ${status})`, message: "El servidor rechazó la clave API. Revísala en Configuración." };
      }
      if (status === 404) {
        return { title: "Endpoint no encontrado (HTTP 404)", message: "La URL de la API no es correcta. Debería terminar en /v1/chat/completions." };
      }
      if (status === 400 || status === 413 || status === 422) {
        return { title: `Solicitud rechazada (HTTP ${status})`, message: detail ? `El servidor rechazó la solicitud: ${detail}` : "El servidor rechazó la solicitud. Prueba a reducir el contexto o los adjuntos." };
      }
      if (status >= 500) {
        return { title: `Error del servidor (HTTP ${status})`, message: detail ? `El servidor falló al procesar la solicitud: ${detail}` : "El servidor local falló al procesar la solicitud." };
      }
      return { title: `Error HTTP ${status}`, message: detail || raw };
    }
    if (err.name === "TypeError" || /Failed to fetch|NetworkError|Load failed|Network request failed|fetch failed/i.test(raw)) {
      return {
        title: "No se pudo conectar con el servidor",
        message: "No hubo respuesta en la dirección configurada. Comprueba que el servidor local esté encendido y que la URL sea correcta."
      };
    }
    return { title: "No se pudo obtener la respuesta", message: raw };
  }

  return {
    DEFAULTS,
    configure,
    getConfig,
    normalizeUrl,
    baseOf,
    modelsUrlOf,
    chat,
    testConnection,
    describeError
  };
})();
