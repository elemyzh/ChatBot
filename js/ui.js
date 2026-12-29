// Interfaz de usuario: iconos SVG, notificaciones (toasts), modales y diálogos
window.UI = (function () {
  "use strict";

  const ICONS = {
    logo: '<path d="M11 2.8c.5 5.1 2.85 7.45 7.95 7.95-5.1.5-7.45 2.85-7.95 7.95-.5-5.1-2.85-7.45-7.95-7.95C8.15 10.25 10.5 7.9 11 2.8Z" fill="currentColor" stroke="none"/><path d="M19 2.8c.16 1.55.88 2.27 2.43 2.43-1.55.16-2.27.88-2.43 2.43-.16-1.55-.88-2.27-2.43-2.43 1.55-.16 2.27-.88 2.43-2.43Z" fill="currentColor" stroke="none"/>',
    panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    edit: '<path d="M12 20h9"/><path d="M16.38 3.62a2.12 2.12 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.86.5l-2.87.85a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.86z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    stop: '<rect width="11" height="11" x="6.5" y="6.5" rx="2.2" fill="currentColor" stroke="none"/>',
    send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    paperclip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>'
  };

  function icon(name, className) {
    const body = ICONS[name] || ICONS.info;
    return `<svg class="ic${className ? " " + className : ""}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      el.removeAttribute("data-icon");
      if (!ICONS[name]) return;
      el.innerHTML = icon(name);
      el.classList.add("ic-wrap");
    });
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  // ---------- Toasts ----------
  function toast(message, type, duration) {
    const box = document.getElementById("toasts");
    if (!box) return;
    const kind = type === "success" || type === "error" ? type : "info";
    while (box.children.length >= 4) box.firstElementChild.remove();
    const el = document.createElement("div");
    el.className = "toast toast-" + kind;
    el.setAttribute("role", kind === "error" ? "alert" : "status");
    el.innerHTML = icon(kind === "success" ? "check" : kind === "error" ? "alert" : "info") + "<span></span>";
    el.querySelector("span").textContent = String(message == null ? "" : message);
    box.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
    const ms = typeof duration === "number" ? duration : (kind === "error" ? 4500 : 3000);
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.remove(), 260);
    }, ms);
  }

  // ---------- Modales ----------
  const stack = [];
  let dialogState = null;

  function openModal(id, focusSelector) {
    const el = document.getElementById(id);
    if (!el || stack.some((s) => s.id === id)) return;
    el.classList.remove("hidden");
    stack.push({ id, prevFocus: document.activeElement });
    const card = el.querySelector(".modal-card");
    if (card && !card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
    const target = (focusSelector && el.querySelector(focusSelector)) || card || el;
    setTimeout(() => {
      // Si el modal se cerró antes de que venciera el temporizador, no robar el foco
      if (!stack.some((s) => s.id === id)) return;
      try { target.focus({ preventScroll: true }); } catch (_) { try { target.focus(); } catch (__) {} }
    }, 40);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const idx = stack.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const entry = stack.splice(idx, 1)[0];
    el.classList.add("hidden");
    if (id === "dialog-modal" && dialogState) {
      const st = dialogState;
      dialogState = null;
      st.resolve(null);
    }
    if (entry.prevFocus && typeof entry.prevFocus.focus === "function" && document.contains(entry.prevFocus)) {
      try { entry.prevFocus.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function isModalOpen(id) {
    return stack.some((s) => s.id === id);
  }

  // ---------- Diálogos (confirmar / pedir texto) ----------
  function dialog(opts) {
    const o = opts || {};
    return new Promise((resolve) => {
      if (dialogState) {
        const prev = dialogState;
        dialogState = null;
        prev.resolve(null);
        closeModal("dialog-modal");
      }
      const modal = document.getElementById("dialog-modal");
      const titleEl = document.getElementById("dialog-title");
      const msgEl = document.getElementById("dialog-message");
      const inputEl = document.getElementById("dialog-input");
      const okBtn = document.getElementById("dialog-ok-btn");
      const cancelBtn = document.getElementById("dialog-cancel-btn");
      if (!modal || !titleEl || !msgEl || !inputEl || !okBtn || !cancelBtn) {
        resolve(null);
        return;
      }
      titleEl.textContent = o.title || "Confirmar";
      msgEl.textContent = o.message || "";
      msgEl.classList.toggle("hidden", !o.message);

      const useInput = o.input === true;
      inputEl.classList.toggle("hidden", !useInput);
      if (useInput) {
        inputEl.value = o.value != null ? String(o.value) : "";
        inputEl.placeholder = o.placeholder || "";
        inputEl.rows = o.rows || (o.multiline === false ? 1 : 3);
        inputEl.style.minHeight = o.multiline === false ? "0" : "";
      }

      okBtn.textContent = o.okText || "Aceptar";
      okBtn.className = "btn " + (o.danger ? "btn-danger-solid" : "btn-primary");
      cancelBtn.textContent = o.cancelText || "Cancelar";
      cancelBtn.classList.toggle("hidden", o.hideCancel === true);

      dialogState = { resolve };

      const finish = (result) => {
        if (!dialogState) return;
        const st = dialogState;
        dialogState = null;
        closeModal("dialog-modal");
        st.resolve(result);
      };
      const onOk = () => finish(useInput ? inputEl.value : true);
      const onCancel = () => finish(null);

      okBtn.onclick = onOk;
      cancelBtn.onclick = onCancel;
      modal.querySelectorAll("[data-dialog-cancel]").forEach((el) => { el.onclick = onCancel; });
      inputEl.onkeydown = (e) => {
        if (e.key === "Enter" && !e.shiftKey && (o.multiline === false || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onOk();
        }
      };

      openModal("dialog-modal", useInput ? "#dialog-input" : "#dialog-ok-btn");
      if (useInput) {
        setTimeout(() => {
          if (!stack.some((s) => s.id === "dialog-modal") || !dialogState) return;
          try {
            inputEl.focus();
            if (o.multiline === false) inputEl.select();
          } catch (_) {}
        }, 45);
      }
    });
  }

  function confirm(opts) {
    const o = typeof opts === "string" ? { message: opts } : (opts || {});
    return dialog({
      title: o.title || "Confirmar",
      message: o.message || "",
      okText: o.okText || "Aceptar",
      cancelText: o.cancelText || "Cancelar",
      danger: !!o.danger,
      input: false
    }).then((v) => v === true);
  }

  function prompt(opts) {
    const o = typeof opts === "string" ? { title: opts } : (opts || {});
    return dialog({
      title: o.title || "Editar",
      message: o.message || "",
      input: true,
      value: o.value != null ? o.value : "",
      placeholder: o.placeholder || "",
      okText: o.okText || "Guardar",
      cancelText: o.cancelText || "Cancelar",
      multiline: o.multiline,
      rows: o.rows
    }).then((v) => (typeof v === "string" ? v : null));
  }

  // Escape cierra el diálogo o el modal superior
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dialogState) {
      e.preventDefault();
      e.stopPropagation();
      const st = dialogState;
      dialogState = null;
      closeModal("dialog-modal");
      st.resolve(null);
      return;
    }
    if (stack.length) {
      e.preventDefault();
      closeModal(stack[stack.length - 1].id);
    }
  }, true);

  return {
    ICONS,
    icon,
    hydrateIcons,
    escapeHtml,
    toast,
    openModal,
    closeModal,
    isModalOpen,
    confirm,
    prompt
  };
})();
