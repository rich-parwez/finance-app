/* ============================================================
   Stocks (optional Finnhub key)
   ============================================================ */

import {
  escapeHtml,
  formatCompactCurrency,
  formatPrice,
  formatQuantity,
  initials,
  safeUrl,
  debounce,
} from "../core/format.js";
import {
  on,
  setStockKey,
  state,
} from "../core/store.js";
import {
  fetchStockCandles,
  fetchStockProfile,
  fetchStockQuote,
  fetchStockSearch,
  testStockKey,
} from "../core/api.js";
import {
  delta,
  hydrateImages,
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  sourceNote,
  statePanel,
  toast,
  watchButton,
} from "../core/components.js";
import { createPriceChart, destroyChart } from "../core/charts.js";

const RANGES = ["1D", "1W", "1M", "1Y"];
const RANGE_LABELS = { "1D": "1 day", "1W": "1 week", "1M": "1 month", "1Y": "1 year" };
const QUICK_SYMBOLS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM"];

function errorText(error) {
  if (!error) return "Unknown provider error.";
  if (error.code === "unauthorized") {
    return "Finnhub rejected the API key. Update the key in Settings and try again.";
  }
  if (error.code === "rate_limit") {
    return "The Finnhub rate limit was reached. Try again shortly.";
  }
  if (error.code === "offline") return "The browser appears to be offline.";
  if (error.code === "no_provider" || error.code === "not_configured") {
    return "A Finnhub API key is required.";
  }
  return error.message || "The provider request failed.";
}

function stat(label, value) {
  return `<div class="asset-stat"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(
    value
  )}</dd></div>`;
}


export function render(root) {
  let destroyed = false;
  let symbol = String(state.ui.stockSymbol || "AAPL").toUpperCase();
  state.ui.stockSymbol = null;
  let range = "1M";
  let loadSequence = 0;
  let chartSequence = 0;
  let searchSequence = 0;
  let quoteEnvelope = null;
  let profileEnvelope = null;
  let quoteError = null;
  let profileError = null;
  let chartCanvas = null;

  root.innerHTML = `
  ${pageHeader({
      eyebrow: "Explore",
      title: "Stocks",
      description:
        "Real-time stock quotes, company profiles, and symbol search powered securely through the Tickr backend API.",
      actions: `
        <a class="btn btn-secondary" href="#/watchlist">${icon("star")} Watchlist</a>
        <button class="btn btn-primary" type="button" data-refresh-stocks disabled>${icon("refresh-cw")} Refresh</button>
      `,
      meta: `<span class="page-meta-item">${icon("server")} Tickr API Proxy</span><span class="page-meta-item">${icon(
        "shield-check"
      )} Server-side credentials</span>`,
    })}
    <div id="stockAlerts"></div>
    <div class="stock-search-panel" id="stockSearchPanel" hidden>
      <div class="search-field">
        ${icon("search", "search-icon")}
        <input type="search" id="stockSearch" placeholder="Search a company or symbol…" autocomplete="off" aria-label="Search stocks">
      </div>
      <div class="stock-result-list mt-2" id="stockSearchResults"></div>
    </div>
    <div id="stockBody"></div>
  `;
  mountIcons(root);

  const alertsEl = document.getElementById("stockAlerts");
  const bodyEl = document.getElementById("stockBody");
  const searchPanel = document.getElementById("stockSearchPanel");
  const searchInput = document.getElementById("stockSearch");
  const searchResults = document.getElementById("stockSearchResults");
  const refreshButton = root.querySelector("[data-refresh-stocks]");

  function currency() {
    return profileEnvelope?.data?.currency || "USD";
  }

  function renderAlerts() {
    const messages = [];
    if (quoteError) messages.push(`Quote — ${errorText(quoteError)}`);
    if (profileError) messages.push(`Company profile — ${errorText(profileError)}`);
    alertsEl.innerHTML =
      messages.length === 0
        ? ""
        : `<div class="mb-4">${noteBanner({
            tone: "warning",
            iconName: "wifi-off",
            text: messages.join(" "),
          })}</div>`;
    mountIcons(alertsEl);
  }

  function quoteSkeleton() {
    return `<div class="card-body"><div class="skeleton" style="height:150px;border-radius:10px"></div></div>`;
  }

  function renderQuote() {
    const container = document.getElementById("stockQuoteCard");
    if (!container) return;
    if (!quoteEnvelope) {
      container.innerHTML = quoteError
        ? statePanel({
            iconName: "candlestick-chart",
            tone: "warning",
            title: "Quote unavailable",
            copy: errorText(quoteError),
            actions: `<button class="btn btn-secondary" type="button" data-retry-stock>${icon(
              "refresh-cw"
            )} Retry quote</button>`,
          })
        : quoteSkeleton();
      mountIcons(container);
      return;
    }

    const quote = quoteEnvelope.data;
    const cur = currency();
    const name = profileEnvelope?.data?.name || symbol;
    const changeValue =
      quote.change === null || quote.change === undefined
        ? ""
        : `<span class="text-xs text-muted">${escapeHtml(formatPrice(quote.change, cur))} today</span>`;
    container.innerHTML = `
      <div class="card-header">
        <div>
          <div class="chart-headline">
            <span class="chart-price">${escapeHtml(formatPrice(quote.price, cur))}</span>
            ${quote.changePercent === null ? "" : delta(quote.changePercent)}
            ${changeValue}
          </div>
          <p class="card-subtitle mt-2">${escapeHtml(name)} · ${escapeHtml(symbol)} · ${escapeHtml(cur)}</p>
        </div>
        ${watchButton({
          type: "stock",
          id: symbol,
          symbol,
          name,
          image: profileEnvelope?.data?.logo || "",
          price: quote.price,
          change: quote.changePercent,
          currency: cur,
          asOf: quoteEnvelope.meta?.asOf || "",
        })}
      </div>
      <div class="card-body">
        <dl class="asset-stat-grid">
          ${stat("Open", quote.open === null ? "—" : formatPrice(quote.open, cur))}
          ${stat("Previous close", quote.previousClose === null ? "—" : formatPrice(quote.previousClose, cur))}
          ${stat("Day high", quote.high === null ? "—" : formatPrice(quote.high, cur))}
          ${stat("Day low", quote.low === null ? "—" : formatPrice(quote.low, cur))}
        </dl>
        <div class="mt-3">${sourceNote(quoteEnvelope.meta, {
          note: "Quote freshness depends on your Finnhub plan",
        })}</div>
      </div>
    `;
    mountIcons(container);
  }

  function renderProfile() {
    const container = document.getElementById("stockProfileCard");
    if (!container) return;
    if (!profileEnvelope) {
      container.innerHTML = profileError
        ? `<div class="card-header"><div><h2 class="card-title">Company profile</h2></div></div>
           <div class="card-body"><p class="text-xs text-muted">${escapeHtml(
             errorText(profileError)
           )}</p></div>`
        : `<div class="card-body"><div class="skeleton" style="height:180px;border-radius:10px"></div></div>`;
      mountIcons(container);
      return;
    }

    const profile = profileEnvelope.data;
    const logoUrl = safeUrl(profile.logo);
    const website = safeUrl(profile.weburl);
    container.innerHTML = `
      <div class="card-header">
        <div>
          <h2 class="card-title">Company profile</h2>
          <p class="card-subtitle">${escapeHtml(profile.exchange || "Exchange unavailable")}</p>
        </div>
        ${
          website
            ? `<a class="section-link" href="${escapeHtml(
                website
              )}" target="_blank" rel="noopener noreferrer">Website ${icon("external-link")}</a>`
            : ""
        }
      </div>
      <div class="card-body">
        <div class="stock-profile">
          ${
            logoUrl
              ? `<img class="stock-logo" src="${escapeHtml(
                  logoUrl
                )}" alt="" loading="lazy" data-image-fallback="${escapeHtml(initials(symbol))}">`
              : `<span class="stock-logo" style="display:grid;place-items:center;font-family:var(--font-mono);font-size:14px;font-weight:600">${escapeHtml(
                  initials(symbol)
                )}</span>`
          }
          <div>
            <div class="asset-detail-name">${escapeHtml(profile.name)}</div>
            <div class="asset-detail-symbol">${escapeHtml(symbol)} · ${escapeHtml(
              profile.currency || "USD"
            )}</div>
            ${
              profile.industry
                ? `<div class="text-xs text-muted mt-2">${escapeHtml(profile.industry)}</div>`
                : ""
            }
          </div>
        </div>
        <dl class="asset-stat-grid">
          ${stat(
            "Market cap",
            profile.marketCap === null
              ? "—"
              : formatCompactCurrency(profile.marketCap, profile.currency || "USD")
          )}
          ${stat(
            "Shares outstanding",
            profile.shareOutstanding === null
              ? "—"
              : formatQuantity(profile.shareOutstanding, 0)
          )}
          ${stat("IPO", profile.ipo || "—")}
          ${stat("Country", profile.country || "—")}
        </dl>
        <div class="mt-3">${sourceNote(profileEnvelope.meta)}</div>
      </div>
    `;
    hydrateImages(container);
    mountIcons(container);
  }

  function renderChartPlaceholder(message) {
    const chartBody = document.getElementById("stockChartBody");
    const footer = document.getElementById("stockChartFooter");
    if (chartBody) {
      chartBody.innerHTML = `<div class="chart-empty">${escapeHtml(message)}</div>`;
    }
    if (footer) footer.innerHTML = "";
  }

  async function loadChart(force = false) {
    const targetSymbol = symbol;
    const targetRange = range;
    const sequence = ++chartSequence;
    const chartBody = document.getElementById("stockChartBody");
    const footer = document.getElementById("stockChartFooter");
    const subtitle = document.getElementById("stockChartSubtitle");
    if (!chartBody) return;

    if (chartCanvas) {
      destroyChart(chartCanvas);
      chartCanvas = null;
    }
    chartBody.innerHTML = `<div class="skeleton" style="height:320px;border-radius:10px"></div>`;
    if (footer) footer.innerHTML = "";
    if (subtitle) {
      subtitle.textContent = `${targetSymbol} · ${RANGE_LABELS[targetRange]} · ${currency()}`;
    }

    try {
      const result = await fetchStockCandles(targetSymbol, state.stockKey, targetRange, {
        force,
      });
      if (destroyed || sequence !== chartSequence || targetSymbol !== symbol) return;
      chartBody.innerHTML = `<div class="chart-frame"><canvas id="stockChartCanvas"></canvas></div>`;
      chartCanvas = document.getElementById("stockChartCanvas");
      const direction =
        result.data.last > result.data.first
          ? "is-up"
          : result.data.last < result.data.first
            ? "is-down"
            : "is-flat";
      createPriceChart(chartCanvas, {
        points: result.data.points,
        range: targetRange,
        currency: currency(),
        direction,
        label: `${targetSymbol} close`,
      });
      if (footer) {
        footer.innerHTML = sourceNote(result.meta, {
          note: "Historical closes from Finnhub; availability depends on your plan",
        });
        mountIcons(footer);
      }
    } catch (error) {
      if (destroyed || sequence !== chartSequence) return;
      chartCanvas = null;
      chartBody.innerHTML = statePanel({
        iconName: "line-chart",
        tone: "warning",
        title: "Price history unavailable",
        copy: errorText(error),
        actions: `<button class="btn btn-secondary" type="button" data-retry-stock-chart>${icon(
          "refresh-cw"
        )} Retry chart</button>`,
      });
      mountIcons(chartBody);
      if (footer) footer.innerHTML = "";
    }
  }

  function workspaceHtml() {
    return `
      <div class="stock-layout">
        <section class="card" id="stockQuoteCard">${quoteSkeleton()}</section>
        <section class="card" id="stockProfileCard">
          <div class="card-body"><div class="skeleton" style="height:180px;border-radius:10px"></div></div>
        </section>
      </div>
      <section class="card chart-card mt-4">
        <div class="card-header">
          <div>
            <h2 class="card-title">Price history</h2>
            <p class="card-subtitle" id="stockChartSubtitle">${escapeHtml(
              symbol
            )} · ${RANGE_LABELS[range]}</p>
          </div>
          <div class="range-tabs" role="group" aria-label="Chart range">
            ${RANGES.map(
              (item) =>
                `<button class="range-tab" type="button" data-stock-range="${item}" aria-pressed="${
                  item === range ? "true" : "false"
                }">${item}</button>`
            ).join("")}
          </div>
        </div>
        <div class="chart-body" id="stockChartBody">
          <div class="skeleton" style="height:320px;border-radius:10px"></div>
        </div>
        <div class="chart-footer" id="stockChartFooter"></div>
      </section>
    `;
  }

  function bindRangeTabs() {
    bodyEl.querySelectorAll("[data-stock-range]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = button.getAttribute("data-stock-range");
        if (!next || next === range) return;
        range = next;
        bodyEl.querySelectorAll("[data-stock-range]").forEach((tab) => {
          tab.setAttribute("aria-pressed", String(tab === button));
        });
        loadChart(false);
      });
    });
  }

  async function loadSymbol(target, force = false) {
    if (!state.stockKey) return;
    const sequence = ++loadSequence;
    symbol = String(target || symbol).toUpperCase();
    quoteError = null;
    profileError = null;
    renderAlerts();

    const cachedQuote = state.data.stockQuotes[symbol] || null;
    const cachedProfile = state.data.stockProfiles[symbol] || null;
    if (cachedQuote) quoteEnvelope = cachedQuote;
    else quoteEnvelope = null;
    if (cachedProfile) profileEnvelope = cachedProfile;
    else profileEnvelope = null;

    renderProfile();
    renderQuote();
    if (refreshButton) {
      refreshButton.disabled = true;
      refreshButton.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(refreshButton);
    }

    const [quoteResult, profileResult] = await Promise.allSettled([
      fetchStockQuote(symbol, state.stockKey, { force }),
      fetchStockProfile(symbol, state.stockKey, { force }),
    ]);
    if (destroyed || sequence !== loadSequence) return;

    if (quoteResult.status === "fulfilled") {
      quoteEnvelope = quoteResult.value;
      state.data.stockQuotes[symbol] = quoteResult.value;
    } else {
      quoteError = quoteResult.reason;
    }
    if (profileResult.status === "fulfilled") {
      profileEnvelope = profileResult.value;
      state.data.stockProfiles[symbol] = profileResult.value;
    } else {
      profileError = profileResult.reason;
    }

    renderAlerts();
    renderProfile();
    renderQuote();
    if (refreshButton) {
      refreshButton.disabled = false;
      refreshButton.innerHTML = `${icon("refresh-cw")} Refresh`;
      mountIcons(refreshButton);
    }

    await loadChart(force);
  }

  function renderKeyGate() {
    searchPanel.hidden = true;
    if (refreshButton) refreshButton.disabled = true;
    bodyEl.innerHTML = `
      <div class="stock-setup">
        <section class="card setup-card">
          <span class="state-icon is-accent">${icon("key-round")}</span>
          <h2 class="section-title mt-3">Connect Finnhub</h2>
          <p class="section-subtitle">
            Stock quotes and candles require a Finnhub API key. CoinGecko crypto data, FX and news
            continue to work without one.
          </p>
          <form id="stockKeyForm" class="mt-4">
            <div class="field">
              <label class="field-label" for="stockKeyInput">Finnhub API key</label>
              <input class="input" id="stockKeyInput" type="password" autocomplete="off" spellcheck="false"
                placeholder="Paste your Finnhub API key" aria-describedby="stockKeyHint">
              <p class="field-hint" id="stockKeyHint">
                Stored in this browser's localStorage. Tickr sends it only to finnhub.io.
              </p>
            </div>
            <p class="text-xs" id="stockKeyError" role="alert" style="color:var(--negative);margin-top:8px"></p>
            <button class="btn btn-primary mt-3" type="submit" id="stockKeySubmit">${icon(
              "plug-zap"
            )} Test &amp; connect</button>
          </form>
        </section>
        <aside class="card setup-aside">
          <div class="setup-aside-block">
            <div class="setup-aside-title">1 · Create a key</div>
            <p class="setup-aside-copy">
              Register at finnhub.io and copy an API key from your dashboard. A free key is enough
              for basic quotes and search.
            </p>
          </div>
          <div class="setup-aside-block">
            <div class="setup-aside-title">2 · Expect plan limits</div>
            <p class="setup-aside-copy">
              Historical candles and some symbols depend on your Finnhub plan. Tickr shows an
              unavailable state rather than inventing prices.
            </p>
          </div>
          <div class="setup-aside-block">
            <div class="setup-aside-title">3 · Keep the key private</div>
            <p class="setup-aside-copy">
              This is a static app with no server. Anyone with access to this browser profile can
              read the key. Use a restricted key and avoid shared machines.
            </p>
          </div>
          <a class="section-link" href="https://finnhub.io/register" target="_blank" rel="noopener noreferrer">
            Open Finnhub ${icon("external-link")}
          </a>
          <a class="section-link" href="#/settings">Manage data sources ${icon("arrow-right")}</a>
        </aside>
      </div>
    `;
    mountIcons(bodyEl);

    const form = document.getElementById("stockKeyForm");
    const input = document.getElementById("stockKeyInput");
    const errorEl = document.getElementById("stockKeyError");
    const submit = document.getElementById("stockKeySubmit");

    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const candidate = String(input?.value || "").trim();
      if (!candidate) {
        if (errorEl) errorEl.textContent = "Enter a Finnhub API key first.";
        return;
      }
      if (errorEl) errorEl.textContent = "";
      if (submit) {
        submit.disabled = true;
        submit.innerHTML = `${icon("loader")} Testing…`;
        mountIcons(submit);
      }
      try {
        await testStockKey(candidate);
        if (destroyed) return;
        setStockKey(candidate);
        toast("Finnhub connected. Loading your stock workspace.", {
          type: "success",
          icon: "check",
        });
      } catch (error) {
        if (errorEl) errorEl.textContent = errorText(error);
      } finally {
        if (!destroyed && submit) {
          submit.disabled = false;
          submit.innerHTML = `${icon("plug-zap")} Test &amp; connect`;
          mountIcons(submit);
        }
      }
    });
  }

  async function renderBody() {
    chartSequence += 1;
    if (chartCanvas) {
      destroyChart(chartCanvas);
      chartCanvas = null;
    }
    quoteEnvelope = null;
    profileEnvelope = null;
    quoteError = null;
    profileError = null;
    renderAlerts();

    if (!state.stockKey) {
      renderKeyGate();
      return;
    }

    if (searchInput) searchInput.value = "";
    searchPanel.hidden = false;
    if (refreshButton) refreshButton.disabled = false;
    bodyEl.innerHTML = workspaceHtml();
    mountIcons(bodyEl);
    bindRangeTabs();
    renderQuickSymbols();
    await loadSymbol(symbol, false);
  }

  function renderQuickSymbols() {
    if (searchInput?.value.trim()) return;
    searchResults.innerHTML = QUICK_SYMBOLS.map(
      (code) =>
        `<button class="stock-result" type="button" data-stock-symbol="${escapeHtml(
          code
        )}"><strong>${escapeHtml(code)}</strong><span>Quick symbol</span></button>`
    ).join("");
    mountIcons(searchResults);
  }

  async function runSearch(query) {
    if (destroyed) return;
    const sequence = ++searchSequence;
    if (!state.stockKey) {
      searchResults.innerHTML = `<span class="text-xs text-muted">Connect a Finnhub key to search stocks.</span>`;
      return;
    }
    if (!query) {
      renderQuickSymbols();
      return;
    }
    searchResults.innerHTML = `<span class="text-xs text-muted">Searching Finnhub…</span>`;
    try {
      const result = await fetchStockSearch(query, state.stockKey);
      if (destroyed || sequence !== searchSequence) return;
      if (result.data.length === 0) {
        searchResults.innerHTML = `<span class="text-xs text-muted">No Finnhub symbols match “${escapeHtml(
          query
        )}”.</span>`;
        return;
      }
      searchResults.innerHTML = result.data
        .map(
          (item) =>
            `<button class="stock-result" type="button" data-stock-symbol="${escapeHtml(
              item.symbol
            )}"><strong>${escapeHtml(item.symbol)}</strong><span>${escapeHtml(
              item.description
            )}${item.type ? ` · ${escapeHtml(item.type)}` : ""}</span></button>`
        )
        .join("");
      mountIcons(searchResults);
    } catch (error) {
      if (destroyed || sequence !== searchSequence) return;
      searchResults.innerHTML = `<span class="text-xs text-muted">Search unavailable — ${escapeHtml(
        errorText(error)
      )}</span>`;
    }
  }

  const debouncedSearch = debounce((value) => runSearch(value), 280);

  const onSearchInput = () => {
    const value = searchInput.value.trim();
    if (!value) {
      renderQuickSymbols();
      return;
    }
    debouncedSearch(value);
  };

  const onSearchKeydown = (event) => {
    if (event.key === "Escape") {
      searchInput.value = "";
      renderQuickSymbols();
      return;
    }
    if (event.key !== "Enter") return;
    const first = searchResults.querySelector("[data-stock-symbol]");
    if (first) {
      event.preventDefault();
      selectSymbol(first.getAttribute("data-stock-symbol"));
    }
  };

  function selectSymbol(code) {
    const target = String(code || "").trim().toUpperCase();
    if (!target) return;
    symbol = target;
    searchInput.value = "";
    renderQuickSymbols();
    loadSymbol(target, false);
  }

  const onSearchResultClick = (event) => {
    const button = event.target.closest("[data-stock-symbol]");
    if (!button) return;
    selectSymbol(button.getAttribute("data-stock-symbol"));
  };

  const onRetry = (event) => {
    if (event.target.closest("[data-retry-stock]")) {
      loadSymbol(symbol, true);
      return;
    }
    if (event.target.closest("[data-retry-stock-chart]")) {
      loadChart(true);
    }
  };

  searchInput?.addEventListener("input", onSearchInput);
  searchInput?.addEventListener("keydown", onSearchKeydown);
  root.addEventListener("click", onSearchResultClick);
  root.addEventListener("click", onRetry);
  refreshButton?.addEventListener("click", () => loadSymbol(symbol, true));

  const unsubscribeKey = on("tickr:stock-key", () => {
    if (!destroyed) renderBody();
  });

  renderBody();

  return () => {
    destroyed = true;
    loadSequence += 1;
    chartSequence += 1;
    searchSequence += 1;
    if (chartCanvas) destroyChart(chartCanvas);
    unsubscribeKey();
    searchInput?.removeEventListener("input", onSearchInput);
    searchInput?.removeEventListener("keydown", onSearchKeydown);
    root.removeEventListener("click", onSearchResultClick);
    root.removeEventListener("click", onRetry);
  };
}
