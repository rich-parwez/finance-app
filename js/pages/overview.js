/* ============================================================
   Overview
   ============================================================ */

import {
  escapeHtml,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from "../core/format.js";
import {
  dismissOnboarding,
  on,
  setChartPreference,
  state,
} from "../core/store.js";
import {
  assetIcon,
  delta,
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  skeletonMetrics,
  sourceNote,
  statePanel,
  watchButton,
} from "../core/components.js";
import {
  createPriceChart,
  createSparkline,
  destroyChart,
} from "../core/charts.js";
import {
  cryptoItems,
  cryptoMeta,
  fearGreedData,
  fxSnapshot,
  globalData,
  loadChart,
  loadOverviewData,
  loadNewsData,
  overviewMetrics,
  refreshWatchlistQuotes,
  topMovers,
} from "../core/dashboard.js";
import {
  registerArticles,
  renderFeature,
  renderListItem,
} from "../core/news.js";

const RANGE_LABELS = ["1D", "1W", "1M", "1Y"];
const METRIC_ICONS = {
  "market-cap": "coins",
  volume: "activity",
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function dateLabel() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

function renderMetric(metric) {
  const asset = metric.assetId ? cryptoItems().find((item) => item.id === metric.assetId) : null;
  const valueText =
    metric.value === null || metric.value === undefined
      ? "—"
      : metric.format === "compact"
        ? formatCompactCurrency(metric.value, metric.currency)
        : formatPrice(metric.value, metric.currency);

  const spark =
    Array.isArray(metric.sparkline) && metric.sparkline.length >= 2
      ? `<div class="sparkline ${metric.direction}"><canvas data-spark-id="${escapeHtml(
          metric.id
        )}" aria-hidden="true"></canvas></div>`
      : "";

  const trigger = metric.assetId
    ? ` data-chart-asset="${escapeHtml(metric.assetId)}" role="button" tabindex="0" aria-label="Show ${escapeHtml(
        metric.label
      )} chart"`
    : "";

  return `
    <article class="metric-card"${trigger}>
      <div class="metric-top">
        <span class="metric-label">
          ${asset ? assetIcon(asset.image, asset.symbol) : icon(METRIC_ICONS[metric.id] || "bar-chart-3")}
          ${escapeHtml(metric.label)}
        </span>
        ${metric.change === null || metric.change === undefined ? "" : delta(metric.change)}
      </div>
      <div class="metric-value">
        <strong>${escapeHtml(valueText)}</strong>
        ${metric.change === null || metric.change === undefined ? "" : `<small>${escapeHtml(metric.changeLabel || "")}</small>`}
      </div>
      <div class="metric-bottom">
        <span class="metric-meta">${escapeHtml(metric.meta)}</span>
        ${spark}
      </div>
    </article>
  `;
}

function renderPulse() {
  const items = cryptoItems();
  const { gainers, losers } = topMovers(items, 3);
  const fng = fearGreedData();
  const fx = fxSnapshot(["EUR", "GBP", "JPY"]);
  const marketMeta = cryptoMeta();

  function moverRows(rows) {
    if (rows.length === 0) {
      return `<p class="text-xs text-muted">No 24h mover data available.</p>`;
    }
    return rows
      .map(
        (item) => `
        <button class="mover-row" type="button" data-chart-asset="${escapeHtml(item.id)}">
          ${assetIcon(item.image, item.symbol, "sm")}
          <span class="mover-copy">
            <span class="mover-symbol">${escapeHtml(item.symbol)}</span>
            <span class="mover-name">${escapeHtml(item.name)}</span>
          </span>
          <span class="mover-price">${escapeHtml(
            formatPrice(item.price, state.baseCurrency)
          )}<br><span class="${item.change24h >= 0 ? "positive" : "negative"}">${escapeHtml(
            formatPercent(item.change24h)
          )}</span></span>
        </button>
      `
      )
      .join("");
  }

  const fngBlock = fng
    ? `
      <div class="pulse-block">
        <div class="pulse-label">
          <span>Crypto fear &amp; greed</span>
          <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">Source</a>
        </div>
        <div class="fng-block">
          <span class="fng-value">${escapeHtml(String(fng.value))}</span>
          <div class="fng-copy">
            <div class="fng-classification">${escapeHtml(fng.classification)}</div>
            <div class="fng-meta">${escapeHtml(
              fng.previousValue !== null ? `Previous ${fng.previousValue}` : "Crypto-specific index"
            )} · ${escapeHtml(formatRelativeTime(fng.asOf))}</div>
          </div>
        </div>
        <div class="fng-gauge" role="img" aria-label="Fear and greed index ${escapeHtml(
          String(fng.value)
        )} out of 100">
          <span class="fng-marker" style="left:${Math.max(0, Math.min(100, fng.value))}%"></span>
        </div>
      </div>
    `
    : `
      <div class="pulse-block">
        <div class="pulse-label">Crypto fear &amp; greed</div>
        <p class="text-xs text-muted">Sentiment data is currently unavailable.</p>
      </div>
    `;

  const fxRows =
    fx.length > 0
      ? fx
          .map(
            (row) => `
          <div class="mover-row">
            <span class="mover-symbol">USD / ${escapeHtml(row.code)}</span>
            <span class="grow"></span>
            <span class="mover-price">${escapeHtml(
              formatNumber(row.rate, row.rate < 1 ? 4 : 2)
            )}</span>
          </div>
        `
          )
          .join("")
      : `<p class="text-xs text-muted">Currency rates are currently unavailable.</p>`;

  const fxMeta = state.data.fx?.meta;

  return `
    <div class="card-header">
      <div>
        <h2 class="card-title">Market pulse</h2>
        <p class="card-subtitle">24-hour crypto movers and reference rates</p>
      </div>
      <a class="section-link" href="#/markets">Explore ${icon("arrow-right")}</a>
    </div>
    <div class="card-body">
      <div class="pulse-block">
        <div class="pulse-label"><span>Top gainers</span><span>24h</span></div>
        <div class="mover-list">${moverRows(gainers)}</div>
      </div>
      <div class="pulse-block">
        <div class="pulse-label"><span>Top losers</span><span>24h</span></div>
        <div class="mover-list">${moverRows(losers)}</div>
      </div>
      ${fngBlock}
      <div class="pulse-block">
        <div class="pulse-label">
          <span>USD reference rates</span>
          <a href="#/currencies">Convert</a>
        </div>
        <div class="mover-list">${fxRows}</div>
      </div>
    </div>
    <div class="card-footer" style="display:grid;gap:5px">
      ${marketMeta ? sourceNote(marketMeta) : ""}
      ${state.data.fearGreed?.meta ? sourceNote(state.data.fearGreed.meta) : ""}
      ${fxMeta ? sourceNote(fxMeta) : ""}
    </div>
  `;
}

function watchlistRows() {
  return state.watchlist.map((entry) => {
    if (entry.type === "crypto") {
      const live = cryptoItems().find((item) => item.id === entry.id);
      const price = live?.price ?? entry.quote?.price ?? null;
      const change = live?.change24h ?? entry.quote?.change24h ?? null;
      const currency = live ? state.baseCurrency : entry.quote?.currency || state.baseCurrency;
      const asOf = live?.lastUpdated || entry.quote?.asOf || null;
      const source = live ? "CoinGecko" : entry.quote?.source || "";
      return {
        type: "crypto",
        id: entry.id,
        symbol: entry.symbol,
        name: entry.name,
        image: live?.image || entry.image,
        price,
        change,
        currency,
        asOf,
        source,
      };
    }
    const quote = entry.quote;
    return {
      type: "stock",
      id: entry.id,
      symbol: entry.symbol,
      name: entry.name,
      image: entry.image,
      price: quote?.price ?? null,
      change: quote?.change24h ?? null,
      currency: quote?.currency || "USD",
      asOf: quote?.asOf || null,
      source: quote?.source || (state.stockKey ? "Finnhub" : "Add a Finnhub key"),
    };
  });
}

function renderWatchlistPreview() {
  const rows = watchlistRows();
  if (rows.length === 0) {
    return `
      <div class="section-head">
        <div>
          <h2 class="section-title">${icon("star")} Watchlist</h2>
          <p class="section-subtitle">Track the assets that matter to you</p>
        </div>
      </div>
      <div class="card">
        <div class="card-body">
          ${statePanel({
            iconName: "star",
            title: "Your watchlist is empty",
            copy: "Save assets from Markets, Crypto or Stocks to see them here with the latest available quote.",
            actions: `<a class="btn btn-primary" href="#/markets">${icon("line-chart")} Browse markets</a>`,
          })}
        </div>
      </div>
    `;
  }

  const tableRows = rows
    .map(
      (row) => `
      <tr>
        <td>
          <span class="asset-cell">
            ${assetIcon(row.image, row.symbol)}
            <span>
              <span class="asset-name">${escapeHtml(row.name)}</span><br>
              <span class="asset-symbol">${escapeHtml(row.symbol)}</span>
            </span>
          </span>
        </td>
        <td class="num">${
          row.price === null ? `<span class="unavailable-inline">${icon("cloud-off")} n/a</span>` : escapeHtml(formatPrice(row.price, row.currency))
        }</td>
        <td class="num">${
          row.change === null ? "—" : `<span class="${row.change >= 0 ? "positive" : "negative"}">${escapeHtml(formatPercent(row.change))}</span>`
        }</td>
        <td class="col-muted">${escapeHtml(row.source || "—")}${
          row.asOf ? ` · <span title="${escapeHtml(row.asOf)}">${escapeHtml(formatRelativeTime(row.asOf))}</span>` : ""
        }</td>
        <td class="text-right">
          <div class="row-actions">
            ${watchButton({
              type: row.type,
              id: row.id,
              symbol: row.symbol,
              name: row.name,
              image: row.image,
              price: row.price,
              change: row.change,
              currency: row.currency,
              asOf: row.asOf,
            })}
          </div>
        </td>
      </tr>
    `
    )
    .join("");

  return `
    <div class="section-head">
      <div>
        <h2 class="section-title">${icon("star")} Watchlist</h2>
        <p class="section-subtitle">${rows.length} tracked asset${rows.length === 1 ? "" : "s"}</p>
      </div>
      <a class="section-link" href="#/watchlist">View all ${icon("arrow-right")}</a>
    </div>
    <div class="card watchlist-preview">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Asset</th>
              <th scope="col" class="num">Price</th>
              <th scope="col" class="num">24h</th>
              <th scope="col">Source</th>
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Crypto quotes in ${escapeHtml(state.baseCurrency)}. Stock quotes as reported by Finnhub.</span>
        <span>Timestamps are per provider</span>
      </div>
    </div>
  `;
}

function renderNews() {
  const news = state.data.news;
  if (!news?.data?.articles?.length) {
    const message =
      news?.meta?.status === "stale"
        ? "The publisher feed is temporarily unavailable and no cached headlines are available."
        : "Headlines could not be loaded from the publisher feed right now.";
    return `
      <div class="section-head">
        <div>
          <h2 class="section-title">${icon("newspaper")} Latest headlines</h2>
          <p class="section-subtitle">MarketWatch top stories</p>
        </div>
        <a class="section-link" href="#/news">All news ${icon("arrow-right")}</a>
      </div>
      ${statePanel({
        iconName: "newspaper",
        tone: "warning",
        title: "News is unavailable",
        copy: message,
        actions: `<button class="btn btn-secondary" type="button" data-retry-news>${icon(
          "refresh-cw"
        )} Retry headlines</button>`,
      })}
    `;
  }

  const articles = news.data.articles;
  registerArticles(articles);
  const feature = articles[0];
  const list = articles.slice(1, 5);

  return `
    <div class="section-head">
      <div>
        <h2 class="section-title">${icon("newspaper")} Latest headlines</h2>
        <p class="section-subtitle">Selected from the MarketWatch top stories feed</p>
      </div>
      <a class="section-link" href="#/news">All news ${icon("arrow-right")}</a>
    </div>
    <div class="grid dashboard-news">
      ${renderFeature(feature)}
      <div class="news-list">${list.map(renderListItem).join("")}</div>
    </div>
    <div style="margin-top:10px">${sourceNote(news.meta)}</div>
  `;
}

function renderHighlights() {
  const indices = state.data.indices?.data?.items || [];
  const fx = fxSnapshot(["EUR", "GBP", "JPY", "IDR"]);
  const hasKey = Boolean(state.stockKey);

  const indexRows = indices
    .map(
      (item) => `
      <div class="highlight-row">
        <div class="highlight-copy">
          <div class="highlight-title">${escapeHtml(item.label)}</div>
          <div class="highlight-sub">${escapeHtml(item.symbol)}${
            item.proxy ? " · ETF proxy" : ""
          }</div>
        </div>
        <div class="highlight-value">
          <div class="num">${escapeHtml(formatNumber(item.price, 2))}</div>
          ${delta(item.changePercent)}
        </div>
      </div>
    `
    )
    .join("");

  const fxRows = fx
    .map(
      (row) => `
      <div class="highlight-row">
        <div class="highlight-copy">
          <div class="highlight-title">USD / ${escapeHtml(row.code)}</div>
          <div class="highlight-sub">Reference rate</div>
        </div>
        <div class="highlight-value">
          <div class="num">${escapeHtml(formatNumber(row.rate, row.rate < 1 ? 4 : 2))}</div>
        </div>
      </div>
    `
    )
    .join("");

  return `
    <div class="section-head">
      <div>
        <h2 class="section-title">${icon("sparkles")} Market highlights</h2>
        <p class="section-subtitle">Indexes, reference rates and provider coverage</p>
      </div>
    </div>
    <div class="card">
      <div class="card-body">
        ${
          indexRows
            ? `<div class="pulse-label">Major indexes</div><div class="highlight-list">${indexRows}</div>`
            : ""
        }
        ${
          !hasKey
            ? `<div class="note-banner is-info" style="margin:${indexRows ? "12px 0" : "0 0 12px"}">
                ${icon("info")}
                <span>Index quotes require a Finnhub API key. Add your key in Settings to unlock index and stock coverage.</span>
              </div>`
            : ""
        }
        <div class="pulse-label" style="margin-top:${indexRows || !hasKey ? "12px" : "0"}">USD reference rates</div>
        <div class="highlight-list">${fxRows || `<p class="text-xs text-muted">Currency data unavailable.</p>`}</div>
      </div>
      <div class="card-footer" style="display:grid;gap:5px">
        ${state.data.indices?.meta ? sourceNote(state.data.indices.meta) : ""}
        ${state.data.fx?.meta ? sourceNote(state.data.fx.meta) : ""}
      </div>
    </div>
  `;
}

export function render(root) {
  let destroyed = false;
  let chartCanvas = null;
  let chartSequence = 0;
  let chartAssetId = state.chartAsset;

  const items = cryptoItems();
  if (!items.some((item) => item.id === chartAssetId)) {
    chartAssetId = items.find((item) => item.id === "bitcoin")?.id || items[0]?.id || "bitcoin";
  }

  root.innerHTML = `
    ${pageHeader({
      eyebrow: `Overview · ${dateLabel()}`,
      title: `${greeting()}.`,
      description: "A current view of crypto markets, currency references and the headlines shaping the session, with explicit source timestamps.",
      actions: `
        <a class="btn btn-secondary" href="#/markets">${icon("line-chart")} Open markets</a>
        <button class="btn btn-primary" type="button" data-refresh-overview>${icon("refresh-cw")} Refresh data</button>
      `,
      meta: `<span class="page-meta-item">${icon("clock")} Every data point carries a source and timestamp</span>`,
    })}
    <div id="overviewAlerts"></div>
    <div id="overviewOnboarding"></div>
    <div id="overviewMetrics">${skeletonMetrics(4)}</div>
    <section class="page-section">
      <div class="grid dashboard-main">
        <div id="overviewChartCard" class="card chart-card">
          <div class="card-body">${`<div class="skeleton skeleton-chart" style="height:330px"></div>`}</div>
        </div>
        <aside class="card pulse-card" id="overviewPulse">
          <div class="card-body"><div class="skeleton" style="height:360px"></div></div>
        </aside>
      </div>
    </section>
    <section class="page-section" id="overviewWatchlist"></section>
    <section class="page-section" id="overviewNews"></section>
    <section class="page-section" id="overviewHighlights"></section>
  `;
  mountIcons(root);

  function renderOnboarding() {
    const container = document.getElementById("overviewOnboarding");
    if (!container) return;
    if (state.onboardingDismissed) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = `
      <div class="onboarding">
        <span class="onboarding-icon">${icon("compass")}</span>
        <div class="onboarding-copy">
          <div class="onboarding-title">Get the most out of Tickr</div>
          <div class="onboarding-text">Build a watchlist, add a Finnhub key for stock and index quotes, and keep an eye on source timestamps.</div>
          <div class="onboarding-steps">
            <span class="onboarding-step">${icon("check")} Live crypto and FX</span>
            <span class="onboarding-step">${icon("check")} Explicit source timestamps</span>
            <span class="onboarding-step">${icon(state.stockKey ? "check" : "key-round")} ${
              state.stockKey ? "Finnhub connected" : "Add Finnhub key"
            }</span>
          </div>
        </div>
        <a class="btn btn-sm btn-secondary" href="#/settings">${icon("settings-2")} Setup</a>
        <button class="icon-btn onboarding-close" type="button" data-dismiss-onboarding aria-label="Dismiss onboarding">
          ${icon("x")}
        </button>
      </div>
    `;
    mountIcons(container);
    container.querySelector("[data-dismiss-onboarding]")?.addEventListener("click", () => {
      dismissOnboarding();
      container.innerHTML = "";
    });
  }

  function renderAlerts(errors) {
    const container = document.getElementById("overviewAlerts");
    if (!container) return;
    const labels = {
      cryptoMarkets: "crypto market data",
      cryptoGlobal: "global crypto metrics",
      fx: "currency rates",
      fxHistory: "historical FX",
      news: "news headlines",
      fearGreed: "crypto sentiment",
      indices: "index quotes",
    };
    const failed = Object.entries(errors || {})
      .filter(([key]) => key !== "indices" || state.stockKey)
      .map(([key]) => labels[key] || key);
    if (failed.length === 0) {
      container.innerHTML = "";
      return;
    }
    const unique = Array.from(new Set(failed));
    container.innerHTML = `<div class="mb-4">${noteBanner({
      tone: "warning",
      iconName: "wifi-off",
      text: `Some live data is unavailable: ${unique.join(", ")}. Affected sections show an honest unavailable state or cached data with its original timestamp.`,
    })}</div>`;
  }

  function renderMetrics() {
    const container = document.getElementById("overviewMetrics");
    if (!container) return;
    const metrics = overviewMetrics();
    if (!metrics.some((metric) => metric.value !== null)) {
      container.innerHTML = statePanel({
        iconName: "cloud-off",
        tone: "warning",
        title: "Market data is unavailable",
        copy: "CoinGecko did not return usable market data. No placeholder values have been inserted.",
        actions: `<button class="btn btn-secondary" type="button" data-retry-all>${icon(
          "refresh-cw"
        )} Retry</button>`,
      });
      container.querySelector("[data-retry-all]")?.addEventListener("click", () => refreshAll(true));
      return;
    }
    container.innerHTML = `<div class="grid grid-metrics">${metrics.map(renderMetric).join("")}</div>`;
    container.querySelectorAll("canvas[data-spark-id]").forEach((canvas) => {
      const metric = metrics.find((item) => item.id === canvas.getAttribute("data-spark-id"));
      if (metric) createSparkline(canvas, metric.sparkline, metric.direction);
    });
  }

  function chartCardHtml() {
    const itemsNow = cryptoItems();
    const options = itemsNow
      .slice(0, 40)
      .map(
        (item) =>
          `<option value="${escapeHtml(item.id)}"${item.id === chartAssetId ? " selected" : ""}>${escapeHtml(
            `${item.symbol} — ${item.name}`
          )}</option>`
      )
      .join("");
    const asset = itemsNow.find((item) => item.id === chartAssetId);
    const price = asset?.price ?? null;
    const change = asset?.change24h ?? null;

    return `
      <div class="card-header">
        <div>
          <div class="chart-headline">
            <span class="chart-price" id="overviewChartPrice">${
              price === null ? "—" : escapeHtml(formatPrice(price, state.baseCurrency))
            }</span>
            <span id="overviewChartChange">${
              change === null ? "" : delta(change)
            }</span>
            <span class="chart-asset-name" id="overviewChartAssetName">${escapeHtml(
              asset ? `${asset.name} · ${state.baseCurrency}` : state.baseCurrency
            )}</span>
          </div>
          <p class="card-subtitle">Historical price series from CoinGecko</p>
        </div>
        <select class="select chart-select" id="overviewChartAsset" aria-label="Chart asset">
          ${
            options ||
            `<option value="${escapeHtml(chartAssetId)}" selected>${escapeHtml(
              state.chartAsset
            )}</option>`
          }
        </select>
      </div>
      <div class="chart-toolbar">
        <div class="range-tabs" role="group" aria-label="Chart range">
          ${RANGE_LABELS.map(
            (range) =>
              `<button class="range-tab" type="button" data-chart-range="${range}" aria-pressed="${
                state.chartRange === range ? "true" : "false"
              }">${range}</button>`
          ).join("")}
        </div>
        <span class="text-xs text-muted">${escapeHtml(state.baseCurrency)} · time-scaled axis</span>
      </div>
      <div class="chart-body" id="overviewChartBody">
        <div class="skeleton" style="height:300px;border-radius:8px"></div>
      </div>
      <div class="chart-footer" id="overviewChartFooter"></div>
    `;
  }

  function renderChartCard() {
    const container = document.getElementById("overviewChartCard");
    if (!container) return;
    if (chartCanvas) {
      destroyChart(chartCanvas);
      chartCanvas = null;
    }
    container.innerHTML = chartCardHtml();
    mountIcons(container);

    container.querySelector("#overviewChartAsset")?.addEventListener("change", (event) => {
      chartAssetId = event.target.value;
      setChartPreference(chartAssetId, state.chartRange);
      updateChartHeader();
      loadAndMountChart();
    });

    container.querySelectorAll("[data-chart-range]").forEach((button) => {
      button.addEventListener("click", () => {
        const range = button.getAttribute("data-chart-range");
        setChartPreference(chartAssetId, range);
        container.querySelectorAll("[data-chart-range]").forEach((tab) => {
          tab.setAttribute("aria-pressed", tab === button ? "true" : "false");
        });
        loadAndMountChart();
      });
    });

    loadAndMountChart();
  }

  function updateChartHeader() {
    const asset = cryptoItems().find((item) => item.id === chartAssetId);
    const price = document.getElementById("overviewChartPrice");
    const change = document.getElementById("overviewChartChange");
    const name = document.getElementById("overviewChartAssetName");
    if (price && asset?.price !== null && asset?.price !== undefined) {
      price.textContent = formatPrice(asset.price, state.baseCurrency);
    }
    if (change && asset?.change24h !== null && asset?.change24h !== undefined) {
      change.innerHTML = delta(asset.change24h);
    }
    if (name && asset) name.textContent = `${asset.name} · ${state.baseCurrency}`;
  }

  async function loadAndMountChart() {
    const body = document.getElementById("overviewChartBody");
    const footer = document.getElementById("overviewChartFooter");
    if (!body) return;
    const sequence = ++chartSequence;
    if (chartCanvas) {
      destroyChart(chartCanvas);
      chartCanvas = null;
    }
    body.innerHTML = `<div class="skeleton" style="height:300px;border-radius:8px"></div>`;
    if (footer) footer.innerHTML = "";

    try {
      const result = await loadChart(chartAssetId, state.chartRange);
      if (destroyed || sequence !== chartSequence) return;
      const targetBody = document.getElementById("overviewChartBody");
      if (!targetBody) return;
      targetBody.innerHTML = `<div class="chart-frame"><canvas id="overviewChartCanvas" aria-label="${escapeHtml(
        chartAssetId
      )} price chart"></canvas></div>`;
      const canvas = document.getElementById("overviewChartCanvas");
      chartCanvas = canvas;
      const direction =
        result.data.last >= result.data.first ? "is-up" : "is-down";
      createPriceChart(canvas, {
        points: result.data.points,
        currency: result.data.currency,
        range: state.chartRange,
        direction,
      });

      const periodChange =
        result.data.first > 0
          ? ((result.data.last - result.data.first) / result.data.first) * 100
          : null;

      const priceNode = document.getElementById("overviewChartPrice");
      if (priceNode) {
        priceNode.textContent = formatPrice(result.data.last, result.data.currency);
      }
      const changeNode = document.getElementById("overviewChartChange");
      if (changeNode && periodChange !== null) {
        changeNode.innerHTML = `${delta(periodChange)}<span class="chart-asset-name">${escapeHtml(
          state.chartRange
        )} change</span>`;
      }
      const targetFooter = document.getElementById("overviewChartFooter");
      if (targetFooter) {
        targetFooter.innerHTML = `${sourceNote(result.meta, {
          note:
            periodChange === null
              ? ""
              : `${state.chartRange} change ${formatPercent(periodChange)}`,
        })}`;
      }
    } catch (error) {
      if (destroyed || sequence !== chartSequence) return;
      const targetBody = document.getElementById("overviewChartBody");
      if (!targetBody) return;
      targetBody.innerHTML = statePanel({
        iconName: "line-chart",
        tone: "warning",
        title: "Chart data is unavailable",
        copy: `${error.message || "CoinGecko did not return a historical series."} No synthetic series was drawn.`,
        actions: `<button class="btn btn-secondary" type="button" data-retry-chart>${icon(
          "refresh-cw"
        )} Retry chart</button>`,
      });
      targetBody.querySelector("[data-retry-chart]")?.addEventListener("click", () =>
        loadAndMountChart()
      );
    }
  }

  function renderPulseSection() {
    const container = document.getElementById("overviewPulse");
    if (!container) return;
    container.innerHTML = renderPulse();
    mountIcons(container);
  }

  function renderWatchlistSection() {
    const container = document.getElementById("overviewWatchlist");
    if (!container) return;
    container.innerHTML = renderWatchlistPreview();
    mountIcons(container);
  }

  function renderNewsSection() {
    const container = document.getElementById("overviewNews");
    if (!container) return;
    container.innerHTML = renderNews();
    mountIcons(container);
    container.querySelector("[data-retry-news]")?.addEventListener("click", async () => {
      const button = container.querySelector("[data-retry-news]");
      if (button) {
        button.disabled = true;
        button.innerHTML = `${icon("loader")} Loading…`;
        mountIcons(button);
      }
      try {
        await loadNewsData({ force: true });
        if (!destroyed) renderNewsSection();
      } catch {
        if (!destroyed) renderNewsSection();
      }
    });
  }

  function renderHighlightsSection() {
    const container = document.getElementById("overviewHighlights");
    if (!container) return;
    container.innerHTML = renderHighlights();
    mountIcons(container);
  }

  function renderAll(errors) {
    renderAlerts(errors);
    renderMetrics();
    renderChartCard();
    renderPulseSection();
    renderWatchlistSection();
    renderNewsSection();
    renderHighlightsSection();
  }

  async function refreshAll(force = false) {
    const button = root.querySelector("[data-refresh-overview]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    try {
      const errors = await loadOverviewData({ force });
      if (destroyed) return;
      renderAll(errors);
      refreshWatchlistQuotes({ force }).then(() => {
        if (!destroyed) renderWatchlistSection();
      });
    } finally {
      if (!destroyed && button) {
        button.disabled = false;
        button.innerHTML = `${icon("refresh-cw")} Refresh data`;
        mountIcons(button);
      }
    }
  }

  const handleRootClick = (event) => {
    const trigger = event.target.closest("[data-chart-asset]");
    if (trigger) {
      const assetId = trigger.getAttribute("data-chart-asset");
      if (!assetId) return;
      chartAssetId = assetId;
      setChartPreference(assetId, state.chartRange);
      const chartCard = document.getElementById("overviewChartCard");
      if (chartCard) {
        chartCard.scrollIntoView({ behavior: "smooth", block: "center" });
        const select = document.getElementById("overviewChartAsset");
        if (select) select.value = assetId;
      }
      updateChartHeader();
      loadAndMountChart();
    }
  };

  const handleRootKeydown = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const trigger = event.target.closest("[data-chart-asset]");
    if (!trigger) return;
    event.preventDefault();
    trigger.click();
  };

  root.addEventListener("click", handleRootClick);
  root.addEventListener("keydown", handleRootKeydown);

  root.querySelector("[data-refresh-overview]")?.addEventListener("click", () => refreshAll(true));

  const offWatchlist = on("tickr:watchlist", () => {
    if (!destroyed) renderWatchlistSection();
  });

  renderOnboarding();

  const hadCachedData = Boolean(state.data.cryptoMarkets || state.data.news);
  if (hadCachedData) {
    renderAll({});
  }

  loadOverviewData({ force: false })
    .then((errors) => {
      if (destroyed) return;
      renderAll(errors);
      refreshWatchlistQuotes().then(() => {
        if (!destroyed) renderWatchlistSection();
      });
    })
    .catch(() => {
      if (destroyed) return;
      renderAlerts({ cryptoMarkets: true });
    });

  return () => {
    destroyed = true;
    chartSequence += 1;
    if (chartCanvas) {
      destroyChart(chartCanvas);
      chartCanvas = null;
    }
    offWatchlist();
    root.removeEventListener("click", handleRootClick);
    root.removeEventListener("keydown", handleRootKeydown);
  };
}
