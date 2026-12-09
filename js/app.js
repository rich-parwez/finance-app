/* ============================================================
   Application bootstrap: shell wiring and route startup
   ============================================================ */

import { initSearch } from "./core/search.js";
import { startRouter } from "./core/router.js";
import { initNewsInteractions, syncSaveButtons } from "./core/news.js";
import {
  escapeHtml,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from "./core/format.js";
import {
  icon,
  mountIcons,
  openFeedbackModal,
  openModal,
  syncWatchButtons,
  toast,
} from "./core/components.js";
import { loadMarketsData } from "./core/dashboard.js";
import {
  getProviderList,
  getProviderSummary,
  initSystemThemeListener,
  loadState,
  on,
  setSidebarCollapsed,
  state,
  toggleTheme,
  toggleWatchlist,
} from "./core/store.js";

const DISCLAIMER =
  "Tickr provides financial information for educational and informational purposes only. " +
  "It does not provide personalized investment advice or guarantee the accuracy or availability " +
  "of third-party market data.";

const STATUS_TEXT = {
  idle: "Idle",
  loading: "Connecting",
  live: "Live",
  stale: "Cached",
  error: "Error",
};

function isDesktop() {
  return window.matchMedia("(min-width: 1024px)").matches;
}

/* ---------- Theme ---------- */

function initThemeToggle() {
  const button = document.getElementById("themeToggleBtn");
  if (!button) return;

  const syncLabel = () => {
    const effective = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const next = effective === "dark" ? "light" : "dark";
    button.setAttribute("aria-label", `Switch to ${next} theme`);
    button.setAttribute("title", `Switch to ${next} theme`);
  };

  button.addEventListener("click", () => {
    toggleTheme();
  });

  on("tickr:theme", syncLabel);
  syncLabel();
}

/* ---------- Sidebar ---------- */

function initSidebar() {
  const shell = document.getElementById("appShell");
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("sidebarScrim");
  const collapseBtn = document.getElementById("sidebarCollapseBtn");
  const closeBtn = document.getElementById("sidebarCloseBtn");
  const menuBtn = document.getElementById("mobileMenuBtn");
  const moreBtn = document.getElementById("mobileMoreBtn");
  if (!shell || !sidebar) return;

  let drawerOpen = false;

  function applyCollapsed() {
    shell.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
    if (collapseBtn) {
      collapseBtn.setAttribute("aria-expanded", String(!state.sidebarCollapsed));
      collapseBtn.setAttribute(
        "aria-label",
        state.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
      );
    }
  }

  function setDrawer(open) {
    drawerOpen = Boolean(open) && !isDesktop();
    sidebar.classList.toggle("sidebar-open", drawerOpen);
    if (scrim) scrim.hidden = !drawerOpen;
    if (drawerOpen) {
      closeBtn?.focus({ preventScroll: true });
    } else if (document.activeElement && sidebar.contains(document.activeElement)) {
      menuBtn?.focus({ preventScroll: true });
    }
  }

  collapseBtn?.addEventListener("click", () => {
    setSidebarCollapsed(!state.sidebarCollapsed);
  });

  menuBtn?.addEventListener("click", () => setDrawer(true));
  moreBtn?.addEventListener("click", () => setDrawer(true));
  closeBtn?.addEventListener("click", () => setDrawer(false));
  scrim?.addEventListener("click", () => setDrawer(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawerOpen) setDrawer(false);
  });

  window.matchMedia("(min-width: 1024px)").addEventListener("change", () => {
    if (isDesktop() && drawerOpen) setDrawer(false);
  });

  on("tickr:sidebar", applyCollapsed);
  on("tickr:route", () => {
    if (drawerOpen) setDrawer(false);
  });
  applyCollapsed();
}

/* ---------- Data status popover ---------- */

function initDataStatus() {
  const button = document.getElementById("dataStatusBtn");
  const pill = document.getElementById("providerPill");
  const dot = document.getElementById("providerDot");
  const pillTitle = document.getElementById("providerPillTitle");
  const pillMeta = document.getElementById("providerPillMeta");
  const ping = document.getElementById("dataStatusPing");
  const popover = document.getElementById("dataStatusPopover");
  if (!button || !popover) return;

  let currentTrigger = null;

  function providerMeta(provider) {
    if (provider.key === "stocks" && !state.stockKey) {
      return "Not configured — add a Finnhub key in settings";
    }
    const status = STATUS_TEXT[provider.status] || provider.status;
    const when = provider.lastUpdated ? ` · ${formatRelativeTime(provider.lastUpdated)}` : "";
    const error = provider.error ? ` · ${provider.error.message || String(provider.error)}` : "";
    return `${status}${when}${error}`;
  }

  function render() {
    const summary = getProviderSummary();
    const list = getProviderList();

    if (dot) dot.dataset.state = summary.state;
    if (pillTitle) pillTitle.textContent = summary.title;
    if (pillMeta) pillMeta.textContent = summary.meta;
    if (ping) ping.hidden = summary.state !== "error";

    popover.innerHTML = `
      <div class="popover-head">
        <div>
          <div class="popover-title">Data providers</div>
          <div class="popover-subtitle">${escapeHtml(summary.title)} — ${escapeHtml(summary.meta)}</div>
        </div>
        <button class="icon-btn" type="button" data-popover-close aria-label="Close data status">
          ${icon("x")}
        </button>
      </div>
      <div class="status-list">
        ${list
          .map((provider) => {
            const status =
              provider.key === "stocks" && !state.stockKey ? "idle" : provider.status || "idle";
            return `<div class="status-row">
              <span class="status-dot" data-state="${escapeHtml(status)}"></span>
              <div class="status-row-copy">
                <div class="status-row-title">${escapeHtml(provider.label)}</div>
                <div class="status-row-meta" title="${escapeHtml(
                  providerMeta(provider)
                )}">${escapeHtml(providerMeta(provider))}</div>
              </div>
              ${
                provider.sourceUrl
                  ? `<a class="row-action" href="${escapeHtml(
                      provider.sourceUrl
                    )}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(
                      provider.label
                    )}">${icon("external-link")}</a>`
                  : ""
              }
            </div>`;
          })
          .join("")}
      </div>
      <div style="padding-top:10px">
        <a class="section-link" href="#/settings">Provider settings ${icon("arrow-right")}</a>
      </div>
    `;
    mountIcons(popover);
  }

  function position() {
    if (!currentTrigger) return;
    const rect = currentTrigger.getBoundingClientRect();
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    let left = Math.min(rect.right - width, window.innerWidth - width - 12);
    left = Math.max(12, left);
    let top = rect.bottom + 10;
    if (top + height > window.innerHeight - 12) {
      top = rect.top - height - 10;
    }
    top = Math.max(12, top);
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
  }

  function close() {
    if (popover.hidden) return;
    popover.hidden = true;
    button.setAttribute("aria-expanded", "false");
    pill?.setAttribute("aria-expanded", "false");
    currentTrigger = null;
  }

  function open(trigger) {
    if (!popover.hidden) {
      close();
      return;
    }
    currentTrigger = trigger;
    render();
    popover.hidden = false;
    position();
    button.setAttribute("aria-expanded", "true");
    pill?.setAttribute("aria-expanded", "true");
    popover.querySelector("[data-popover-close]")?.focus({ preventScroll: true });
  }

  button.addEventListener("click", () => open(button));
  pill?.addEventListener("click", () => open(pill));

  popover.addEventListener("click", (event) => {
    if (event.target.closest("[data-popover-close]")) {
      close();
      return;
    }
    if (event.target.closest("a[href^='#/']")) close();
  });

  document.addEventListener("mousedown", (event) => {
    if (popover.hidden) return;
    if (popover.contains(event.target)) return;
    if (event.target.closest("#dataStatusBtn, #providerPill")) return;
    close();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !popover.hidden) close();
  });

  window.addEventListener("resize", () => {
    if (!popover.hidden) position();
  });

  on("tickr:providers", () => {
    render();
    if (!popover.hidden) position();
  });

  render();
}

/* ---------- Market tape ---------- */

function initMarketTape() {
  const track = document.getElementById("marketTapeTrack");
  if (!track) return;

  function tapeItem({ symbol, price, change, changeLabel = "", title }) {
    const direction = change > 0 ? "is-up" : change < 0 ? "is-down" : "";
    const changeText =
      typeof change === "number" && Number.isFinite(change)
        ? `${formatPercent(change, 2)}${changeLabel ? ` ${changeLabel}` : ""}`
        : "";
    return `<span class="tape-item" title="${escapeHtml(title)}">
      <span class="tape-symbol">${escapeHtml(symbol)}</span>
      <span class="tape-price">${escapeHtml(price)}</span>
      ${changeText ? `<span class="tape-change ${direction}">${escapeHtml(changeText)}</span>` : ""}
    </span>`;
  }

  function buildItems() {
    const items = [];

    (state.data.indices?.data?.items || []).forEach((index) => {
      if (!Number.isFinite(index.price)) return;
      items.push(
        tapeItem({
          symbol: index.key === "sp500" ? "S&P 500" : index.symbol,
          price: formatNumber(index.price, 2),
          change: index.changePercent,
          title: `${index.label} · 1-day change · ${index.source || "Finnhub"} · ${formatRelativeTime(
            index.asOf
          )}${index.proxy ? " · ETF proxy" : ""}`,
        })
      );
    });

    (state.data.cryptoMarkets?.data?.items || []).slice(0, 5).forEach((coin) => {
      if (!Number.isFinite(coin.price)) return;
      items.push(
        tapeItem({
          symbol: coin.symbol,
          price: formatPrice(coin.price, state.baseCurrency),
          change: coin.change24h,
          title: `${coin.name} · 24-hour change · CoinGecko · ${formatRelativeTime(
            coin.lastUpdated
          )}`,
        })
      );
    });

    const fx = state.data.fx?.data;
    const performance = state.data.fxHistory?.data?.performance || [];
    if (fx?.rates) {
      ["EUR", "GBP", "JPY", "IDR"].forEach((code) => {
        const rate = Number(fx.rates[code]);
        if (!Number.isFinite(rate) || rate <= 0) return;
        const change = performance.find((item) => item.code === code)?.change7d;
        items.push(
          tapeItem({
            symbol: `${fx.base || "USD"}/${code}`,
            price: formatNumber(rate, code === "JPY" || code === "IDR" ? 2 : 4),
            change: Number.isFinite(change) ? change : null,
            changeLabel: "7d",
            title: `${code} reference rate · 7-day change · ExchangeRate-API · ${formatRelativeTime(
              fx.updatedAt
            )}`,
          })
        );
      });
    }

    return items;
  }

  function render() {
    const items = buildItems();
    if (items.length === 0) {
      const summary = getProviderSummary();
      const message =
        summary.state === "error"
          ? "Market data unavailable — open Settings to review provider status."
          : "Loading market tape…";
      track.classList.remove("has-data");
      track.style.padding = "";
      track.innerHTML = `<span class="market-tape-loading">${escapeHtml(message)}</span>`;
      return;
    }

    track.classList.add("has-data");
    track.innerHTML = `
      <div class="tape-copy">${items.join("")}</div>
      <div class="tape-copy" aria-hidden="true">${items.join("")}</div>
    `;
  }

  on("tickr:providers", render);
  on("tickr:data", render);
  on("tickr:route", render);
  render();
}

/* ---------- Footer ---------- */

function initFooter() {
  const sources = document.getElementById("footerSources");
  const timestamp = document.getElementById("footerTimestamp");
  if (!sources || !timestamp) return;

  function render() {
    const keys = ["crypto", "fx", "news", "fearGreed", "frankfurter"];
    if (state.stockKey) keys.push("stocks");
    const labels = keys
      .map((key) => state.providers[key]?.label)
      .filter(Boolean);
    sources.textContent = `Sources: ${labels.join(" · ")}`;

    const updated = Object.values(state.providers)
      .map((provider) => provider.lastUpdated)
      .filter(Boolean)
      .map((value) => ({ value, time: new Date(value).getTime() }))
      .filter((entry) => Number.isFinite(entry.time))
      .sort((a, b) => b.time - a.time)[0];

    if (!updated) {
      timestamp.textContent = "Awaiting provider data";
      timestamp.removeAttribute("title");
      return;
    }
    timestamp.textContent = `Last provider update ${formatRelativeTime(updated.value)}`;
    timestamp.title = formatDateTime(updated.value);
  }

  on("tickr:providers", render);
  on("tickr:data", render);
  render();
}

/* ---------- Navigation counts ---------- */

function initNavCounts() {
  const watchCount = document.getElementById("watchlistNavCount");
  const savedCount = document.getElementById("savedNavCount");

  function render() {
    if (watchCount) {
      watchCount.textContent = String(state.watchlist.length);
      watchCount.hidden = state.watchlist.length === 0;
    }
    if (savedCount) {
      savedCount.textContent = String(state.savedArticles.length);
      savedCount.hidden = state.savedArticles.length === 0;
    }
  }

  on("tickr:watchlist", render);
  on("tickr:saved", render);
  on("tickr:reset", render);
  render();
}

/* ---------- Watchlist toggles ---------- */

function initWatchlistToggles() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-watch-toggle]");
    if (!button) return;
    const price = button.getAttribute("data-watch-price");
    const change = button.getAttribute("data-watch-change");
    const result = toggleWatchlist({
      type: button.getAttribute("data-watch-type"),
      id: button.getAttribute("data-watch-id"),
      symbol: button.getAttribute("data-watch-symbol"),
      name: button.getAttribute("data-watch-name"),
      image: button.getAttribute("data-watch-image"),
      quote: {
        price: price === "" ? null : Number(price),
        change24h: change === "" ? null : Number(change),
        currency: button.getAttribute("data-watch-currency") || state.baseCurrency,
        asOf: button.getAttribute("data-watch-asof") || new Date().toISOString(),
      },
    });

    if (result.reason === "limit") {
      toast("Watchlist limit reached (50). Remove an asset to add another.", { type: "error" });
      return;
    }
    syncWatchButtons();
    const symbol = button.getAttribute("data-watch-symbol") || "Asset";
    toast(result.added ? `${symbol} added to watchlist.` : `${symbol} removed from watchlist.`, {
      type: "success",
      icon: "star",
    });
  });

  on("tickr:watchlist", () => syncWatchButtons());
}

/* ---------- Search ---------- */

function initSearchOverlays() {
  initSearch({ inputId: "globalSearchInput", panelId: "searchPanel", shortcut: true });

  const overlay = document.getElementById("searchOverlay");
  const openBtn = document.getElementById("mobileSearchBtn");
  const closeBtn = document.getElementById("mobileSearchCloseBtn");
  const input = document.getElementById("mobileSearchInput");
  if (!overlay || !openBtn) return;

  const mobileSearch = initSearch({
    inputId: "mobileSearchInput",
    panelId: "mobileSearchPanel",
  });

  function open() {
    overlay.hidden = false;
    mobileSearch.open();
    input?.focus({ preventScroll: true });
  }

  function close() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    mobileSearch.close();
    if (input) input.value = "";
    openBtn.focus({ preventScroll: true });
  }

  openBtn.addEventListener("click", open);
  closeBtn?.addEventListener("click", close);
  window.addEventListener("tickr:search-shortcut", open);
  overlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !overlay.hidden) close();
  });
  on("tickr:route", close);
}

/* ---------- Disclaimer ---------- */

function initDisclaimer() {
  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-open-disclaimer]")) return;
    openModal({
      title: "Disclaimer",
      size: "md",
      body: `
        <p class="state-copy" style="max-width:none">${DISCLAIMER}</p>
        <p class="text-xs text-muted" style="margin-top:12px;line-height:1.7">
          Market data is supplied by third parties and may be delayed, incomplete or temporarily
          unavailable. Always verify prices and rates with the original provider before acting.
        </p>
      `,
      footer: `
        <a class="section-link" href="#/terms">Read the full terms ${icon("arrow-right")}</a>
        <button class="btn btn-secondary" type="button" data-modal-close>Close</button>
      `,
    });
  });
}

/* ---------- Boot ---------- */

function initShell() {
  initThemeToggle();
  initSidebar();
  initDataStatus();
  initMarketTape();
  initFooter();
  initNavCounts();
  initWatchlistToggles();
  initSearchOverlays();
  initDisclaimer();

  syncSaveButtons();
  syncWatchButtons();
}

loadState();
initSystemThemeListener();
initNewsInteractions();
initShell();
startRouter();

window.setTimeout(() => {
  if (!state.data.cryptoMarkets) loadMarketsData().catch(() => {});
}, 2500);

document.addEventListener("pointermove", (event) => {
  const card = event.target.closest(".card, .metric-card");
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`);
  card.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`);
});

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-open-feedback]")) {
    event.preventDefault();
    openFeedbackModal();
  }
});