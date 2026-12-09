/* ============================================================
   Saved articles
   ============================================================ */

import {
  escapeHtml,
  formatRelativeTime,
  safeUrl,
} from "../core/format.js";
import {
  clearSavedArticles,
  on,
  removeSavedArticle,
  state,
} from "../core/store.js";
import {
  confirmDialog,
  hydrateImages,
  icon,
  mountIcons,
  pageHeader,
  statePanel,
  toast,
} from "../core/components.js";

function savedCard(article) {
  const imageUrl = safeUrl(article.image);
  const sourceUrl = safeUrl(article.url);
  return `
    <article class="news-card">
      <button class="news-card-media${imageUrl ? "" : " is-placeholder"}" type="button"
        data-open-article="${escapeHtml(article.id)}" aria-label="Preview: ${escapeHtml(
          article.title
        )}">
        ${
          imageUrl
            ? `<img src="${escapeHtml(imageUrl)}" alt="" loading="lazy" data-image-fallback="">`
            : icon("newspaper")
        }
      </button>
      <div class="news-card-body">
        <div class="news-kicker">${escapeHtml(article.category || "Business")}</div>
        <button class="news-card-title link-btn" type="button" data-open-article="${escapeHtml(
          article.id
        )}">${escapeHtml(article.title)}</button>
        <p class="news-card-summary">${escapeHtml(
          article.description || "The publisher feed did not include a summary."
        )}</p>
        <div class="news-card-footer">
          <span title="${escapeHtml(article.savedAt || "")}">Saved ${escapeHtml(
            formatRelativeTime(article.savedAt)
          )}</span>
          <div class="row-actions">
            ${
              sourceUrl
                ? `<a class="row-action" href="${escapeHtml(
                    sourceUrl
                  )}" target="_blank" rel="noopener noreferrer" title="Open source" aria-label="Open original article">${icon(
                    "external-link"
                  )}</a>`
                : ""
            }
            <button class="row-action" type="button" data-remove-saved="${escapeHtml(
              article.id
            )}" title="Remove from saved" aria-label="Remove ${escapeHtml(
              article.title
            )} from saved articles">${icon("x")}</button>
          </div>
        </div>
      </div>
    </article>
  `;
}

export function render(root) {
  let destroyed = false;
  let query = "";
  let category = "ALL";
  let sort = "saved";

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Personal",
      title: "Saved articles",
      description:
        "Articles you have bookmarked, stored in this browser with their original publisher attribution. Tickr keeps summaries only and links to the source.",
      actions: `
        <a class="btn btn-secondary" href="#/news">${icon("newspaper")} Browse news</a>
        <button class="btn btn-danger" type="button" id="clearSavedBtn" disabled>${icon("trash-2")} Clear all</button>
      `,
      meta: `<span class="page-meta-item">${icon("bookmark")} Local to this browser</span><span class="page-meta-item">${icon(
        "shield"
      )} Up to 100 articles</span>`,
    })}
    <div id="savedSummary"></div>
    <div id="savedAlerts" class="mt-3"></div>
    <section class="page-section">
      <div class="news-toolbar" id="savedToolbar">
        <div class="news-toolbar-left">
          <div class="search-field" style="width:min(280px, 100%)">
            ${icon("search", "search-icon")}
            <input type="search" id="savedSearch" placeholder="Search saved articles…" aria-label="Search saved articles">
          </div>
        </div>
        <div class="news-toolbar-right">
          <select class="select" id="savedCategory" aria-label="Filter saved articles by category" style="width:auto;min-width:150px"></select>
          <select class="select" id="savedSort" aria-label="Sort saved articles" style="width:auto;min-width:150px">
            <option value="saved">Recently saved</option>
            <option value="saved-oldest">Oldest saved</option>
            <option value="published">Newest published</option>
          </select>
        </div>
      </div>
      <div id="savedGrid"></div>
      <div id="savedMeta" class="mt-4"></div>
    </section>
  `;
  mountIcons(root);

  const summaryEl = document.getElementById("savedSummary");
  const alertsEl = document.getElementById("savedAlerts");
  const toolbarEl = document.getElementById("savedToolbar");
  const gridEl = document.getElementById("savedGrid");
  const metaEl = document.getElementById("savedMeta");
  const searchInput = document.getElementById("savedSearch");
  const categorySelect = document.getElementById("savedCategory");
  const sortSelect = document.getElementById("savedSort");
  const clearButton = document.getElementById("clearSavedBtn");

  function filteredArticles() {
    const normalized = query.trim().toLowerCase();
    const items = state.savedArticles.filter((article) => {
      if (category !== "ALL" && article.category !== category) return false;
      if (!normalized) return true;
      return [article.title, article.description, article.source, article.category, article.author]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalized));
    });
    const time = (value) => {
      const stamp = new Date(value || 0).getTime();
      return Number.isFinite(stamp) ? stamp : 0;
    };
    items.sort((a, b) => {
      if (sort === "published") return time(b.publishedAt) - time(a.publishedAt);
      if (sort === "saved-oldest") return time(a.savedAt) - time(b.savedAt);
      return time(b.savedAt) - time(a.savedAt);
    });
    return items;
  }

  function renderSummary() {
    const total = state.savedArticles.length;
    const latest = state.savedArticles
      .map((article) => article.savedAt)
      .filter(Boolean)
      .sort()
      .at(-1);
    const sources = new Set(
      state.savedArticles.map((article) => article.source).filter(Boolean)
    );
    summaryEl.innerHTML = `
      <div class="watchlist-summary">
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Saved articles</div>
          <div class="watchlist-summary-value">${total}</div>
          <div class="text-xs text-muted">${100 - total} slots remaining</div>
        </div>
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Most recent save</div>
          <div class="watchlist-summary-value">${latest ? escapeHtml(formatRelativeTime(latest)) : "—"}</div>
          <div class="text-xs text-muted">${latest ? "Stored in this browser" : "No saved articles yet"}</div>
        </div>
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Publishers</div>
          <div class="watchlist-summary-value">${sources.size}</div>
          <div class="text-xs text-muted">Distinct sources in your library</div>
        </div>
      </div>
    `;
  }

  function renderCategories() {
    const categories = Array.from(
      new Set(state.savedArticles.map((article) => article.category).filter(Boolean))
    ).sort();
    if (category !== "ALL" && !categories.includes(category)) category = "ALL";
    categorySelect.innerHTML = [
      `<option value="ALL">All categories</option>`,
      ...categories.map(
        (name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
      ),
    ].join("");
    categorySelect.value = category;
  }

  function renderGrid() {
    if (state.savedArticles.length === 0) {
      toolbarEl.hidden = true;
      metaEl.innerHTML = "";
      gridEl.innerHTML = statePanel({
        iconName: "bookmark",
        tone: "accent",
        title: "No saved articles yet",
        copy: "Bookmark any headline from News or the overview to keep a summary here. Saved articles stay in this browser and link back to the publisher.",
        actions: `<a class="btn btn-primary" href="#/news">${icon("newspaper")} Browse news</a>`,
      });
      mountIcons(gridEl);
      return;
    }

    toolbarEl.hidden = false;
    const items = filteredArticles();
    if (items.length === 0) {
      gridEl.innerHTML = statePanel({
        iconName: "search",
        title: "No saved articles match",
        copy: "Try a different search term or category.",
        actions: `<button class="btn btn-secondary" type="button" data-clear-saved-filters>${icon(
          "x"
        )} Clear filters</button>`,
      });
      mountIcons(gridEl);
      metaEl.innerHTML = "";
      return;
    }

    gridEl.innerHTML = `<div class="news-grid">${items.map(savedCard).join("")}</div>`;
    metaEl.innerHTML = `
      <div class="source-note">
        ${icon("info")}
        <span>Showing ${items.length} of ${state.savedArticles.length} saved articles. Summaries and publisher attribution are stored exactly as received; open the source for the full story.</span>
      </div>
    `;
    hydrateImages(gridEl);
    mountIcons(gridEl);
    mountIcons(metaEl);
  }

  function render() {
    renderSummary();
    renderCategories();
    renderGrid();
    clearButton.disabled = state.savedArticles.length === 0;
    clearButton.setAttribute(
      "aria-label",
      state.savedArticles.length === 0
        ? "Clear all saved articles (none available)"
        : `Clear all ${state.savedArticles.length} saved articles`
    );
  }

  const onSearch = (event) => {
    query = event.target.value;
    renderGrid();
  };

  const onCategory = (event) => {
    category = event.target.value;
    renderGrid();
  };

  const onSort = (event) => {
    sort = event.target.value;
    renderGrid();
  };

  const onGridClick = (event) => {
    const remove = event.target.closest("[data-remove-saved]");
    if (remove) {
      event.preventDefault();
      event.stopPropagation();
      const article = state.savedArticles.find(
        (item) => item.id === remove.getAttribute("data-remove-saved")
      );
      if (removeSavedArticle(remove.getAttribute("data-remove-saved"))) {
        toast(`Removed “${article?.title || "article"}” from saved articles.`, {
          type: "info",
          icon: "bookmark",
        });
      }
      return;
    }
    if (event.target.closest("[data-clear-saved-filters]")) {
      query = "";
      category = "ALL";
      searchInput.value = "";
      sortSelect.value = sort;
      render();
    }
  };

  async function clearAll() {
    if (state.savedArticles.length === 0) return;
    const confirmed = await confirmDialog({
      title: "Clear saved articles?",
      copy: `This removes all ${state.savedArticles.length} saved article summaries from this browser. It does not affect anything at the publisher.`,
      confirmLabel: "Clear all",
      tone: "danger",
    });
    if (!confirmed || destroyed) return;
    clearSavedArticles();
    toast("Saved articles cleared.", { type: "success", icon: "trash-2" });
  }

  searchInput.addEventListener("input", onSearch);
  categorySelect.addEventListener("change", onCategory);
  sortSelect.addEventListener("change", onSort);
  root.addEventListener("click", onGridClick);
  clearButton.addEventListener("click", clearAll);

  const unsubscribe = on("tickr:saved", () => {
    if (!destroyed) render();
  });

  render();

  return () => {
    destroyed = true;
    unsubscribe();
    searchInput.removeEventListener("input", onSearch);
    categorySelect.removeEventListener("change", onCategory);
    sortSelect.removeEventListener("change", onSort);
    root.removeEventListener("click", onGridClick);
    clearButton.removeEventListener("click", clearAll);
  };
}
