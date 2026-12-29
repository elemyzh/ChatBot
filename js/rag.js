// RAG ligero 100 % local: búsqueda léxica TF-IDF sobre fragmentos de archivos
// - Ignora acentos y mayúsculas
// - Coincidencia exacta y parcial por prefijo (plurales, derivaciones)
// - Similitud coseno normalizada por longitud del fragmento
// - Si no hay coincidencias (p. ej. "resume este documento"), devuelve fragmentos distribuidos
window.Rag = (function () {
  "use strict";

  const STOPWORDS = new Set([
    // Español
    "el", "la", "los", "las", "de", "del", "al", "a", "y", "o", "u", "un", "una", "unos", "unas",
    "en", "con", "por", "para", "que", "es", "son", "fue", "ser", "estar", "esta", "este", "esto",
    "estos", "estas", "ese", "esa", "esos", "esas", "como", "cual", "cuales", "cuando", "donde",
    "muy", "mas", "pero", "sus", "se", "su", "lo", "le", "les", "me", "mi", "mis", "tu", "tus",
    "te", "yo", "nos", "nosotros", "ellos", "ellas", "sin", "sobre", "entre", "hasta", "desde",
    "tambien", "solo", "todo", "toda", "todos", "todas", "hay", "han", "ha", "fue", "era", "son",
    // Inglés
    "the", "and", "or", "an", "of", "to", "in", "on", "for", "is", "are", "was", "were",
    "it", "its", "this", "that", "with", "from", "as", "by", "be", "been", "have", "has", "at",
    "we", "you", "they", "their", "our", "your", "about", "into", "than", "then", "there", "which"
  ]);

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function tokenize(text) {
    if (!text) return [];
    const words = normalize(text).match(/[a-z0-9_]+/g) || [];
    return words.filter((t) => t.length > 2 && !STOPWORDS.has(t));
  }

  // Coincidencia parcial: una palabra es prefijo de otra con suficiente raíz común
  function prefixMatch(a, b) {
    if (a === b) return true;
    const minLen = Math.min(a.length, b.length);
    if (minLen < 4) return false;
    const needed = Math.max(4, Math.ceil(minLen * 0.7));
    if (needed > minLen) return false;
    return a.slice(0, needed) === b.slice(0, needed);
  }

  function buildIndex(chunks) {
    const list = Array.isArray(chunks) ? chunks : [];
    const N = list.length;
    const df = new Map();
    const docs = [];

    list.forEach((chunk) => {
      const tokens = tokenize(chunk);
      const tf = new Map();
      tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
      docs.push({
        tf,
        length: tokens.length,
        normText: normalize(chunk).replace(/\s+/g, " "),
        norm: 1
      });
      new Set(tokens).forEach((t) => df.set(t, (df.get(t) || 0) + 1));
    });

    const idf = new Map();
    df.forEach((count, token) => {
      idf.set(token, Math.log((N + 1) / (count + 1)) + 1);
    });

    docs.forEach((doc) => {
      let sum = 0;
      doc.tf.forEach((freq, token) => {
        const w = (1 + Math.log(freq)) * (idf.get(token) || 1);
        sum += w * w;
      });
      doc.norm = Math.sqrt(sum) || 1;
    });

    return { chunks: list, docs, idf, N };
  }

  function spreadChunks(index, k, fallback) {
    const n = index.chunks.length;
    const count = Math.min(Math.max(1, k), n);
    if (count >= n) {
      return index.chunks.map((text, i) => ({ index: i, text, score: 0, fallback: !!fallback }));
    }
    const idxs = [];
    for (let j = 0; j < count; j++) idxs.push(Math.round((j * (n - 1)) / (count - 1)));
    return [...new Set(idxs)].map((i) => ({
      index: i, text: index.chunks[i], score: 0, fallback: !!fallback
    }));
  }

  // Devuelve los top-K fragmentos más relevantes para la consulta
  function search(index, query, topK) {
    if (!index || !index.chunks || index.chunks.length === 0) return [];
    const k = Math.max(1, topK || 4);
    const qTokens = [...new Set(tokenize(query))];
    if (qTokens.length === 0) return spreadChunks(index, k, true);

    const phrase = normalize(query)
      .replace(/[^a-z0-9_\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const qWeights = new Map(qTokens.map((t) => [t, index.idf.get(t) || 1]));
    const results = [];

    index.docs.forEach((doc, i) => {
      let dot = 0;
      qTokens.forEach((qt) => {
        let w = 0;
        const exact = doc.tf.get(qt);
        if (exact) {
          w = 1 + Math.log(exact);
        } else {
          let best = 0;
          doc.tf.forEach((freq, token) => {
            if (prefixMatch(qt, token)) best = Math.max(best, 1 + Math.log(freq));
          });
          w = best * 0.45;
        }
        dot += w * (qWeights.get(qt) || 1);
      });
      if (dot <= 0) return;
      let score = dot / doc.norm;
      if (phrase.length >= 6 && doc.normText.includes(phrase)) score *= 1.35;
      results.push({ index: i, text: index.chunks[i], score });
    });

    results.sort((a, b) => b.score - a.score);
    if (results.length === 0) return spreadChunks(index, k, true);
    return results.slice(0, k);
  }

  // Comprime los fragmentos seleccionados en un bloque de texto legible para el modelo
  function combine(relevantChunks, fileRecord) {
    const list = relevantChunks || [];
    const total = fileRecord && Array.isArray(fileRecord.chunks) ? fileRecord.chunks.length : list.length;
    if (list.length === 0) {
      return `[Archivo: ${fileRecord ? fileRecord.name : "archivo"} — no se encontraron fragmentos relevantes]`;
    }
    const hasFallback = list.some((c) => c.fallback);
    const detail = hasFallback
      ? "sin coincidencias exactas con la consulta; se muestran fragmentos distribuidos del documento"
      : "fragmentos más relevantes para la consulta";
    const header = `[Archivo: ${fileRecord.name} — ${list.length} de ${total} fragmentos; ${detail}]`;
    const body = list
      .map((c) => `--- Fragmento ${c.index + 1} de ${total} ---\n${c.text}`)
      .join("\n\n");
    return header + "\n" + body;
  }

  return { buildIndex, search, combine, tokenize, normalize, STOPWORDS };
})();
