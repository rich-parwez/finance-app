/* ============================================================
   Crypto
   ============================================================ */

import {
  escapeHtml,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
} from "../core/format.js";
import {
  setBaseCurrency,
  state,
} from "../core/store.js";
import {
  assetIcon,
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  sourceNote,
  statePanel,
  watchButton,
} from "../core/components.js";
import {
  cryptoMeta,
  fearGreedData,
  globalData,
  loadCryptoData,
} from "../core/dashboard.js";
import { openCryptoAsset } from "../core/asset-detail.js";

const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "IDR",
  "AUD",
  "CAD",
  "CNY",
  "KRW",
  "INR",
  "SGD",
  "HKD",
  "CHF",
  "MYR",
  "THB",
  "PHP",
];

const PAGE_SIZE = 25;

function statsHtml() {
  const global = globalData();
  const fng = fearGreedData();
  const items = [
    {
      label: "Total market cap",
      value:
        global?.marketCap === null || global?.marketCap === undefined
          ? "—"
          : formatCompactCurrency(global.marketCap, "USD"),
      meta: "USD · CoinGecko",
    },
    {
      label: "24h volume",
      value:
        global?.volume === null || global?.volume === undefined
          ? "—"
          : formatCompactCurrency(global.volume, "USD"),
      meta: "USD · spot",
    },
    {
      label: "BTC dominance",
      value:
        global?.btcDominance === null || global?.btcDominance === undefined
          ? "—"
          : `${formatNumber(global.btcDominance, 1)}%`,
      meta:
        global?.ethDominance === null || global?.ethDominance === undefined
          ? "CoinGecko"
          : `ETH ${formatNumber(global.ethDominance, 1)}%`,
    },
    {
      label: "Crypto fear & greed",
      value: fng ? String(fng.value) : "—",
      meta: fng ? fng.classification : "Alternative.me unavailable",
    },
  ];

  return `<div class="market-stats">${items
    .map(
      (item) => `
      <div class="market-stat">
        <div class="market-stat-label">${escapeHtml(item.label)}</div>
        <div class="market-stat-value">${escapeHtml(item.value)}</div>
        <div class="market-stat-meta">${escapeHtml(item.meta)}</div>
      </div>
    `
    )
    .join("")}</div>`;
}

export function render(root) {
  let destroyed = false;
  let query = state.ui.cryptoQuery || "";
  state.ui.cryptoQuery = "";
  let sort = state.ui.cryptoSort || "market_cap";
  let page = 1;
  let displayCurrency = state.baseCurrency;
  let loading = false;
  let loadSequence = 0;

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Explore",
      title: "Crypto markets",
      description:
        "Ranked crypto coverage from CoinGecko, shown in your selected display currency with source attribution and timestamps on every table.",
      actions: `
        <a class="btn btn-secondary" href="#/watchlist">${icon("star")} Watchlist</a>
        <button class="btn btn-primary" type="button" data-refresh-crypto>${icon("refresh-cw")} Refresh</button>
      `,
      meta: `<span class="page-meta-item">${icon("coins")} Market-cap ranking</span><span class="page-meta-item">${icon(
        "clock"
      )} Provider timestamps included</span>`,
    })}
    <div id="cryptoAlerts"></div>
    <div id="cryptoStats">${`<div class="skeleton" style="height:86px;border-radius:12px"></div>`}</div>
    <section class="page-section">
      <div class="card table-card">
        <div class="market-toolbar">
          <div class="market-toolbar-left">
            <div class="search-field">
              ${icon("search", "search-icon")}
              <input type="search" id="cryptoSearch" placeholder="Search name or symbol…" value="${escapeHtml(
                query
              )}" aria-label="Search crypto assets">
            </div>
            <select class="select" id="cryptoSort" aria-label="Sort crypto assets">
              <option value="market_cap"${sort === "market_cap" ? " selected" : ""}>Market cap</option>
              <option value="gainers"${sort === "gainers" ? " selected" : ""}>Top gainers</option>
              <option value="losers"${sort === "losers" ? " selected" : ""}>Top losers</option>
              <option value="volume"${sort === "volume" ? " selected" : ""}>Volume</option>
            </select>
            <select class="select" id="cryptoCurrency" aria-label="Display currency">
              ${CURRENCIES.map(
                (code) =>
                  `<option value="${code}"${code === displayCurrency ? " selected" : ""}>${code}</option>`
              ).join("")}
            </select>
          </div>
          <div class="market-toolbar-right">
            <span class="badge badge-outline">${escapeHtml(displayCurrency)} display</span>
            <a class="section-link" href="#/markets">All markets ${icon("arrow-right")}</a>
          </div>
        </div>
        <div id="cryptoTable"></div>
      </div>
    </section>
  `;
  mountIcons(root);

  function filteredRows() {
    const q = query.trim().toLowerCase();
    let rows = state.data.cryptoMarkets?.data?.items || [];
    rows = rows.filter(
      (item) =>
        !q || item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q)
    );
    if (sort === "gainers") {
      rows = [...rows].sort((a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity));
    } else if (sort === "losers") {
      rows = [...rows].sort((a, b) => (a.change24h ?? Infinity) - (b.change24h ?? Infinity));
    } else if (sort === "volume") {
      rows = [...rows].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    } else {
      rows = [...rows].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
    }
    return rows;
  }

  function tableHtml() {
    if (loading) {
      return `<div class="card-body"><div class="skeleton" style="height:320px"></div></div>`;
    }
    const items = state.data.cryptoMarkets?.data?.items || [];
    if (items.length === 0) {
      return statePanel({
        iconName: "coins",
        tone: "warning",
        title: "Crypto data is unavailable",
        copy: "CoinGecko did not return market rows for this display currency. No synthetic prices were inserted.",
        actions: `<button class="btn btn-secondary" type="button" data-retry-crypto>${icon(
          "refresh-cw"
        )} Retry</button>`,
      });
    }

    const rows = filteredRows();
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    page = Math.min(page, totalPages);
    const start = (page - 1) * PAGE_SIZE;
    const visible = rows.slice(start, start + PAGE_SIZE);

    const body = visible
      .map(
        (item) => `
        <tr class="is-clickable" data-crypto-row="${escapeHtml(item.id)}" tabindex="0">
          <td class="rank">${escapeHtml(String(item.rank ?? "—"))}</td>
          <td>
            <span class="asset-cell">
              ${assetIcon(item.image, item.symbol)}
              <span>
                <span class="asset-name">${escapeHtml(item.name)}</span><br>
                <span class="asset-symbol">${escapeHtml(item.symbol)}</span>
              </span>
            </span>
          </td>
          <td class="num">${escapeHtml(formatPrice(item.price, displayCurrency))}</td>
          <td class="num">${
            item.change24h === null
              ? "—"
              : `<span class="${item.change24h >= 0 ? "positive" : "negative"}">${escapeHtml(formatPercent(item.change24h))}</span>`
          }</td>
          <td class="num">${
            item.change7d === null
              ? "—"
              : `<span class="${item.change7d >= 0 ? "positive" : "negative"}">${escapeHtml(formatPercent(item.change7d))}</span>`
          }</td>
          <td class="num">${escapeHtml(
            item.marketCap === null ? "—" : formatCompactCurrency(item.marketCap, displayCurrency)
          )}</td>
          <td class="num">${escapeHtml(
            item.volume === null ? "—" : formatCompactCurrency(item.volume, displayCurrency)
          )}</td>
          <td class="text-right">
            <div class="row-actions">
              ${watchButton({
                type: "crypto",
                id: item.id,
                symbol: item.symbol,
                name: item.name,
                image: item.image,
                price: item.price,
                change: item.change24h,
                currency: displayCurrency,
                asOf: item.lastUpdated || "",
              })}
            </div>
          </td>
        </tr>
      `
      )
      .join("");

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Asset</th>
              <th scope="col" class="num">Price</th>
              <th scope="col" class="num">24h</th>
              <th scope="col" class="num">7d</th>
              <th scope="col" class="num">Market cap</th>
              <th scope="col" class="num">Volume</th>
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${
            body ||
            `<tr><td colspan="8"><span class="text-xs text-muted">No assets match “${escapeHtml(
              query
            )}”.</span></td></tr>`
          }</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Showing ${rows.length === 0 ? 0 : start + 1}–${Math.min(
          start + PAGE_SIZE,
          rows.length
        )} of ${rows.length} assets · Page ${page} of ${totalPages}</span>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm btn-secondary" type="button" data-crypto-page="${
            page - 1
          }" ${page <= 1 ? "disabled" : ""}>${icon("chevron-left")} Prev</button>
          <button class="btn btn-sm btn-secondary" type="button" data-crypto-page="${
            page + 1
          }" ${page >= totalPages ? "disabled" : ""}>Next ${icon("chevron-right")}</button>
        </div>
      </div>
      <div style="padding:0 14px 12px">${sourceNote(cryptoMeta(), {
        note: "Click a row for the interactive chart",
      })}</div>
    `;
  }

  function renderTable() {
    const container = document.getElementById("cryptoTable");
    if (!container) return;
    container.innerHTML = tableHtml();
    mountIcons(container);
  }

  function renderStats() {
    const container = document.getElementById("cryptoStats");
    if (!container) return;
    container.innerHTML = statsHtml();
    mountIcons(container);
  }

  function renderAlerts(errors) {
    const container = document.getElementById("cryptoAlerts");
    if (!container) return;
    const labels = {
      cryptoMarkets: "crypto market data",
      cryptoGlobal: "global crypto metrics",
      fearGreed: "crypto sentiment",
    };
    const failed = Array.from(
      new Set(Object.keys(errors || {}).map((key) => labels[key] || key))
    );
    container.innerHTML =
      failed.length === 0
        ? ""
        : `<div class="mb-4">${noteBanner({
            tone: "warning",
            iconName: "wifi-off",
            text: `Some crypto data is unavailable: ${failed.join(
              ", "
            )}. The dashboard shows an unavailable state instead of estimated values.`,
          })}</div>`;
  }

  async function loadCurrency(code, force = false) {
    const sequence = ++loadSequence;
    loading = true;
    renderStats();
    renderTable();
    const errors = await loadCryptoData(code, { force });
    if (destroyed || sequence !== loadSequence) return;
    loading = false;
    renderAlerts(errors);
    renderStats();
    renderTable();
  }

  const onSearch = (event) => {
    query = event.target.value;
    page = 1;
    renderTable();
  };

  const onSort = (event) => {
    sort = event.target.value;
    state.ui.cryptoSort = sort;
    page = 1;
    renderTable();
  };

  const onCurrency = (event) => {
    const code = String(event.target.value || "USD").toUpperCase();
    displayCurrency = code;
    setBaseCurrency(code);
    state.data.cryptoMarkets = null;
    page = 1;
    loadCurrency(code, false);
  };

  const onPage = (event) => {
    const button = event.target.closest("[data-crypto-page]");
    if (!button || button.disabled) return;
    page = Number(button.getAttribute("data-crypto-page")) || 1;
    renderTable();
  };

  const onRowClick = (event) => {
    if (event.target.closest("[data-watch-toggle]")) return;
    const row = event.target.closest("[data-crypto-row]");
    if (!row) return;
    openCryptoAsset(row.getAttribute("data-crypto-row"));
  };

  const onRowKeydown = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("[data-crypto-row]");
    if (!row) return;
    event.preventDefault();
    openCryptoAsset(row.getAttribute("data-crypto-row"));
  };

  async function refresh(force) {
    const button = root.querySelector("[data-refresh-crypto]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    await loadCurrency(displayCurrency, force);
    if (!destroyed && button) {
      button.disabled = false;
      button.innerHTML = `${icon("refresh-cw")} Refresh`;
      mountIcons(button);
    }
  }

  document.getElementById("cryptoSearch")?.addEventListener("input", onSearch);
  document.getElementById("cryptoSort")?.addEventListener("change", onSort);
  document.getElementById("cryptoCurrency")?.addEventListener("change", onCurrency);
  root.addEventListener("click", onPage);
  root.addEventListener("click", onRowClick);
  root.addEventListener("keydown", onRowKeydown);
  root.querySelector("[data-refresh-crypto]")?.addEventListener("click", () => refresh(true));

  const cached = state.data.cryptoMarkets;
  const cachedCurrency = cached?.data?.currency;
  if (cached && cachedCurrency === displayCurrency) {
    renderStats();
    renderTable();
  }
  if (cached && cachedCurrency !== displayCurrency) {
    state.data.cryptoMarkets = null;
  }
  loadCurrency(displayCurrency, false);

  return () => {
    destroyed = true;
    loadSequence += 1;
    root.removeEventListener("click", onPage);
    root.removeEventListener("click", onRowClick);
    root.removeEventListener("keydown", onRowKeydown);
  };
}
