/* ============================================================
   Global search
   ============================================================ */

import {
  fetchStockSearch,
  searchCoins,
} from "./api.js";
import { debounce, escapeHtml, initials } from "./format.js";
import { state } from "./store.js";
import { cryptoItems } from "./dashboard.js";
import { navigate } from "./router.js";
import { openArticleById } from "./news.js";
import { icon, mountIcons, sourceNote } from "./components.js";

const QUICK_LINKS = [
  { label: "Overview", route: "overview", meta: "Dashboard" },
  { label: "Markets", route: "markets", meta: "Crypto and currencies" },
  { label: "Crypto", route: "crypto", meta: "Market-cap ranking" },
  { label: "Stocks", route: "stocks", meta: "Quotes and profiles" },
  { label: "Currencies", route: "currencies", meta: "Converter and rates" },
  { label: "News", route: "news", meta: "Market headlines" },
];

const PAGE_LINKS = [
  ...QUICK_LINKS,
  { label: "Watchlist", route: "watchlist", meta: "Personal" },
  { label: "Saved Articles", route: "saved", meta: "Personal" },
  { label: "Settings", route: "settings", meta: "Personal" },
];

function pageMatches(query) {
  const q = query.toLowerCase();
  return PAGE_LINKS.filter(
    (item) => item.label.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q)
  ).slice(0, 4);
}

function localCryptoMatches(query) {
  const q = query.toLowerCase();
  return cryptoItems()
    .filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q)
    )
    .slice(0, 6);
}

function localNewsMatches(query) {
  const q = query.toLowerCase();
  return (state.data.news?.data?.articles || [])
    .filter(
      (article) =>
        article.title.toLowerCase().includes(q) ||
        (article.description || "").toLowerCase().includes(q) ||
        (article.category || "").toLowerCase().includes(q)
    )
    .slice(0, 5);
}

export function initSearch({ inputId, panelId, shortcut = false }) {
  const input = document.getElementById(inputId);
  const panel = document.getElementById(panelId);
  if (!input || !panel) return { open() {}, close() {}, focus() {} };

  let results = [];
  let activeIndex = -1;
  let token = 0;
  let open = false;

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", panelId);
  input.setAttribute("aria-expanded", "false");
  panel.setAttribute("role", "listbox");
  panel.hidden = true;

  function close() {
    open = false;
    panel.hidden = true;
    panel.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    activeIndex = -1;
    results = [];
  }

  function openPanel() {
    open = true;
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function updateActive(nextIndex) {
    const items = panel.querySelectorAll(".search-result[data-search-index]");
    if (items.length === 0) {
      activeIndex = -1;
      return;
    }
    activeIndex = (nextIndex + items.length) % items.length;
    items.forEach((item, index) => {
      const active = index === activeIndex;
      item.classList.toggle("is-active", active);
      if (active) item.scrollIntoView({ block: "nearest" });
    });
  }

  function activate(index) {
    const item = panel.querySelectorAll(".search-result[data-search-index]")[index];
    if (item) item.click();
  }

  function iconFor(kind, symbol) {
    if (kind === "crypto" || kind === "stock") {
      return `<span class="search-result-icon">${escapeHtml(initials(symbol))}</span>`;
    }
    if (kind === "news") return `<span class="search-result-icon">${icon("newspaper")}</span>`;
    return `<span class="search-result-icon">${icon("corner-down-right")}</span>`;
  }

  function resultButton({ kind, title, meta, side = "", action, symbol = "" }) {
    const index = results.length;
    results.push({ action });
    return `<button class="search-result" type="button" role="option" aria-selected="false"
      data-search-index="${index}">
      ${iconFor(kind, symbol)}
      <span class="search-result-copy">
        <span class="search-result-title">${escapeHtml(title)}</span>
        <span class="search-result-meta">${escapeHtml(meta)}</span>
      </span>
      ${side ? `<span class="search-result-side">${escapeHtml(side)}</span>` : ""}
    </button>`;
  }

  function group(label, contents) {
    if (!contents) return "";
    return `<div class="search-group"><div class="search-group-label">${escapeHtml(
      label
    )}</div>${contents}</div>`;
  }

  function renderQuickLinks() {
    results = [];
    const pages = QUICK_LINKS.map((item) =>
      resultButton({
        kind: "page",
        title: item.label,
        meta: item.meta,
        action: () => navigate(item.route),
      })
    ).join("");
    panel.innerHTML = `
      ${group("Jump to", pages)}
      <div class="search-empty">
        ${icon("search")}
        <span>Search crypto, stocks and headlines</span>
        <span class="text-xs">Start typing a name, symbol or topic</span>
      </div>
    `;
    mountIcons(panel);
    activeIndex = -1;
  }

  function renderLoading() {
    panel.innerHTML = `<div class="search-loading"><span class="spinner"></span><span>Searching providers…</span></div>`;
  }

  function renderResults({ pages, crypto, stocks, news, stockWarning, meta }) {
    results = [];
    let html = "";

    if (pages.length > 0) {
      html += group(
        "Pages",
        pages
          .map((item) =>
            resultButton({
              kind: "page",
              title: item.label,
              meta: item.meta,
              action: () => navigate(item.route),
            })
          )
          .join("")
      );
    }

    if (crypto.length > 0) {
      html += group(
        "Crypto",
        crypto
          .map((item) =>
            resultButton({
              kind: "crypto",
              title: item.name,
              meta: `${item.symbol}${item.rank ? ` · Rank #${item.rank}` : ""}`,
              side: "Markets",
              symbol: item.symbol,
              action: () => {
                state.ui.cryptoQuery = item.symbol;
                navigate("crypto");
              },
            })
          )
          .join("")
      );
    }

    if (stocks.length > 0) {
      html += group(
        "Stocks",
        stocks
          .map((item) =>
            resultButton({
              kind: "stock",
              title: item.description,
              meta: `${item.symbol}${item.type ? ` · ${item.type}` : ""}`,
              side: "Quote",
              symbol: item.symbol,
              action: () => {
                state.ui.stockSymbol = item.symbol;
                navigate("stocks");
              },
            })
          )
          .join("")
      );
    }

    if (stockWarning) {
      html += group(
        "Stocks",
        `<button class="search-result" type="button" data-search-settings>
          <span class="search-result-icon">${icon("key-round")}</span>
          <span class="search-result-copy">
            <span class="search-result-title">${escapeHtml(stockWarning)}</span>
            <span class="search-result-meta">Stocks are disabled without a Finnhub key</span>
          </span>
        </button>`
      );
    }

    if (news.length > 0) {
      html += group(
        "Headlines",
        news
          .map((article) =>
            resultButton({
              kind: "news",
              title: article.title,
              meta: `${article.source} · ${article.category}`,
              action: () => openArticleById(article.id),
            })
          )
          .join("")
      );
    }

    if (html) {
      panel.innerHTML = `${html}${meta ? sourceNote(meta) : ""}`;
    } else {
      panel.innerHTML = `<div class="search-empty">${icon(
        "search-x"
      )}<span>No results for “${escapeHtml(input.value.trim())}”</span><span class="text-xs">Try a ticker, coin name or topic</span></div>`;
    }

    panel.querySelector("[data-search-settings]")?.addEventListener("click", () => {
      navigate("settings");
      close();
    });
    mountIcons(panel);
    activeIndex = -1;
  }

  async function runSearch(rawQuery) {
    const query = rawQuery.trim();
    const current = ++token;
    if (query.length === 0) {
      renderQuickLinks();
      openPanel();
      return;
    }
    openPanel();
    renderLoading();

    const pages = pageMatches(query);
    const localCrypto = localCryptoMatches(query);
    const localNews = localNewsMatches(query);
    const needsRemote = query.length >= 2;

    let remoteCrypto = [];
    let remoteStocks = [];
    let stockWarning = "";

    if (needsRemote) {
      const requests = [searchCoins(query).catch(() => [])];
      if (state.stockKey) {
        requests.push(
          fetchStockSearch(query, state.stockKey)
            .then((result) => result.data)
            .catch((error) => {
              stockWarning = error.message || "Stock search is unavailable.";
              return [];
            })
        );
      } else {
        stockWarning = "Add a Finnhub API key to search stocks";
      }
      const [coins, stocks] = await Promise.all(requests);
      remoteCrypto = coins;
      remoteStocks = stocks || [];
    }

    if (current !== token) return;

    const seen = new Set();
    const crypto = [...localCrypto, ...remoteCrypto].filter((item) => {
      const key = item.id || `${item.symbol}:${item.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);

    const stocks = remoteStocks.slice(0, 5);
    renderResults({
      pages,
      crypto,
      stocks,
      news: localNews,
      stockWarning: needsRemote ? stockWarning : "",
      meta: state.data.cryptoMarkets?.meta || null,
    });
  }

  const schedule = debounce((query) => runSearch(query), 240);

  input.addEventListener("input", () => {
    schedule(input.value);
  });

  input.addEventListener("focus", () => {
    if (input.value.trim().length === 0) renderQuickLinks();
    else runSearch(input.value);
    openPanel();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openPanel();
      updateActive(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      updateActive(activeIndex - 1);
    } else if (event.key === "Enter") {
      if (activeIndex >= 0) {
        event.preventDefault();
        activate(activeIndex);
      } else if (panel.querySelectorAll(".search-result").length > 0) {
        event.preventDefault();
        activate(0);
      }
    } else if (event.key === "Escape") {
      close();
      input.blur();
    }
  });

  panel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-search-index]");
    if (!button) return;
    const index = Number(button.getAttribute("data-search-index"));
    const item = results[index];
    if (item && typeof item.action === "function") {
      item.action();
      close();
    }
  });

  document.addEventListener("mousedown", (event) => {
    if (!open) return;
    if (input.closest(".search-shell, .search-overlay")?.contains(event.target)) return;
    if (panel.contains(event.target)) return;
    close();
  });

  if (shortcut) {
    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.body.classList.contains("no-scroll")) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) {
        return;
      }
      event.preventDefault();
      if (!input.offsetParent) {
        window.dispatchEvent(new CustomEvent("tickr:search-shortcut"));
        return;
      }
      input.focus();
      runSearch(input.value);
    });
  }

  return {
    open() {
      openPanel();
      runSearch(input.value);
    },
    close,
    focus() {
      input.focus();
      runSearch(input.value);
    },
  };
}
