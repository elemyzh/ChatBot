// Lectura y procesado de archivos: texto/código, PDF (PDF.js) y DOCX (mammoth)
// Trocea los archivos grandes e indexa los fragmentos para RAG (índice en caché).
window.Files = (function () {
  "use strict";

  const MAX_TEXT_CHARS = 12000;   // a partir de aquí el archivo se considera "grande"
  const CHUNK_SIZE = 1400;        // caracteres por fragmento
  const CHUNK_OVERLAP = 220;      // solapamiento entre fragmentos
  const MAX_PDF_PAGES = 100;      // límite de páginas extraídas de un PDF
  const MAX_FILE_MB = 25;         // tamaño máximo aceptado

  const CODE_EXTS = new Set([
    "js", "mjs", "cjs", "jsx", "ts", "tsx", "py", "java", "kt", "c", "h", "cpp", "cc", "hpp",
    "cs", "go", "rs", "rb", "php", "sh", "bash", "bat", "sql", "html", "htm", "css", "scss",
    "less", "vue", "svelte", "json", "xml", "yaml", "yml", "toml", "ini"
  ]);

  const LANG_BY_EXT = {
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "jsx", ts: "typescript", tsx: "tsx",
    py: "python", java: "java", kt: "kotlin", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp",
    cs: "csharp", go: "go", rs: "rust", rb: "ruby", php: "php", sh: "bash", bash: "bash", bat: "batch",
    sql: "sql", html: "html", htm: "html", css: "css", scss: "scss", less: "less", vue: "vue",
    svelte: "svelte", json: "json", xml: "xml", yaml: "yaml", yml: "yaml", toml: "toml", ini: "ini",
    md: "markdown", markdown: "markdown", csv: "csv", tsv: "tsv"
  };

  function extensionOf(name) {
    const n = String(name || "").toLowerCase();
    const i = n.lastIndexOf(".");
    return i > 0 ? n.slice(i + 1) : "";
  }

  function readAsText(file) {
    if (typeof file.text === "function") return file.text();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => reject(r.error || new Error("Error de lectura"));
      r.readAsText(file);
    });
  }

  function readAsArrayBuffer(file) {
    if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error("Error de lectura"));
      r.readAsArrayBuffer(file);
    });
  }

  // ---------- PDF ----------
  async function extractPdf(file, opts) {
    if (!window.pdfjsLib) throw new Error("PDF.js no está cargado");
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
    }
    const buf = await readAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const totalPages = pdf.numPages;

    let startPage = Math.max(1, (opts && opts.startPage) || 1);
    let endPage = Math.min(totalPages, (opts && opts.endPage) || MAX_PDF_PAGES);
    if (endPage < startPage) endPage = startPage;

    let text = "";
    let pagesExtracted = 0;

    for (let i = startPage; i <= endPage; i++) {
      try {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        let lastY = null;
        let pageText = "";
        const items = content.items || [];
        for (let j = 0; j < items.length; j++) {
          const it = items[j];
          if (!it || typeof it.str !== "string") continue;
          const y = it.transform ? it.transform[5] : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            pageText += "\n";
          } else if (pageText && !/\s$/.test(pageText) && it.str && !/^\s/.test(it.str)) {
            pageText += " ";
          }
          pageText += it.str;
          if (y !== null) lastY = y;
        }
        text += `\n--- Página ${i} ---\n${pageText.trim()}\n`;
        pagesExtracted++;
      } catch (e) {
        text += `\n--- Página ${i} (no se pudo leer: ${e && e.message ? e.message : "error"}) ---\n`;
      }
    }

    const omitted = Math.max(0, totalPages - endPage);
    if (omitted > 0) {
      text += `\n[... PDF con ${totalPages} páginas: se extrajeron las primeras ${endPage}. ${omitted} páginas omitidas ...]\n`;
    }

    return {
      text: text.trim(),
      meta: {
        type: "pdf",
        totalPages,
        pagesExtracted,
        startPage,
        endPage,
        omittedPages: omitted
      }
    };
  }

  // ---------- DOCX ----------
  async function extractDocx(file) {
    if (!window.mammoth) throw new Error("mammoth.js no está cargado");
    const buf = await readAsArrayBuffer(file);
    const result = await mammoth.convertToHtml({ arrayBuffer: buf });
    const html = result.value || "";
    const temp = document.createElement("div");
    temp.innerHTML = html;

    let text = "";
    const walk = (node) => {
      if (node.nodeType === 3) { text += node.textContent; return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        text += "\n\n" + "#".repeat(Number(tag[1])) + " " + node.textContent.trim() + "\n";
        return;
      }
      if (tag === "li") { text += "\n- " + node.textContent.trim(); return; }
      if (tag === "br") { text += "\n"; return; }
      if (tag === "tr") { text += "\n"; node.childNodes.forEach(walk); return; }
      if (tag === "td" || tag === "th") { text += node.textContent.trim() + " | "; return; }
      if (tag === "p" || tag === "div" || tag === "blockquote" || tag === "table" || tag === "ul" || tag === "ol") {
        node.childNodes.forEach(walk);
        text += "\n";
        return;
      }
      node.childNodes.forEach(walk);
    };
    walk(temp);

    const clean = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const meta = {
      type: "docx",
      paragraphs: (html.match(/<p[\s>]/g) || []).length || undefined,
      lines: clean ? clean.split("\n").length : 0
    };
    return { text: clean, meta };
  }

  // ---------- Texto plano / código ----------
  async function extractPlain(file) {
    let text = await readAsText(file);
    text = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    if (text.indexOf("\u0000") !== -1) {
      throw new Error("parece un archivo binario, no un archivo de texto");
    }
    const ext = extensionOf(file.name);
    const isCode = CODE_EXTS.has(ext);
    const meta = {
      type: isCode ? "code" : "text",
      ext: ext || "txt",
      lines: text ? text.split("\n").length : 0,
      language: LANG_BY_EXT[ext] || ""
    };
    return { text, meta };
  }

  // ---------- Selector por tipo ----------
  async function extractText(file, opts) {
    const name = String(file && file.name ? file.name : "").toLowerCase();
    if (name.endsWith(".pdf") || file.type === "application/pdf") return extractPdf(file, opts || {});
    if (name.endsWith(".docx")) return extractDocx(file);
    return extractPlain(file);
  }

  // ---------- Troceado con cortes naturales ----------
  function chunkText(text, size, overlap) {
    const src = String(text || "");
    const chunkSize = size || CHUNK_SIZE;
    const chunkOverlap = Math.min(overlap == null ? CHUNK_OVERLAP : overlap, Math.floor(chunkSize / 2));
    if (!src) return [];
    if (src.length <= chunkSize) return [src];

    const chunks = [];
    const n = src.length;
    let start = 0;
    let guard = 0;

    while (start < n && guard++ < 100000) {
      let end = Math.min(start + chunkSize, n);
      if (end < n) {
        // Buscar un buen punto de corte en el último 45 % del fragmento
        const from = start + Math.floor(chunkSize * 0.55);
        const windowText = src.slice(from, end);
        let cut = windowText.lastIndexOf("\n\n");
        if (cut === -1) cut = windowText.lastIndexOf("\n");
        if (cut === -1) cut = windowText.lastIndexOf(". ");
        if (cut !== -1) end = from + cut + 1;
      }
      const piece = src.slice(start, end).trim();
      if (piece) chunks.push(piece);
      if (end >= n) break;
      let next = end - chunkOverlap;
      if (next <= start) next = end;
      start = next;
    }
    return chunks;
  }

  // ---------- Procesar archivo completo ----------
  async function process(file, opts) {
    const maxBytes = MAX_FILE_MB * 1024 * 1024;
    if (file.size && file.size > maxBytes) {
      throw new Error(`supera el tamaño máximo permitido (${MAX_FILE_MB} MB)`);
    }
    const extracted = await extractText(file, opts || {});
    const meta = extracted.meta || {};
    const text = String(extracted.text || "").replace(/\r\n?/g, "\n").trim();
    if (!text) {
      if (meta.type === "pdf") {
        throw new Error("no se pudo extraer texto del PDF (si es un documento escaneado, necesitaría OCR)");
      }
      throw new Error("el archivo está vacío o no contiene texto legible");
    }

    const size = text.length;
    const chunked = size > MAX_TEXT_CHARS;
    const chunks = chunked ? chunkText(text) : [text];
    meta.lines = size ? text.split("\n").length : 0;

    const record = {
      name: file.name || "archivo",
      fileSize: file.size || 0,
      size,
      text,
      chunked,
      chunks,
      index: chunked ? Rag.buildIndex(chunks) : null,
      meta,
      addedAt: Date.now()
    };
    return record;
  }

  // Devuelve (y cachea) el índice RAG del archivo
  function getIndex(record) {
    if (!record) return null;
    if (!record.index) {
      const chunks = record.chunks && record.chunks.length ? record.chunks : [record.text || ""];
      record.index = Rag.buildIndex(chunks);
    }
    return record.index;
  }

  // Reconstruye fragmentos e índice (por si se cambia la configuración)
  function rebuild(record) {
    if (!record) return record;
    record.chunked = record.text.length > MAX_TEXT_CHARS;
    record.chunks = record.chunked ? chunkText(record.text) : [record.text];
    record.index = record.chunked ? Rag.buildIndex(record.chunks) : null;
    return record;
  }

  return {
    process,
    chunkText,
    getIndex,
    rebuild,
    extensionOf,
    MAX_TEXT_CHARS,
    CHUNK_SIZE,
    CHUNK_OVERLAP,
    MAX_PDF_PAGES,
    MAX_FILE_MB
  };
})();
