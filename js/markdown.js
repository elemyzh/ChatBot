// Renderizado de Markdown + resaltado de código + botón de copiar
// - Escapa HTML crudo del modelo (seguro frente a XSS)
// - Enlaces externos seguros (target=_blank, rel=noopener)
// - Detecta bloques de código sin backticks (heurística) y los envuelve
window.MarkdownRenderer = (function () {
  "use strict";

  let configured = false;

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function iconSvg(name) {
    return (window.UI && typeof window.UI.icon === "function") ? window.UI.icon(name) : "";
  }

  // Solo se permiten URLs http(s), mailto y (para imágenes) data:image
  function sanitizeUrl(url, allowImage) {
    let u = String(url == null ? "" : url).trim();
    if (!u) return "";
    u = u.replace(/[\u0000-\u001F\u007F]/g, "");
    const m = /^([a-z][a-z0-9+.-]*):/i.exec(u);
    if (m) {
      const scheme = m[1].toLowerCase();
      if (scheme === "http" || scheme === "https" || scheme === "mailto") return u;
      if (allowImage && scheme === "data" && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(u)) return u;
      return "";
    }
    return u; // URL relativa
  }

  function ensureConfigured() {
    if (configured || typeof marked === "undefined") return;
    marked.use({
      gfm: true,
      breaks: true,
      renderer: {
        html(token) {
          return escapeHtml(token && token.text ? token.text : "");
        },
        link(token) {
          const text = this.parser.parseInline(token.tokens || []);
          const href = sanitizeUrl(token.href, false);
          if (!href) return text;
          const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
          return `<a href="${escapeHtml(href)}"${title} target="_blank" rel="noopener noreferrer nofollow">${text}</a>`;
        },
        image(token) {
          const alt = escapeHtml(token.text || "");
          const src = sanitizeUrl(token.href, true);
          if (!src) return alt;
          const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
          return `<img src="${escapeHtml(src)}" alt="${alt}"${title} loading="lazy">`;
        }
      }
    });
    configured = true;
  }

  // ---------- Copiar al portapapeles (con respaldo para contextos no seguros) ----------
  async function copyText(text) {
    const value = String(text == null ? "" : text);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (_) {}
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  // ---------- Detección de código sin backticks ----------
  // Solo se activa si el texto NO contiene bloques ``` (en ese caso marked ya se encarga)
  const CODE_START_HINTS = [
    /^\s*(def|class|function|func|fn|const|let|var|import|from|#include|using|namespace|package|public|private|protected|static|template|struct|interface|enum|export|async|await)\b/,
    /^\s*(if|for|while|switch|try|catch|return|else|elif|SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b/,
    /^\s*[\w.$\[\]"']+\s*(=|\+=|-=|\*=|%=|\/=|:=)\s*\S/,
    /^\s*[\w.$]+\s*\([^)]*\)\s*[;{]?\s*$/,
    /^\s*[}\]\)]+\s*[;,)]*\s*$/,
    /^\s*<\/?[a-zA-Z][^>]*>/,
    /^\s*(\/\/|#!|\/\*|\*\/|<!--)/,
    /^\s*@[a-zA-Z]+\s*(\(|\{|$)/
  ];

  function isMarkdownListItem(line) {
    return /^\s*([-*+]\s+|\d+[.)]\s+|>\s?)/.test(line);
  }

  function looksLikeCodeStart(line) {
    if (!line || !line.trim()) return false;
    if (isMarkdownListItem(line)) return false;
    return CODE_START_HINTS.some((re) => re.test(line));
  }

  function looksLikeProse(line) {
    const t = line.trim();
    if (!t) return false;
    if (/[{}();=<>\[\]]/.test(t)) return false;
    return /[.!?:…]$/.test(t) && t.split(/\s+/).length >= 3;
  }

  function guessLang(block) {
    if (/^\s*(def|elif)\b|\bimport\s+[\w.]+\s*$/m.test(block) && /:\s*$/m.test(block)) return "python";
    if (/^\s*(from\s+\S+\s+import|print\()/m.test(block)) return "python";
    if (/\b(interface|type\s+\w+\s*=|:\s*(string|number|boolean)\b)/.test(block)) return "typescript";
    if (/\b(const|let|var|function|=>|console\.log)\b/.test(block)) return "javascript";
    if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER)\b/i.test(block)) return "sql";
    if (/^\s*#include\b/m.test(block)) return "cpp";
    if (/\b(public|private|protected)\s+(static\s+)?\w+/.test(block) && /;/.test(block)) return "java";
    if (/^\s*(package\s+main|func\s+\w+\s*\()/m.test(block)) return "go";
    if (/^\s*(fn\s+\w+|let\s+mut)\b/m.test(block)) return "rust";
    if (/^\s*<\?php/m.test(block)) return "php";
    if (/^\s*<\/?[a-zA-Z]/.test(block)) return "html";
    if (/^\s*[.#]?[\w-]+\s*\{[^}]*$/m.test(block) && /:\s*[^;]+;/.test(block)) return "css";
    return "";
  }

  function normalizeCodeBlocks(md) {
    if (!md) return md;
    if (md.indexOf("```") !== -1) return md; // el modelo ya usó bloques; marked los interpreta

    const lines = String(md).split("\n");
    const out = [];
    const codeBuf = [];
    let inCode = false;

    const flush = () => {
      while (codeBuf.length && !codeBuf[codeBuf.length - 1].trim()) codeBuf.pop();
      if (!codeBuf.length) return;
      const lang = guessLang(codeBuf.join("\n"));
      out.push("```" + lang);
      out.push(codeBuf.join("\n"));
      out.push("```");
      codeBuf.length = 0;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (!inCode) {
        if (looksLikeCodeStart(line)) {
          inCode = true;
          codeBuf.push(line);
        } else {
          out.push(line);
        }
        continue;
      }

      // Estamos dentro de un bloque de código
      if (!line.trim()) {
        codeBuf.push(line);
        continue;
      }
      // Un enlace Markdown en su propia línea cierra el bloque (no es código)
      if (/^\s*\[[^\]]+\]\([^)]+\)\s*$/.test(line)) {
        flush();
        inCode = false;
        out.push(line);
        continue;
      }
      const codey = CODE_START_HINTS.some((re) => re.test(line)) ||
        (/^\s{2,}\S/.test(line) && !isMarkdownListItem(line));
      if (codey || !looksLikeProse(line)) {
        codeBuf.push(line);
      } else {
        flush();
        inCode = false;
        out.push(line);
      }
    }
    if (inCode) flush();
    return out.join("\n");
  }

  // ---------- Render ----------
  function render(markdownText) {
    ensureConfigured();
    const raw = String(markdownText == null ? "" : markdownText);
    const prepared = normalizeCodeBlocks(raw);
    const fallback = `<p>${escapeHtml(prepared).replace(/\n/g, "<br>")}</p>`;
    if (!configured) return fallback;
    try {
      return marked.parse(prepared);
    } catch (_) {
      return fallback;
    }
  }

  // ---------- Mejoras sobre el DOM renderizado ----------
  // Añade cabecera + botón copiar a cada bloque de código, resalta sintaxis y envuelve tablas
  function enhance(container, opts) {
    if (!container) return;
    const highlight = !opts || opts.highlight !== false;

    container.querySelectorAll("pre > code").forEach((codeEl) => {
      const pre = codeEl.parentElement;
      if (!pre || (pre.parentElement && pre.parentElement.classList.contains("code-block"))) return;

      const langClass = Array.from(codeEl.classList).find((c) => /^language-/.test(c));
      let lang = langClass ? langClass.slice(9) : "";
      if (lang && !/^[\w#+.-]+$/.test(lang)) lang = "";

      if (highlight && window.hljs) {
        try {
          if (lang && hljs.getLanguage(lang)) {
            codeEl.innerHTML = hljs.highlight(codeEl.textContent || "", { language: lang, ignoreIllegals: true }).value;
            codeEl.classList.add("hljs");
          } else {
            if (langClass) codeEl.classList.remove(langClass);
            hljs.highlightElement(codeEl);
          }
        } catch (_) {}
      }

      const wrapper = document.createElement("div");
      wrapper.className = "code-block";
      const head = document.createElement("div");
      head.className = "code-head";
      const label = document.createElement("span");
      label.className = "code-lang";
      label.textContent = lang || "código";
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "code-copy";
      copyBtn.setAttribute("aria-label", "Copiar código");
      copyBtn.innerHTML = iconSvg("copy") + "<span>Copiar</span>";
      head.appendChild(label);
      head.appendChild(copyBtn);

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(head);
      wrapper.appendChild(pre);

      copyBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await copyText(codeEl.textContent || "");
        copyBtn.classList.toggle("ok", ok);
        copyBtn.innerHTML = iconSvg(ok ? "check" : "x") + `<span>${ok ? "Copiado" : "Error"}</span>`;
        setTimeout(() => {
          copyBtn.classList.remove("ok");
          copyBtn.innerHTML = iconSvg("copy") + "<span>Copiar</span>";
        }, 1600);
      });
    });

    container.querySelectorAll("table").forEach((table) => {
      if (table.parentElement && table.parentElement.classList.contains("table-wrap")) return;
      const wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  return { render, enhance, copyText, escapeHtml, normalizeCodeBlocks, sanitizeUrl };
})();
