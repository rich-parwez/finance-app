/* ============================================================
   Shared UI primitives
   ============================================================ */

import {
  escapeHtml,
  formatDateTime,
  formatPercent,
  initials,
  movementIcon,
  safeUrl,
  signedClass,
} from "./format.js";
import { isInWatchlist, state } from "./store.js";
import { submitFeedback } from "./api.js";

export function icon(name, className = "") {
  return `<i data-lucide="${escapeHtml(name)}"${className ? ` class="${escapeHtml(className)}"` : ""} aria-hidden="true"></i>`;
}

export function mountIcons(root = document) {
  if (window.lucide?.createIcons) {
    try {
      window.lucide.createIcons({ attrs: { "stroke-width": 1.8 } });
    } catch {
      /* icon set may not be ready */
    }
  }
  return root;
}

export function assetIcon(image, symbol, size = "") {
  const url = safeUrl(image);
  const className = `asset-icon${size === "sm" ? " asset-icon-sm" : ""}`;
  if (url) {
    return `<span class="${className}"><img src="${escapeHtml(url)}" alt="" loading="lazy" data-image-fallback="${escapeHtml(initials(symbol))}"></span>`;
  }
  return `<span class="${className}" aria-hidden="true">${escapeHtml(initials(symbol))}</span>`;
}

export function hydrateImages(root = document) {
  root.querySelectorAll("img[data-image-fallback]").forEach((image) => {
    image.addEventListener(
      "error",
      () => {
        const fallback = image.getAttribute("data-image-fallback") || "?";
        const parent = image.parentElement;
        if (!parent) return;
        parent.textContent = fallback;
      },
      { once: true }
    );
  });
}

export function delta(value, options = {}) {
  const className = options.className || "";
  return `<span class="delta ${signedClass(value)}${className ? ` ${className}` : ""}">${icon(
    movementIcon(value)
  )}${escapeHtml(formatPercent(value))}</span>`;
}

export function changeChip(value) {
  return `<span class="change-chip ${signedClass(value)}">${escapeHtml(
    formatPercent(value)
  )}</span>`;
}

export function sourceNote(meta, options = {}) {
  if (!meta) return "";
  const isStale = meta.status === "stale";
  const dot = isStale ? "stale" : "live";
  const sourceUrl = safeUrl(meta.sourceUrl);
  const label = meta.cached ? `${meta.source} · cached` : meta.source;
  const updated = meta.asOf ? formatDateTime(meta.asOf) : "";
  const errorText = isStale && meta.error ? ` Last attempt failed: ${meta.error}` : "";
  const attribution = meta.attribution || meta.freshness || "";
  return `
    <div class="source-note" title="${escapeHtml(`${attribution}${errorText}`)}">
      <span class="status-dot" data-state="${dot}" aria-hidden="true"></span>
      ${
        sourceUrl
          ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
              label
            )}</a>`
          : `<span>${escapeHtml(label)}</span>`
      }
      ${updated ? `<span aria-hidden="true">·</span><span>Updated <time datetime="${escapeHtml(updated)}">${escapeHtml(updated)}</time></span>` : ""}
      ${
        isStale
          ? `<span class="badge badge-warning">Cached — provider unavailable</span>`
          : ""
      }
      ${options.note ? `<span>·</span><span>${escapeHtml(options.note)}</span>` : ""}
    </div>
  `;
}

export function freshnessLine(meta) {
  if (!meta) return "";
  return `<span class="data-freshness"><span class="status-dot" data-state="${
    meta.status === "stale" ? "stale" : "live"
  }"></span>${escapeHtml(meta.freshness || "Data source")}</span>`;
}

export function pageHeader({ eyebrow, title, description, actions = "", meta = "" }) {
  return `
    <header class="page-header page-enter">
      <div class="page-header-copy">
        ${eyebrow ? `<p class="page-eyebrow">${escapeHtml(eyebrow)}</p>` : ""}
        <h1 class="page-title">${escapeHtml(title)}</h1>
        ${description ? `<p class="page-description">${escapeHtml(description)}</p>` : ""}
        ${meta ? `<div class="page-meta">${meta}</div>` : ""}
      </div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ""}
    </header>
  `;
}

export function statePanel({ iconName = "inbox", tone = "", title, copy, actions = "" }) {
  return `
    <div class="state-panel" role="status">
      <span class="state-icon${tone ? ` is-${tone}` : ""}">${icon(iconName)}</span>
      <p class="state-title">${escapeHtml(title)}</p>
      <p class="state-copy">${escapeHtml(copy)}</p>
      ${actions ? `<div class="state-actions">${actions}</div>` : ""}
    </div>
  `;
}

export function emptyState({ iconName = "inbox", title, copy, actions = "" }) {
  return statePanel({ iconName, title, copy, actions });
}

export function skeletonMetrics(count = 4) {
  return `<div class="grid grid-metrics">${Array.from({ length: count })
    .map(() => `<div class="metric-card skeleton skeleton-card"></div>`)
    .join("")}</div>`;
}

export function skeletonTable(rows = 5) {
  return `<div class="card"><div class="card-body">${Array.from({ length: rows })
    .map(
      () =>
        `<div class="skeleton skeleton-row" style="height:${rows > 6 ? 30 : 38}px"></div>`
    )
    .join("")}</div></div>`;
}

export function skeletonChart(height = 340) {
  return `<div class="skeleton" style="height:${height}px;border-radius:var(--radius-lg)"></div>`;
}

export function noteBanner({ tone = "warning", iconName = "alert-triangle", text }) {
  return `<div class="note-banner${tone === "info" ? " is-info" : tone === "error" ? " is-error" : ""}">${icon(
    iconName
  )}<span>${escapeHtml(text)}</span></div>`;
}

/* ---------- Toast ---------- */

export function toast(message, options = {}) {
  const root = document.getElementById("toastRoot");
  if (!root) return;
  const type = options.type || "info";
  const iconName =
    options.icon || (type === "error" ? "alert-circle" : type === "success" ? "check" : "info");
  const element = document.createElement("div");
  element.className = `toast${type === "error" ? " is-error" : type === "success" ? " is-success" : ""}`;
  element.setAttribute("role", type === "error" ? "alert" : "status");
  element.innerHTML = `${icon(iconName)}<span>${escapeHtml(message)}</span>`;
  root.appendChild(element);
  mountIcons(element);
  window.setTimeout(() => {
    element.style.opacity = "0";
    element.style.transform = "translateY(6px)";
    element.style.transition = "opacity 160ms ease, transform 160ms ease";
    window.setTimeout(() => element.remove(), 180);
  }, options.duration || 3800);
}

/* ---------- Modal ---------- */

let openModalCount = 0;

export function openModal({
  title,
  subtitle = "",
  body = "",
  footer = "",
  size = "",
  onMount = null,
  onClose = null,
} = {}) {
  const root = document.getElementById("modalRoot");
  if (!root) return () => {};
  root.hidden = false;
  const previouslyFocused = document.activeElement;

  const wrapper = document.createElement("div");
  wrapper.className = "modal-root";
  wrapper.innerHTML = `
    <div class="modal-backdrop" data-modal-close aria-hidden="true"></div>
    <section class="modal${size ? ` modal-${size}` : ""}" role="dialog" aria-modal="true" aria-labelledby="activeModalTitle">
      <header class="modal-header">
        <div class="modal-header-copy">
          <h2 class="modal-title" id="activeModalTitle">${escapeHtml(title || "Details")}</h2>
          ${subtitle ? `<p class="modal-subtitle">${escapeHtml(subtitle)}</p>` : ""}
        </div>
        <button class="icon-btn" type="button" data-modal-close aria-label="Close dialog">
          ${icon("x")}
        </button>
      </header>
      <div class="modal-body">${typeof body === "string" ? body : ""}</div>
      ${footer ? `<footer class="modal-footer">${footer}</footer>` : ""}
    </section>
  `;

  if (body instanceof Node) {
    wrapper.querySelector(".modal-body").appendChild(body);
  }

  root.appendChild(wrapper);
  openModalCount += 1;
  document.body.classList.add("no-scroll");
  mountIcons(wrapper);
  hydrateImages(wrapper);

  if (typeof onMount === "function") {
    onMount(wrapper, close);
  }

  function close() {
    if (!wrapper.isConnected) return;
    wrapper.remove();
    openModalCount = Math.max(0, openModalCount - 1);
    if (openModalCount === 0) document.body.classList.remove("no-scroll");
    if (typeof onClose === "function") onClose();
    if (previouslyFocused && typeof previouslyFocused.focus === "function") {
      previouslyFocused.focus({ preventScroll: true });
    }
  }

  wrapper.querySelectorAll("[data-modal-close]").forEach((element) => {
    element.addEventListener("click", close);
  });

  const focusables = () =>
    Array.from(
      wrapper.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  const first = focusables()[0];
  if (first) first.focus({ preventScroll: true });

  wrapper.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    const list = focusables();
    if (list.length === 0) return;
    const firstItem = list[0];
    const lastItem = list[list.length - 1];
    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  });

  return close;
}

export function confirmDialog({ title, copy, confirmLabel = "Confirm", tone = "danger" }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const close = openModal({
      title,
      size: "sm",
      body: `<p class="state-copy" style="max-width:none">${escapeHtml(copy)}</p>`,
      footer: `
        <button class="btn btn-secondary" type="button" data-cancel>Cancel</button>
        <button class="btn ${tone === "danger" ? "btn-danger" : "btn-primary"}" type="button" data-confirm>${escapeHtml(
          confirmLabel
        )}</button>
      `,
      onMount(wrapper) {
        wrapper.querySelector("[data-cancel]")?.addEventListener("click", () => {
          finish(false);
          close();
        });
        wrapper.querySelector("[data-confirm]")?.addEventListener("click", () => {
          finish(true);
          close();
        });
      },
      onClose() {
        finish(false);
      },
    });
  });
}

/* ---------- Watchlist controls ---------- */

export function watchButton({
  type,
  id,
  symbol,
  name,
  image = "",
  price = null,
  change = null,
  currency = "USD",
  asOf = "",
  compact = false,
}) {
  const saved = isInWatchlist(type, id);
  return `<button class="row-action${saved ? " is-saved" : ""}" type="button"
    data-watch-toggle
    data-watch-type="${escapeHtml(type)}"
    data-watch-id="${escapeHtml(id)}"
    data-watch-symbol="${escapeHtml(symbol)}"
    data-watch-name="${escapeHtml(name)}"
    data-watch-image="${escapeHtml(safeUrl(image))}"
    data-watch-price="${price === null ? "" : escapeHtml(String(price))}"
    data-watch-change="${change === null ? "" : escapeHtml(String(change))}"
    data-watch-currency="${escapeHtml(currency)}"
    data-watch-asof="${escapeHtml(asOf || "")}"
    aria-label="${compact ? `Toggle ${escapeHtml(symbol)} in watchlist` : `Toggle ${escapeHtml(
      symbol
    )} in watchlist`}"
    aria-pressed="${saved ? "true" : "false"}"
    title="Toggle watchlist">
    ${icon("star")}
  </button>`;
}

export function syncWatchButtons(root = document) {
  root.querySelectorAll("[data-watch-toggle]").forEach((button) => {
    const saved = isInWatchlist(
      button.getAttribute("data-watch-type"),
      button.getAttribute("data-watch-id")
    );
    button.classList.toggle("is-saved", saved);
    button.setAttribute("aria-pressed", saved ? "true" : "false");
  });
}

export function openFeedbackModal(defaultCategory = "suggestion") {
  openModal({
    title: "Send feedback",
    subtitle: "Share suggestions, report a bug, or flag a data issue directly to the developer.",
    size: "sm",
    body: `
      <form class="stack" id="feedbackForm" style="gap:12px">
        <div class="field">
          <label class="field-label" for="feedbackCategory">Topic</label>
          <select class="select" id="feedbackCategory">
            <option value="suggestion" ${defaultCategory === "suggestion" ? "selected" : ""}>Feature or UI suggestion</option>
            <option value="bug" ${defaultCategory === "bug" ? "selected" : ""}>Bug report</option>
            <option value="data" ${defaultCategory === "data" ? "selected" : ""}>Market data issue</option>
            <option value="other" ${defaultCategory === "other" ? "selected" : ""}>General feedback</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="feedbackMessage">Message</label>
          <textarea class="input" id="feedbackMessage" rows="4" style="height:auto;padding:10px 11px;resize:vertical"
            placeholder="Tell us what works well or what we should improve..." required minlength="5" maxlength="1500"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="feedbackEmail">Contact email (optional)</label>
          <input class="input" id="feedbackEmail" type="email" placeholder="you@example.com" />
          <span class="field-hint">Only used if we need to follow up on your report.</span>
        </div>
        <p class="text-xs" id="feedbackStatus" style="min-height:16px"></p>
      </form>
    `,
    footer: `
      <span class="text-xs text-muted">Sent via Tickr API</span>
      <div class="row" style="gap:8px">
        <button class="btn btn-secondary" type="button" data-modal-close>Cancel</button>
        <button class="btn btn-primary" type="submit" form="feedbackForm" id="feedbackSubmitBtn">
          ${icon("send")} Send feedback
        </button>
      </div>
    `,
    onMount(wrapper, close) {
      mountIcons(wrapper);
      const form = wrapper.querySelector("#feedbackForm");
      const status = wrapper.querySelector("#feedbackStatus");
      const submitBtn = wrapper.querySelector("#feedbackSubmitBtn");

      form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const category = wrapper.querySelector("#feedbackCategory")?.value || "suggestion";
        const message = wrapper.querySelector("#feedbackMessage")?.value || "";
        const email = wrapper.querySelector("#feedbackEmail")?.value || "";

        if (submitBtn) submitBtn.disabled = true;
        if (status) {
          status.style.color = "var(--text-muted)";
          status.textContent = "Sending feedback…";
        }

        try {
          await submitFeedback({
            category,
            message,
            email,
            page: state.ui.currentRoute || "overview",
          });
          close();
          toast("Feedback sent! Thank you for helping improve Tickr.", {
            type: "success",
            icon: "check",
          });
        } catch (error) {
          if (status) {
            status.style.color = "var(--negative)";
            status.textContent = error.message || "Could not send feedback.";
          }
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    },
  });
}