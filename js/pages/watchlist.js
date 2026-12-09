/* ============================================================
   Watchlist
   ============================================================ */

import {
  escapeHtml,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from "../core/format.js";
import {
  on,
  removeFromWatchlist,
  state,
} from "../core/store.js";
import {
  assetIcon,
  hydrateImages,
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  statePanel,
  toast,
} from "../core/components.js";
import { refreshWatchlistQuotes } from "../core/dashboard.js";
import { openCryptoAsset } from "../core/asset-detail.js";

function quoteFor(entry) {
  if (entry.type === "stock") {
    const quote = entry.quote;
    if (!quote || !Number.isFinite(quote.price)) return null;
    return {
      price: quote.price,
      change: quote.change24h,
      currency: quote.currency || "USD",
      asOf: quote.asOf || null,
      source: quote.source || "Finnhub",
      current: Boolean(state.stockKey),
    };
  }
  const quote = entry.quote;
  if (!quote || !Number.isFinite(quote.price) || quote.currency !== state.baseCurrency) {
    return null;
  }
  return {
    price: quote.price,
    change: quote.change24h,
    currency: quote.currency,
    asOf: quote.asOf || null,
    source: quote.source || "CoinGecko",
    current: true,
  };
}

export function render(root) {
  let destroyed = false;
  let filter = "all";
  let query = "";
  let refreshing = false;
  let lastErrors = [];

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Personal",
      title: "Watchlist",
      description:
        "The assets you follow, with the latest quote available from each provider. Prices are never estimated when a provider fails.",
      actions: `
        <a class="btn btn-secondary" href="#/markets">${icon("line-chart")} Browse markets</a>
        <button class="btn btn-primary" type="button" data-refresh-watchlist>${icon("refresh-cw")} Refresh quotes</button>
      `,
      meta: `<span class="page-meta-item">${icon("star")} Saved locally</span><span class="page-meta-item">${icon(
        "clock"
      )} Per-row timestamps</span>`,
    })}
    <div id="watchlistSummary"></div>
    <div id="watchlistAlerts" class="mt-3"></div>
    <section class="page-section">
      <div class="card table-card">
        <div class="market-toolbar" id="watchlistToolbar">
          <div class="market-toolbar-left">
            <div class="search-field">
              ${icon("search", "search-icon")}
              <input type="search" id="watchlistSearch" placeholder="Filter by name or symbol…" aria-label="Filter watchlist">
            </div>
            <div class="segmented" role="group" aria-label="Filter by asset type">
              <button class="segment" type="button" data-watch-filter="all" aria-pressed="true">All</button>
              <button class="segment" type="button" data-watch-filter="crypto" aria-pressed="false">Crypto</button>
              <button class="segment" type="button" data-watch-filter="stock" aria-pressed="false">Stocks</button>
            </div>
          </div>
          <div class="market-toolbar-right">
            <span class="badge badge-outline" id="watchlistCount">0 assets</span>
          </div>
        </div>
        <div id="watchlistTable"></div>
      </div>
    </section>
  `;
  mountIcons(root);

  const summaryEl = document.getElementById("watchlistSummary");
  const alertsEl = document.getElementById("watchlistAlerts");
  const tableEl = document.getElementById("watchlistTable");
  const toolbarEl = document.getElementById("watchlistToolbar");
  const countEl = document.getElementById("watchlistCount");
  const searchInput = document.getElementById("watchlistSearch");

  function renderSummary() {
    const cryptoCount = state.watchlist.filter((entry) => entry.type === "crypto").length;
    const stockCount = state.watchlist.length - cryptoCount;
    const latest = state.watchlist
      .map((entry) => quoteFor(entry)?.asOf)
      .filter(Boolean)
      .sort()
      .at(-1);

    summaryEl.innerHTML = `
      <div class="watchlist-summary">
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Assets tracked</div>
          <div class="watchlist-summary-value">${state.watchlist.length}</div>
          <div class="text-xs text-muted">Stored in this browser</div>
        </div>
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Mix</div>
          <div class="watchlist-summary-value">${cryptoCount} / ${stockCount}</div>
          <div class="text-xs text-muted">Crypto / stocks</div>
        </div>
        <div class="watchlist-summary-item">
          <div class="watchlist-summary-label">Latest quote</div>
          <div class="watchlist-summary-value">${latest ? escapeHtml(formatRelativeTime(latest)) : "—"}</div>
          <div class="text-xs text-muted">${latest ? "Most recent provider timestamp" : "Awaiting available quotes"}</div>
        </div>
      </div>
    `;
  }

  function renderAlerts() {
    const parts = [];
    const stockCount = state.watchlist.filter((entry) => entry.type === "stock").length;
    if (stockCount > 0 && !state.stockKey) {
      parts.push(`
        <div class="note-banner is-info">
          ${icon("key-round")}
          <span>Stock quotes require a Finnhub API key. Crypto prices continue to work without one.</span>
          <a class="section-link" href="#/settings">Add key ${icon("arrow-right")}</a>
        </div>
      `);
    }
    if (lastErrors.length > 0) {
      parts.push(
        noteBanner({
          tone: "warning",
          iconName: "wifi-off",
          text: "Some quotes could not be refreshed. Existing values are shown with their original timestamps.",
        })
      );
    }
    alertsEl.innerHTML = parts.join("");
    mountIcons(alertsEl);
  }

  function renderTable() {
    if (state.watchlist.length === 0) {
      toolbarEl.hidden = true;
      countEl.textContent = "0 assets";
      tableEl.innerHTML = statePanel({
        iconName: "star",
        tone: "accent",
        title: "Your watchlist is empty",
        copy: "Follow assets from Markets, Stocks, Crypto or any asset detail view and they will appear here.",
        actions: `
          <a class="btn btn-primary" href="#/markets">${icon("line-chart")} Explore markets</a>
          <a class="btn btn-secondary" href="#/crypto">${icon("bitcoin")} Browse crypto</a>
        `,
      });
      mountIcons(tableEl);
      return;
    }

    toolbarEl.hidden = false;
    const normalized = query.trim().toLowerCase();
    const entries = state.watchlist.filter((entry) => {
      if (filter !== "all" && entry.type !== filter) return false;
      if (!normalized) return true;
      return (
        entry.name.toLowerCase().includes(normalized) ||
        entry.symbol.toLowerCase().includes(normalized)
      );
    });

    countEl.textContent = `${state.watchlist.length} asset${state.watchlist.length === 1 ? "" : "s"}`;

    const rows = entries
      .map((entry) => {
        const quote = quoteFor(entry);
        const isCrypto = entry.type === "crypto";
        const typeBadge = isCrypto
          ? `<span class="badge badge-accent">Crypto</span>`
          : `<span class="badge badge-neutral">Stock</span>`;
        const change =
          quote && Number.isFinite(quote.change)
            ? `<span class="${quote.change >= 0 ? "positive" : "negative"}">${escapeHtml(
                formatPercent(quote.change)
              )}</span>`
            : `<span class="text-muted">—</span>`;
        const source = quote
          ? `${escapeHtml(quote.source)}${
              quote.current ? "" : " · last known"
            }<br><span class="asset-symbol" title="${escapeHtml(quote.asOf || "")}">${
              quote.asOf ? escapeHtml(formatRelativeTime(quote.asOf)) : "time unavailable"
            }</span>`
          : `<span class="text-muted">No quote available</span>`;
        return `
          <tr class="is-clickable" data-watch-row="${escapeHtml(entry.type)}" data-watch-id="${escapeHtml(
            entry.id
          )}" tabindex="0">
            <td>
              <span class="asset-cell">
                ${assetIcon(entry.image, entry.symbol)}
                <span>
                  <span class="asset-name">${escapeHtml(entry.name)}</span><br>
                  <span class="asset-symbol">${escapeHtml(entry.symbol)}</span>
                </span>
              </span>
            </td>
            <td>${typeBadge}</td>
            <td class="num">${
              quote
                ? escapeHtml(formatPrice(quote.price, quote.currency))
                : `<span class="text-muted">—</span>`
            }</td>
            <td class="num">${change}</td>
            <td>${source}</td>
            <td class="num"><span title="${escapeHtml(entry.addedAt || "")}">${escapeHtml(
              formatRelativeTime(entry.addedAt)
            )}</span></td>
            <td class="text-right">
              <div class="row-actions">
                <button class="icon-btn" type="button" data-remove-watch="${escapeHtml(
                  entry.type
                )}" data-remove-id="${escapeHtml(entry.id)}" aria-label="Remove ${escapeHtml(
                  entry.name
                )} from watchlist" title="Remove from watchlist">
                  ${icon("x")}
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    tableEl.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Asset</th>
              <th scope="col">Type</th>
              <th scope="col" class="num">Price</th>
              <th scope="col" class="num">24h</th>
              <th scope="col">Quote source</th>
              <th scope="col" class="num">Added</th>
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${
            rows ||
            `<tr><td colspan="7"><span class="text-xs text-muted">No ${
              filter === "all" ? "" : `${filter} `
            }assets match “${escapeHtml(query)}”.</span></td></tr>`
          }</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Showing ${entries.length} of ${state.watchlist.length} tracked assets · Click a row to open its chart</span>
        <span class="text-xs text-muted">Crypto: CoinGecko · Stocks: Finnhub</span>
      </div>
    `;
    hydrateImages(tableEl);
    mountIcons(tableEl);
  }

  function render() {
    renderSummary();
    renderAlerts();
    renderTable();
  }

  async function refresh(force) {
    if (refreshing || state.watchlist.length === 0) return;
    refreshing = true;
    const button = root.querySelector("[data-refresh-watchlist]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    const result = await refreshWatchlistQuotes({ force });
    if (destroyed) return;
    refreshing = false;
    lastErrors = result.errors || [];
    if (button) {
      button.disabled = false;
      button.innerHTML = `${icon("refresh-cw")} Refresh quotes`;
      mountIcons(button);
    }
    render();
    if (lastErrors.length > 0) {
      toast("Some watchlist quotes could not be refreshed.", {
        type: "warning",
        icon: "wifi-off",
      });
    } else if (result.crypto + result.stocks > 0) {
      toast(`Updated ${result.crypto + result.stocks} watchlist quote${
        result.crypto + result.stocks === 1 ? "" : "s"
      }.`, { type: "success", icon: "check" });
    }
  }

  const onSearch = (event) => {
    query = event.target.value;
    renderTable();
  };

  const onFilter = (event) => {
    const button = event.target.closest("[data-watch-filter]");
    if (!button) return;
    filter = button.getAttribute("data-watch-filter") || "all";
    root.querySelectorAll("[data-watch-filter]").forEach((segment) => {
      segment.setAttribute("aria-pressed", String(segment === button));
    });
    renderTable();
  };

  const onRemove = (event) => {
    const button = event.target.closest("[data-remove-watch]");
    if (!button) return;
    event.stopPropagation();
    const type = button.getAttribute("data-remove-watch");
    const id = button.getAttribute("data-remove-id");
    const entry = state.watchlist.find((item) => item.type === type && item.id === id);
    if (removeFromWatchlist(type, id)) {
      toast(`${entry?.name || "Asset"} removed from watchlist.`, {
        type: "info",
        icon: "star-off",
      });
    }
  };

  const onRowClick = (event) => {
    if (event.target.closest("button, a")) return;
    const row = event.target.closest("[data-watch-row]");
    if (!row) return;
    openRow(row.getAttribute("data-watch-row"), row.getAttribute("data-watch-id"));
  };

  const onRowKeydown = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("[data-watch-row]");
    if (!row) return;
    event.preventDefault();
    openRow(row.getAttribute("data-watch-row"), row.getAttribute("data-watch-id"));
  };

  function openRow(type, id) {
    const entry = state.watchlist.find((item) => item.type === type && item.id === id);
    if (!entry) return;
    if (type === "crypto") {
      const quote = quoteFor(entry);
      openCryptoAsset(id, {
        name: entry.name,
        symbol: entry.symbol,
        image: entry.image,
        price: quote ? quote.price : undefined,
        change24h: quote ? quote.change : undefined,
      });
      return;
    }
    state.ui.stockSymbol = entry.id;
    window.location.hash = "#/stocks";
  }

  searchInput.addEventListener("input", onSearch);
  root.addEventListener("click", onFilter);
  root.addEventListener("click", onRemove);
  root.addEventListener("click", onRowClick);
  root.addEventListener("keydown", onRowKeydown);

  const unsubscribe = on("tickr:watchlist", () => {
    if (!destroyed) render();
  });

  render();
  refresh(false);

  root.querySelector("[data-refresh-watchlist]")?.addEventListener("click", () => refresh(true));

  return () => {
    destroyed = true;
    unsubscribe();
    searchInput.removeEventListener("input", onSearch);
    root.removeEventListener("click", onFilter);
    root.removeEventListener("click", onRemove);
    root.removeEventListener("click", onRowClick);
    root.removeEventListener("keydown", onRowKeydown);
  };
}
