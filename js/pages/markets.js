/* ============================================================
   Markets
   ============================================================ */

import {
  escapeHtml,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from "../core/format.js";
import { state } from "../core/store.js";
import {
  assetIcon,
  delta,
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
  globalData,
  globalMeta,
  loadIndicesData,
  loadMarketsData,
} from "../core/dashboard.js";
import { openCryptoAsset } from "../core/asset-detail.js";

const FX_ORDER = [
  "EUR",
  "GBP",
  "JPY",
  "IDR",
  "CNY",
  "AUD",
  "CAD",
  "CHF",
  "SGD",
  "HKD",
  "INR",
  "KRW",
  "MYR",
  "THB",
  "PHP",
  "VND",
];

function statsHtml() {
  const global = globalData();
  const meta = globalMeta();
  const stats = [
    {
      label: "Total market cap",
      value: global?.marketCap === null || global?.marketCap === undefined ? "—" : formatCompactCurrency(global.marketCap, "USD"),
      meta:
        global?.marketCapChange24h === null || global?.marketCapChange24h === undefined
          ? "Global crypto"
          : `24h ${formatPercent(global.marketCapChange24h)}`,
    },
    {
      label: "24h volume",
      value: global?.volume === null || global?.volume === undefined ? "—" : formatCompactCurrency(global.volume, "USD"),
      meta: "Global spot volume",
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
      label: "Active assets",
      value:
        global?.activeCryptocurrencies === null || global?.activeCryptocurrencies === undefined
          ? "—"
          : formatNumber(global.activeCryptocurrencies, 0),
      meta:
        global?.markets === null || global?.markets === undefined
          ? "Tracked by CoinGecko"
          : `${formatNumber(global.markets, 0)} markets`,
    },
  ];

  return `
    <div class="market-stats">
      ${stats
        .map(
          (stat) => `
        <div class="market-stat">
          <div class="market-stat-label">${escapeHtml(stat.label)}</div>
          <div class="market-stat-value">${escapeHtml(stat.value)}</div>
          <div class="market-stat-meta">${escapeHtml(stat.meta)}</div>
        </div>
      `
        )
        .join("")}
    </div>
    <div class="mt-2">${meta ? sourceNote(meta) : ""}</div>
  `;
}

function fxPerformanceMap() {
  const map = new Map();
  const rows = state.data.fxHistory?.data?.performance || [];
  rows.forEach((row) => map.set(row.code, row));
  return map;
}

function renderFxRows(query = "") {
  const fx = state.data.fx;
  if (!fx?.data?.rates) {
    return statePanel({
      iconName: "banknote",
      tone: "warning",
      title: "Currency rates are unavailable",
      copy: "ExchangeRate-API did not return usable reference rates. No estimated rates have been substituted.",
      actions: `<button class="btn btn-secondary" type="button" data-retry-tab>${icon(
        "refresh-cw"
      )} Retry</button>`,
    });
  }

  const rates = fx.data.rates;
  const performance = fxPerformanceMap();
  const normalizedQuery = query.trim().toUpperCase();
  const codes = FX_ORDER.filter((code) => rates[code] !== undefined).filter(
    (code) => !normalizedQuery || code.includes(normalizedQuery)
  );

  const rows = codes
    .map((code) => {
      const rate = Number(rates[code]);
      const change = performance.get(code)?.change7d;
      return `
        <tr>
          <td>
            <span class="asset-cell">
              <span class="asset-icon asset-icon-sm" aria-hidden="true">${escapeHtml(code.slice(0, 2))}</span>
              <span>
                <span class="asset-name">USD / ${escapeHtml(code)}</span>
                <span class="asset-symbol">1 ${escapeHtml(code)} = ${escapeHtml(
                  formatNumber(1 / rate, rate > 1 ? 4 : 2)
                )} USD</span>
              </span>
            </span>
          </td>
          <td class="num">${escapeHtml(formatNumber(rate, rate < 1 ? 4 : 2))}</td>
          <td class="num">${change === undefined ? "—" : delta(change)}</td>
          <td class="col-muted">${escapeHtml(
            fx.meta?.asOf ? formatRelativeTime(fx.meta.asOf) : "—"
          )}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <div class="card table-card">
      <div class="market-toolbar">
        <div class="market-toolbar-left">
          <span class="badge badge-outline">${icon("banknote")} USD reference rates</span>
          <span class="text-xs text-muted">${codes.length} currencies</span>
        </div>
        <div class="market-toolbar-right">
          <a class="btn btn-sm btn-secondary" href="#/currencies">${icon("arrow-left-right")} Open converter</a>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Pair</th>
              <th scope="col" class="num">Rate</th>
              <th scope="col" class="num">7d</th>
              <th scope="col">Updated</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>1 USD converted into each currency</span>
        ${sourceNote(fx.meta, { note: "ECB series via Frankfurter for 7d change" })}
      </div>
      ${state.data.fxHistory?.meta ? `<div class="px-3" style="padding:0 14px 12px">${sourceNote(
        state.data.fxHistory.meta
      )}</div>` : ""}
    </div>
  `;
}

function renderIndexRows() {
  if (!state.stockKey) {
    return statePanel({
      iconName: "key-round",
      title: "Index quotes need a provider key",
      copy: "Index data is not available from fixed public endpoints. Add your own Finnhub API key in Settings to request index quotes or their ETF proxies.",
      actions: `<a class="btn btn-primary" href="#/settings">${icon("settings-2")} Open Settings</a>`,
    });
  }

  const indices = state.data.indices;
  if (!indices?.data?.items?.length) {
    if (state.providers.stocks.status === "error") {
      return statePanel({
        iconName: "cloud-off",
        tone: "warning",
        title: "Index quotes are unavailable",
        copy: `${state.providers.stocks.error || "Finnhub did not return index quotes."} Your Finnhub plan may not include these symbols. No proxy values are invented.`,
        actions: `<button class="btn btn-secondary" type="button" data-retry-tab>${icon(
          "refresh-cw"
        )} Retry</button>`,
      });
    }
    return `<div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>`;
  }

  const rows = indices.data.items
    .map(
      (item) => `
      <tr>
        <td>
          <span class="asset-cell">
            <span class="asset-icon asset-icon-sm" aria-hidden="true">${escapeHtml(
              item.symbol.replace("^", "").slice(0, 3)
            )}</span>
            <span>
              <span class="asset-name">${escapeHtml(item.label)}</span>
              <span class="asset-symbol">${escapeHtml(item.symbol)}${
                item.proxy ? " · ETF proxy" : ""
              }</span>
            </span>
          </span>
        </td>
        <td class="num">${escapeHtml(formatNumber(item.price, 2))}</td>
        <td class="num">${delta(item.changePercent)}</td>
        <td class="col-muted">${escapeHtml(item.source || "Finnhub")} · ${escapeHtml(
          formatRelativeTime(item.asOf)
        )}</td>
      </tr>
    `
    )
    .join("");

  return `
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Index</th>
              <th scope="col" class="num">Value</th>
              <th scope="col" class="num">24h</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>ETF proxies are labelled when the index symbol itself is unavailable</span>
        ${sourceNote(indices.meta)}
      </div>
    </div>
  `;
}

export function render(root) {
  let destroyed = false;
  let marketsQuery = "";
  let marketsSort = "market_cap";
  let indicesRequested = false;

  if (state.ui.cryptoQuery) {
    marketsQuery = state.ui.cryptoQuery;
    state.ui.cryptoQuery = "";
  }

  const validTabs = ["crypto", "currencies", "indexes"];
  if (!validTabs.includes(state.ui.marketTab)) state.ui.marketTab = "crypto";

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Explore",
      title: "Markets",
      description:
        "Crypto, currency and index coverage in one place. Each view exposes its provider and last-updated time instead of hiding data gaps.",
      actions: `
        <a class="btn btn-secondary" href="#/crypto">${icon("coins")} Crypto ranking</a>
        <button class="btn btn-primary" type="button" data-refresh-markets>${icon("refresh-cw")} Refresh</button>
      `,
      meta: `<span class="page-meta-item">${icon("database")} Quotes in ${escapeHtml(
        state.baseCurrency
      )}</span><span class="page-meta-item">${icon("clock")} Cached data is labelled</span>`,
    })}
    <div id="marketsAlerts"></div>
    <div id="marketsStats">${`<div class="skeleton" style="height:86px;border-radius:12px"></div>`}</div>
    <section class="page-section">
      <div class="section-tabs-row">
        <div class="tabs" role="tablist" aria-label="Market views" id="marketsTabs">
          <button class="tab" type="button" role="tab" data-market-tab="crypto" aria-selected="${
            state.ui.marketTab === "crypto" ? "true" : "false"
          }">Crypto</button>
          <button class="tab" type="button" role="tab" data-market-tab="currencies" aria-selected="${
            state.ui.marketTab === "currencies" ? "true" : "false"
          }">Currencies</button>
          <button class="tab" type="button" role="tab" data-market-tab="indexes" aria-selected="${
            state.ui.marketTab === "indexes" ? "true" : "false"
          }">Indexes</button>
        </div>
        <span class="text-xs text-muted">Provider timestamps are shown below each table</span>
      </div>
      <div id="marketsTabContent">
        <div class="skeleton" style="height:360px;border-radius:12px"></div>
      </div>
    </section>
  `;
  mountIcons(root);

  function renderAlerts(errors) {
    const container = document.getElementById("marketsAlerts");
    if (!container) return;
    const labels = {
      cryptoMarkets: "crypto market data",
      cryptoGlobal: "global crypto metrics",
      fx: "currency rates",
      fxHistory: "FX history",
      indices: "index quotes",
    };
    const failed = Array.from(
      new Set(
        Object.keys(errors || {})
          .filter((key) => key !== "indices" || state.stockKey)
          .map((key) => labels[key] || key)
      )
    );
    container.innerHTML =
      failed.length === 0
        ? ""
        : `<div class="mb-4">${noteBanner({
            tone: "warning",
            iconName: "wifi-off",
            text: `Some market data is unavailable: ${failed.join(
              ", "
            )}. Affected tabs show an unavailable state or cached data with its timestamp.`,
          })}</div>`;
  }

  function renderStats() {
    const container = document.getElementById("marketsStats");
    if (!container) return;
    container.innerHTML = statsHtml();
    mountIcons(container);
  }

  function cryptoRowsHtml() {
    const q = marketsQuery.trim().toLowerCase();
    let rows = state.data.cryptoMarkets?.data?.items || [];
    rows = rows.filter(
      (item) =>
        !q || item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q)
    );

    if (marketsSort === "gainers") {
      rows = [...rows].sort((a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity));
    } else if (marketsSort === "losers") {
      rows = [...rows].sort((a, b) => (a.change24h ?? Infinity) - (b.change24h ?? Infinity));
    } else if (marketsSort === "volume") {
      rows = [...rows].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    } else {
      rows = [...rows].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
    }

    rows = rows.slice(0, 30);
    return rows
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
          <td class="num">${escapeHtml(formatPrice(item.price, state.baseCurrency))}</td>
          <td class="num">${
            item.change24h === null ? "—" : `<span class="${item.change24h >= 0 ? "positive" : "negative"}">${escapeHtml(formatPercent(item.change24h))}</span>`
          }</td>
          <td class="num">${
            item.change7d === null ? "—" : `<span class="${item.change7d >= 0 ? "positive" : "negative"}">${escapeHtml(formatPercent(item.change7d))}</span>`
          }</td>
          <td class="num">${escapeHtml(
            item.marketCap === null ? "—" : formatCompactCurrency(item.marketCap, "USD")
          )}</td>
          <td class="num">${escapeHtml(
            item.volume === null ? "—" : formatCompactCurrency(item.volume, "USD")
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
                currency: state.baseCurrency,
                asOf: item.lastUpdated || "",
              })}
            </div>
          </td>
        </tr>
      `
      )
      .join("");
  }

  function cryptoTableHtml() {
    const all = state.data.cryptoMarkets?.data?.items || [];
    const rows = cryptoRowsHtml();
    if (all.length === 0) {
      return statePanel({
        iconName: "coins",
        tone: "warning",
        title: "Crypto market data is unavailable",
        copy: "CoinGecko did not return market rows. No placeholder prices have been created.",
        actions: `<button class="btn btn-secondary" type="button" data-retry-tab>${icon(
          "refresh-cw"
        )} Retry</button>`,
      });
    }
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
            rows ||
            `<tr><td colspan="8"><span class="text-xs text-muted">No assets match “${escapeHtml(
              marketsQuery
            )}”.</span></td></tr>`
          }</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Showing ${rows ? Math.min(30, all.filter((item) => {
          const q = marketsQuery.trim().toLowerCase();
          return !q || item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q);
        }).length) : 0} of ${all.length} assets</span>
        ${sourceNote(cryptoMeta())}
      </div>
    `;
  }

  function refreshCryptoTable() {
    const container = document.getElementById("marketsCryptoTable");
    if (!container) return;
    container.innerHTML = cryptoTableHtml();
    mountIcons(container);
  }

  function renderCryptoTab() {
    const meta = cryptoMeta();
    return `
      <div class="card table-card">
        <div class="market-toolbar">
          <div class="market-toolbar-left">
            <div class="search-field">
              ${icon("search", "search-icon")}
              <input type="search" id="marketsCryptoSearch" placeholder="Filter crypto by name or symbol…" value="${escapeHtml(
                marketsQuery
              )}" aria-label="Filter crypto assets">
            </div>
            <select class="select" id="marketsCryptoSort" aria-label="Sort crypto assets">
              <option value="market_cap"${marketsSort === "market_cap" ? " selected" : ""}>Market cap</option>
              <option value="gainers"${marketsSort === "gainers" ? " selected" : ""}>Top gainers</option>
              <option value="losers"${marketsSort === "losers" ? " selected" : ""}>Top losers</option>
              <option value="volume"${marketsSort === "volume" ? " selected" : ""}>Volume</option>
            </select>
          </div>
          <div class="market-toolbar-right">
            <span class="badge badge-outline">${escapeHtml(state.baseCurrency)}</span>
            <a class="section-link" href="#/crypto">Full ranking ${icon("arrow-right")}</a>
          </div>
        </div>
        <div id="marketsCryptoTable">${cryptoTableHtml()}</div>
      </div>
      ${meta ? `<div class="mt-2">${sourceNote(meta, { note: "Click any row for the asset chart" })}</div>` : ""}
    `;
  }

  function renderCurrenciesTab() {
    return renderFxRows();
  }

  function renderIndexesTab() {
    return renderIndexRows();
  }

  function renderTabContent() {
    const container = document.getElementById("marketsTabContent");
    if (!container) return;
    const tab = state.ui.marketTab;
    container.innerHTML =
      tab === "currencies"
        ? renderCurrenciesTab()
        : tab === "indexes"
          ? renderIndexesTab()
          : renderCryptoTab();
    mountIcons(container);

    if (tab === "crypto") {
      const search = document.getElementById("marketsCryptoSearch");
      const sort = document.getElementById("marketsCryptoSort");
      search?.addEventListener("input", () => {
        marketsQuery = search.value;
        refreshCryptoTable();
      });
      sort?.addEventListener("change", () => {
        marketsSort = sort.value;
        refreshCryptoTable();
      });
    }

    container.querySelectorAll("[data-retry-tab]").forEach((button) => {
      button.addEventListener("click", () => refreshAll(true));
    });

    if (tab === "indexes" && state.stockKey && !indicesRequested) {
      indicesRequested = true;
      const hasData = Boolean(state.data.indices);
      if (!hasData) {
        loadIndicesData()
          .then(() => {
            if (!destroyed && state.ui.marketTab === "indexes") renderTabContent();
          })
          .catch(() => {
            if (!destroyed && state.ui.marketTab === "indexes") renderTabContent();
          });
      }
    }
  }

  function renderTabs() {
    document.querySelectorAll("[data-market-tab]").forEach((button) => {
      button.setAttribute(
        "aria-selected",
        button.getAttribute("data-market-tab") === state.ui.marketTab ? "true" : "false"
      );
    });
  }

  function renderAll(errors) {
    renderAlerts(errors);
    renderStats();
    renderTabs();
    renderTabContent();
  }

  async function refreshAll(force) {
    const button = root.querySelector("[data-refresh-markets]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    try {
      const marketErrors = await loadMarketsData({ force });
      const indexErrors = state.stockKey ? await loadIndicesData({ force }) : {};
      if (destroyed) return;
      indicesRequested = true;
      renderAll({ ...marketErrors, ...indexErrors });    } finally {
      if (!destroyed && button) {
        button.disabled = false;
        button.innerHTML = `${icon("refresh-cw")} Refresh`;
        mountIcons(button);
      }
    }
  }

  const onTabClick = (event) => {
    const button = event.target.closest("[data-market-tab]");
    if (!button) return;
    const tab = button.getAttribute("data-market-tab");
    if (!validTabs.includes(tab) || tab === state.ui.marketTab) return;
    state.ui.marketTab = tab;
    renderTabs();
    renderTabContent();
  };

  const onCryptoRow = (event) => {
    if (event.target.closest("[data-watch-toggle]")) return;
    const row = event.target.closest("[data-crypto-row]");
    if (!row) return;
    openCryptoAsset(row.getAttribute("data-crypto-row"));
  };

  const onCryptoKeydown = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("[data-crypto-row]");
    if (!row) return;
    event.preventDefault();
    openCryptoAsset(row.getAttribute("data-crypto-row"));
  };

  root.addEventListener("click", onTabClick);
  root.addEventListener("click", onCryptoRow);
  root.addEventListener("keydown", onCryptoKeydown);
  root.querySelector("[data-refresh-markets]")?.addEventListener("click", () => refreshAll(true));

  const hasCached = Boolean(state.data.cryptoMarkets);
  if (hasCached) renderAll({});

  refreshAll(false);

  return () => {
    destroyed = true;
    root.removeEventListener("click", onTabClick);
    root.removeEventListener("click", onCryptoRow);
    root.removeEventListener("keydown", onCryptoKeydown);
  };
}
