/* ============================================================
   News UI: cards, preview modal, bookmark controls
   ============================================================ */

import {
  escapeHtml,
  formatDateTime,
  formatRelativeTime,
  safeUrl,
} from "./format.js";
import {
  state,
  isArticleSaved,
  toggleSavedArticle,
} from "./store.js";
import {
  icon,
  mountIcons,
  openModal,
  sourceNote,
  toast,
  hydrateImages,
} from "./components.js";

const articleIndex = new Map();

export function registerArticles(articles) {
  (articles || []).forEach((article) => {
    if (article?.id) articleIndex.set(String(article.id), article);
  });
}

export function getArticle(id) {
  const key = String(id);
  if (articleIndex.has(key)) return articleIndex.get(key);
  const fromFeed = (state.data.news?.articles || []).find((item) => String(item.id) === key);
  if (fromFeed) return fromFeed;
  return state.savedArticles.find((item) => String(item.id) === key) || null;
}

function newsImage(article, className) {
  const url = safeUrl(article.image);
  if (!url) {
    return `<div class="${className} is-placeholder">${icon("newspaper")}</div>`;
  }
  return `<div class="${className}"><img src="${escapeHtml(
    url
  )}" alt="" loading="lazy" data-image-fallback=""></div>`;
}

export function renderFeature(article) {
  if (!article) return "";
  const hasUrl = Boolean(safeUrl(article.url));
  return `
    <article class="news-feature page-enter">
      <button class="news-feature-media${safeUrl(article.image) ? "" : " is-placeholder"}" type="button"
        data-open-article="${escapeHtml(article.id)}" aria-label="Preview: ${escapeHtml(article.title)}">
        ${
          safeUrl(article.image)
            ? `<img src="${escapeHtml(safeUrl(article.image))}" alt="" loading="lazy" data-image-fallback="">`
            : icon("newspaper")
        }
      </button>
      <div class="news-feature-body">
        <div class="news-kicker">${icon("newspaper")}${escapeHtml(article.category || "Business")}</div>
        <button class="news-feature-title link-btn" type="button" data-open-article="${escapeHtml(
          article.id
        )}">${escapeHtml(article.title)}</button>
        <p class="news-summary">${escapeHtml(article.description || "No summary was included in the publisher feed.")}</p>
        <div class="news-meta">
          <span>${escapeHtml(article.source || "")}</span>
          <span class="dot">·</span>
          <time datetime="${escapeHtml(article.publishedAt || "")}">${escapeHtml(
            formatRelativeTime(article.publishedAt)
          )}</time>
          ${article.author ? `<span class="dot">·</span><span>${escapeHtml(article.author)}</span>` : ""}
        </div>
        <div class="news-action-row">
          <button class="btn btn-sm btn-secondary" type="button" data-open-article="${escapeHtml(
            article.id
          )}">${icon("book-open")} Preview</button>
          ${
            hasUrl
              ? `<a class="btn btn-sm btn-ghost" href="${escapeHtml(
                  safeUrl(article.url)
                )}" target="_blank" rel="noopener noreferrer">${icon("external-link")} Source</a>`
              : ""
          }
          ${saveButton(article.id, "label")}
        </div>
      </div>
    </article>
  `;
}

export function renderListItem(article) {
  if (!article) return "";
  return `
    <article class="news-list-item">
      ${newsImage(article, "news-list-thumb")}
      <div class="news-list-copy">
        <button class="news-list-title link-btn" type="button" data-open-article="${escapeHtml(
          article.id
        )}">${escapeHtml(article.title)}</button>
        <div class="news-list-meta">
          <span>${escapeHtml(article.source || "")}</span>
          <span>·</span>
          <time datetime="${escapeHtml(article.publishedAt || "")}">${escapeHtml(
            formatRelativeTime(article.publishedAt)
          )}</time>
          <span>·</span>
          <span>${escapeHtml(article.category || "Business")}</span>
        </div>
      </div>
    </article>
  `;
}

export function renderCard(article) {
  if (!article) return "";
  const hasUrl = Boolean(safeUrl(article.url));
  return `
    <article class="news-card">
      ${newsImage(article, "news-card-media")}
      <div class="news-card-body">
        <div class="news-kicker">${escapeHtml(article.category || "Business")}</div>
        <button class="news-card-title link-btn" type="button" data-open-article="${escapeHtml(
          article.id
        )}">${escapeHtml(article.title)}</button>
        <p class="news-card-summary">${escapeHtml(
          article.description || "No summary was included in the publisher feed."
        )}</p>
        <div class="news-card-footer">
          <span>${escapeHtml(article.source || "")} · ${escapeHtml(
            formatRelativeTime(article.publishedAt)
          )}</span>
          <div class="row-actions">
            ${hasUrl ? `<a class="row-action" href="${escapeHtml(safeUrl(article.url))}" target="_blank" rel="noopener noreferrer" title="Open source" aria-label="Open original article">${icon("external-link")}</a>` : ""}
            ${saveButton(article.id, "icon")}
          </div>
        </div>
      </div>
    </article>
  `;
}

export function saveButton(id, style = "icon") {
  const saved = isArticleSaved(id);
  if (style === "label") {
    return `<button class="btn btn-sm btn-secondary${saved ? " is-saved" : ""}" type="button"
      data-save-article="${escapeHtml(id)}" data-save-style="label" aria-pressed="${
      saved ? "true" : "false"
    }">${icon("bookmark")}<span>${saved ? "Saved" : "Save"}</span></button>`;
  }
  return `<button class="row-action${saved ? " is-saved" : ""}" type="button"
    data-save-article="${escapeHtml(id)}" data-save-style="icon"
    aria-pressed="${saved ? "true" : "false"}" aria-label="${
    saved ? "Remove from saved articles" : "Save article"
  }" title="${saved ? "Remove from saved" : "Save article"}">${icon("bookmark")}</button>`;
}

export function syncSaveButtons(root = document) {
  root.querySelectorAll("[data-save-article]").forEach((button) => {
    const id = button.getAttribute("data-save-article");
    const saved = isArticleSaved(id);
    button.classList.toggle("is-saved", saved);
    button.setAttribute("aria-pressed", saved ? "true" : "false");
    if (button.getAttribute("data-save-style") === "label") {
      const label = button.querySelector("span");
      if (label) label.textContent = saved ? "Saved" : "Save";
      button.setAttribute("aria-label", saved ? "Remove from saved articles" : "Save article");
    } else {
      button.setAttribute("aria-label", saved ? "Remove from saved articles" : "Save article");
      button.setAttribute("title", saved ? "Remove from saved" : "Save article");
    }
  });
}

export function toggleSave(id) {
  const article = getArticle(id);
  if (!article) {
    toast("This article is no longer available in the current feed.", { type: "error" });
    return;
  }
  const result = toggleSavedArticle(article);
  if (result.reason === "limit") {
    toast("Saved article limit reached (100). Remove one to save another.", { type: "error" });
    return;
  }
  syncSaveButtons();
  toast(result.saved ? "Article saved." : "Removed from saved articles.", {
    type: "success",
    icon: result.saved ? "bookmark-check" : "bookmark",
  });
}

export function openArticleById(id) {
  const article = getArticle(id);
  if (!article) {
    toast("This article is no longer available. Open it from the source instead.", {
      type: "error",
    });
    return;
  }
  registerArticles([article]);
  const imageUrl = safeUrl(article.image);
  const sourceUrl = safeUrl(article.url);
  const published = article.publishedAt ? formatDateTime(article.publishedAt) : "Unknown time";

  openModal({
    title: article.title,
    subtitle: `${article.source || "Publisher"} · ${published}`,
    size: "lg",
    body: `
      <div class="stack" style="gap:14px">
        <div class="article-toolbar">
          <span class="badge badge-accent">${escapeHtml(article.category || "Business")}</span>
          <span class="news-meta">${icon("clock")} ${escapeHtml(
            formatRelativeTime(article.publishedAt)
          )}</span>
          ${article.author ? `<span class="news-meta">${icon("user")} ${escapeHtml(article.author)}</span>` : ""}
          <span class="grow"></span>
          ${saveButton(article.id, "label")}
        </div>
        ${
          imageUrl
            ? `<img class="article-image" src="${escapeHtml(
                imageUrl
              )}" alt="" loading="lazy" data-image-fallback="">`
            : `<div class="article-image is-placeholder">${icon("newspaper")}</div>`
        }
        <p class="article-summary">${escapeHtml(
          article.description || "The publisher feed did not include a summary for this article."
        )}</p>
        <p class="article-preview-note">This is the summary supplied by the RSS feed. Tickr does not reproduce the full article. Read the complete story at the original source.</p>
        ${sourceUrl ? `<div class="source-note">${icon("link")} <a href="${escapeHtml(
            sourceUrl
          )}" target="_blank" rel="noopener noreferrer">Read the full article at ${escapeHtml(
            article.source || "the publisher"
          )}</a></div>` : ""}
      </div>
    `,
    footer: `
      <span class="text-xs text-muted">Headline preview only</span>
      <div class="row" style="gap:7px">
        <button class="btn btn-secondary" type="button" data-modal-close>Close</button>
        ${
          sourceUrl
            ? `<a class="btn btn-primary" href="${escapeHtml(
                sourceUrl
              )}" target="_blank" rel="noopener noreferrer">${icon(
                "external-link"
              )} Open source</a>`
            : ""
        }
      </div>
    `,
    onMount(wrapper) {
      mountIcons(wrapper);
      hydrateImages(wrapper);
    },
  });
}

let bound = false;

export function initNewsInteractions() {
  if (bound) return;
  bound = true;

  document.addEventListener("click", (event) => {
    const open = event.target.closest("[data-open-article]");
    if (open) {
      event.preventDefault();
      openArticleById(open.getAttribute("data-open-article"));
      return;
    }
    const save = event.target.closest("[data-save-article]");
    if (save) {
      event.preventDefault();
      toggleSave(save.getAttribute("data-save-article"));
    }
  });

  window.addEventListener("tickr:saved", () => syncSaveButtons());
}

export function newsSourceNote(meta) {
  return sourceNote(meta, { note: "Publisher-controlled availability" });
}

export function renderNewsEmpty(message) {
  return `
    <div class="state-panel">
      <span class="state-icon">${icon("newspaper")}</span>
      <p class="state-title">No articles available</p>
      <p class="state-copy">${escapeHtml(message)}</p>
    </div>
  `;
}
