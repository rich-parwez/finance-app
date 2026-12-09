/* ============================================================
   News
   ============================================================ */

import { escapeHtml } from "../core/format.js";
import { state } from "../core/store.js";
import {
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  statePanel,
  hydrateImages,
} from "../core/components.js";
import {
  loadNewsData,
} from "../core/dashboard.js";
import {
  newsSourceNote,
  registerArticles,
  renderCard,
  renderFeature,
  renderListItem,
} from "../core/news.js";

const CATEGORY_ORDER = [
  "ALL",
  "Global Economy",
  "Stocks",
  "Crypto",
  "Technology",
  "Personal Finance",
  "Business",
];

export function render(root) {
  let destroyed = false;
  let loadSequence = 0;
  let category = state.ui.newsCategory || "ALL";
  let query = state.ui.newsQuery || "";
  let sort = state.ui.newsSort || "newest";

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Main",
      title: "News",
      description:
        "Headlines and summaries from the publisher feed, categorised for context. Tickr links out to the original source rather than reproducing full articles.",
      actions: `
        <a class="btn btn-secondary" href="#/saved">${icon("bookmark")} Saved articles</a>
        <button class="btn btn-primary" type="button" data-refresh-news>${icon("refresh-cw")} Refresh feed</button>
      `,
      meta: `<span class="page-meta-item">${icon("newspaper")} MarketWatch RSS</span><span class="page-meta-item">${icon(
        "clock"
      )} Publisher timestamps</span>`,
    })}
    <div id="newsAlerts"></div>
    <div class="news-toolbar" id="newsToolbar">
      <div class="news-toolbar-left" id="newsCategories"></div>
      <div class="news-toolbar-right">
        <div class="search-field" style="width:min(260px, 100%)">
          ${icon("search", "search-icon")}
          <input type="search" id="newsSearch" placeholder="Search headlines…" value="${escapeHtml(
            query
          )}" aria-label="Search headlines">
        </div>
        <select class="select" id="newsSort" aria-label="Sort articles" style="width:auto;min-width:130px">
          <option value="newest"${sort === "newest" ? " selected" : ""}>Newest first</option>
          <option value="oldest"${sort === "oldest" ? " selected" : ""}>Oldest first</option>
        </select>
      </div>
    </div>
    <div id="newsFeatured"></div>
    <div id="newsResults"></div>
    <div id="newsSource"></div>
  `;
  mountIcons(root);

  const toolbarEl = document.getElementById("newsToolbar");
  const categoriesEl = document.getElementById("newsCategories");
  const featuredEl = document.getElementById("newsFeatured");
  const resultsEl = document.getElementById("newsResults");
  const sourceEl = document.getElementById("newsSource");
  const alertsEl = document.getElementById("newsAlerts");
  const searchInput = document.getElementById("newsSearch");

  function articles() {
    return state.data.news?.data?.articles || [];
  }

  function sortedArticles() {
    const items = articles().slice();
    items.sort((a, b) => {
      const first = new Date(a.publishedAt).getTime() || 0;
      const second = new Date(b.publishedAt).getTime() || 0;
      return sort === "oldest" ? first - second : second - first;
    });
    return items;
  }

  function renderCategories() {
    const counts = new Map();
    articles().forEach((article) => {
      const key = article.category || "Business";
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const available = CATEGORY_ORDER.filter(
      (name) => name === "ALL" || counts.get(name)
    );
    if (!available.includes(category)) category = "ALL";
    categoriesEl.innerHTML = available
      .map((name) => {
        const count = name === "ALL" ? articles().length : counts.get(name) || 0;
        return `<button class="chip${category === name ? " is-active" : ""}" type="button"
          data-news-category="${escapeHtml(name)}" aria-pressed="${
          category === name ? "true" : "false"
        }">${escapeHtml(name)} <span class="text-muted">${count}</span></button>`;
      })
      .join("");
  }

  function renderAlerts(errors) {
    const failed = Boolean(errors && errors.news);
    alertsEl.innerHTML = failed
      ? `<div class="mb-4">${noteBanner({
          tone: "warning",
          iconName: "wifi-off",
          text: "The news feed could not be refreshed. Any headlines below are from the last successful response with their original timestamps.",
        })}</div>`
      : "";
    mountIcons(alertsEl);
  }

  function renderSource() {
    const meta = state.data.news?.meta || null;
    sourceEl.innerHTML = meta
      ? `<div class="mt-4">${newsSourceNote(meta)}</div>`
      : "";
    mountIcons(sourceEl);
  }

  function emptyResultsHtml(title, copy, actions) {
    return statePanel({ iconName: "newspaper", title, copy, actions });
  }

  function renderAll() {
    const all = sortedArticles();
    if (all.length === 0) {
      toolbarEl.hidden = true;
      featuredEl.innerHTML = "";
      resultsEl.innerHTML = emptyResultsHtml(
        "News feed unavailable",
        "The publisher feed did not return articles. No placeholder headlines have been generated.",
        `<button class="btn btn-secondary" type="button" data-retry-news>${icon(
          "refresh-cw"
        )} Retry</button>`
      );
      sourceEl.innerHTML = "";
      mountIcons(resultsEl);
      return;
    }

    toolbarEl.hidden = false;
    registerArticles(all);
    renderCategories();

    const normalized = query.trim().toLowerCase();
    const filtered = all.filter((article) => {
      if (category !== "ALL" && article.category !== category) return false;
      if (!normalized) return true;
      return [article.title, article.description, article.source, article.author, article.category]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalized));
    });

    const showHero = category === "ALL" && normalized.length === 0;
    const heroArticles = showHero ? filtered.slice(0, 6) : [];
    const feature = heroArticles[0] || null;
    const latest = heroArticles.slice(1);
    const remaining = showHero ? filtered.slice(6) : filtered;

    featuredEl.innerHTML =
      showHero && feature
        ? `<div class="grid dashboard-news page-enter">
            ${renderFeature(feature)}
            ${
              latest.length
                ? `<div class="card news-side-card">
                    <div class="card-header">
                      <div>
                        <h2 class="card-title">Latest headlines</h2>
                        <p class="card-subtitle">${filtered.length} stories in the current feed</p>
                      </div>
                    </div>
                    <div class="news-list">${latest.map(renderListItem).join("")}</div>
                  </div>`
                : ""
            }
          </div>`
        : "";

    const headingTitle = showHero ? "More headlines" : `${filtered.length} stor${filtered.length === 1 ? "y" : "ies"}`;
    const headingCopy = showHero
      ? "The rest of the publisher feed, newest first."
      : normalized
        ? `Matching “${query.trim()}”${category !== "ALL" ? ` in ${category}` : ""}.`
        : category !== "ALL"
          ? `All available ${category} headlines.`
          : "Headlines from the current feed.";

    resultsEl.innerHTML = filtered.length === 0
      ? emptyResultsHtml(
          "No matching stories",
          "No headlines in the current feed match those filters.",
          `<button class="btn btn-secondary" type="button" data-clear-news-filters>${icon(
            "x"
          )} Clear filters</button>`
        )
      : `
        <section class="page-section ${showHero && feature ? "" : "mt-0"}">
          <div class="section-head">
            <div>
              <h2 class="section-title">${escapeHtml(headingTitle)}</h2>
              <p class="section-subtitle">${escapeHtml(headingCopy)}</p>
            </div>
          </div>
          ${
            remaining.length
              ? `<div class="news-grid">${remaining.map(renderCard).join("")}</div>`
              : `<p class="text-xs text-muted">No additional headlines are available right now.</p>`
          }
        </section>
      `;

    hydrateImages(featuredEl);
    hydrateImages(resultsEl);
    mountIcons(featuredEl);
    mountIcons(resultsEl);
    renderSource();
  }

  async function load(force) {
    const sequence = ++loadSequence;
    renderAlerts({});
    const errors = await loadNewsData({ force });
    if (destroyed || sequence !== loadSequence) return;
    renderAlerts(errors);
    renderAll();
  }

  const onSearch = (event) => {
    query = event.target.value;
    state.ui.newsQuery = query;
    renderAll();
  };

  const onSort = (event) => {
    sort = event.target.value;
    state.ui.newsSort = sort;
    renderAll();
  };

  const onCategory = (event) => {
    const button = event.target.closest("[data-news-category]");
    if (!button) return;
    category = button.getAttribute("data-news-category") || "ALL";
    state.ui.newsCategory = category;
    renderAll();
  };

  const onClear = (event) => {
    if (!event.target.closest("[data-clear-news-filters]")) return;
    category = "ALL";
    query = "";
    state.ui.newsCategory = "ALL";
    state.ui.newsQuery = "";
    if (searchInput) searchInput.value = "";
    renderAll();
  };

  async function refresh(force) {
    const button = root.querySelector("[data-refresh-news]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    await load(force);
    if (!destroyed && button) {
      button.disabled = false;
      button.innerHTML = `${icon("refresh-cw")} Refresh feed`;
      mountIcons(button);
    }
  }

  const onRetry = (event) => {
    if (event.target.closest("[data-retry-news]")) refresh(true);
  };

  searchInput.addEventListener("input", onSearch);
  document.getElementById("newsSort")?.addEventListener("change", onSort);
  root.addEventListener("click", onCategory);
  root.addEventListener("click", onClear);
  root.addEventListener("click", onRetry);
  root.querySelector("[data-refresh-news]")?.addEventListener("click", () => refresh(true));

  if (articles().length > 0) renderAll();
  else {
    toolbarEl.hidden = true;
    resultsEl.innerHTML = `<div class="skeleton" style="height:280px;border-radius:14px"></div>`;
  }
  load(false);

  return () => {
    destroyed = true;
    loadSequence += 1;
    searchInput.removeEventListener("input", onSearch);
    root.removeEventListener("click", onCategory);
    root.removeEventListener("click", onClear);
    root.removeEventListener("click", onRetry);
  };
}
