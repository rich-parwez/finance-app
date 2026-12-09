/* ============================================================
   Settings
   ============================================================ */

import {
  escapeHtml,
  formatCurrencyName,
  formatDateTime,
  formatRelativeTime,
  safeUrl,
} from "../core/format.js";
import {
  clearProviderCache,
  getProviderList,
  getProviderSummary,
  on,
  resetLocalData,
  setBaseCurrency,
  setSidebarCollapsed,
  setStockKey,
  setTheme,
  STORAGE_KEYS,
  state,
} from "../core/store.js";
import { testStockKey } from "../core/api.js";
import {
  confirmDialog,
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  toast,
} from "../core/components.js";
import { loadIndicesData, loadOverviewData } from "../core/dashboard.js";

const CURRENCY_OPTIONS = [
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
  "NZD",
  "SEK",
  "NOK",
  "BRL",
  "MXN",
  "ZAR",
];

const STATUS_LABELS = {
  live: "Live",
  stale: "Cached",
  error: "Error",
  loading: "Loading",
  idle: "Idle",
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function cacheUsage() {
  let entries = 0;
  let bytes = 0;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key || !key.startsWith(STORAGE_KEYS.cachePrefix)) continue;
      entries += 1;
      bytes += (key.length + (localStorage.getItem(key)?.length || 0)) * 2;
    }
  } catch {
    return { entries: 0, bytes: 0 };
  }
  return { entries, bytes };
}

export function render(root) {
  let destroyed = false;
  let refreshing = false;

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Personal",
      title: "Settings",
      description:
        "Control appearance, regional defaults, data credentials and local storage. Every provider is shown with its current status and last update.",
      actions: `<button class="btn btn-primary" type="button" data-refresh-data>${icon(
        "refresh-cw"
      )} Refresh data</button>`,
      meta: `<span class="page-meta-item">${icon("settings-2")} Saved locally</span><span class="page-meta-item">${icon(
        "shield"
      )} No Tickr account</span>`,
    })}
    <div id="settingsAlerts"></div>
    <div class="settings-grid">
      <section class="card settings-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Appearance</h2>
            <p class="card-subtitle">Dark is the default; the choice persists on this device.</p>
          </div>
        </div>
        <div class="theme-choices" id="themeChoices"></div>
        <div class="setting-row">
          <div class="setting-copy">
            <div class="setting-title">Compact sidebar</div>
            <p class="setting-description">Collapse desktop navigation to icons and keep more room for data.</p>
          </div>
          <div class="setting-control">
            <button class="switch" id="sidebarSwitch" type="button" role="switch" aria-checked="false" aria-label="Collapse sidebar"></button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <div class="setting-title">Reduced motion</div>
            <p class="setting-description">Animations follow your operating system's accessibility preference.</p>
          </div>
          <div class="setting-control" id="motionPreference"></div>
        </div>
      </section>

      <section class="card settings-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Regional</h2>
            <p class="card-subtitle">Applied to crypto prices and currency conversion.</p>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <div class="setting-title">Base currency</div>
            <p class="setting-description">Changes the quote currency for crypto assets. Cached rows in the old currency are discarded.</p>
          </div>
          <div class="setting-control">
            <select class="select" id="baseCurrencySelect" aria-label="Base currency" style="width:130px"></select>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <div class="setting-title">Reference FX base</div>
            <p class="setting-description">ExchangeRate-API publishes rates per US dollar; conversions use cross rates.</p>
          </div>
          <div class="setting-control"><span class="badge badge-outline">USD</span></div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <div class="setting-title">Provider cache</div>
            <p class="setting-description">Successful responses are cached briefly and labelled when served after a failure.</p>
          </div>
          <div class="setting-control"><span class="badge badge-outline">60s–24h</span></div>
        </div>
      </section>
    </div>

    <section class="card settings-card mt-4" id="stockKeyCard">
      <div class="card-header">
        <div>
          <h2 class="card-title">Stock data integration</h2>
          <p class="card-subtitle">Managed securely on the Tickr backend server via Finnhub.</p>
        </div>
        <span class="badge badge-positive" id="stockKeyBadge">Server-managed</span>
      </div>
      <div id="stockKeyBody"></div>
    </section>

    <section class="card mt-4" id="providerSection">
      <div class="card-header">
        <div>
          <h2 class="card-title">Data providers</h2>
          <p class="card-subtitle">Requests go directly from this browser. Statuses reflect the latest attempt.</p>
        </div>
        <span class="badge badge-outline" id="providerSummary"></span>
      </div>
      <div class="provider-table" id="providerTable"></div>
    </section>

    <section class="card settings-card mt-4">
      <div class="card-header">
        <div>
          <h2 class="card-title">Storage &amp; privacy</h2>
          <p class="card-subtitle">Everything Tickr stores lives in this browser's localStorage.</p>
        </div>
      </div>
      <div id="storageBody"></div>
    </section>

    <section class="card settings-card mt-4">
      <div class="card-header">
        <div>
          <h2 class="card-title">About Tickr</h2>
          <p class="card-subtitle">Static financial intelligence, no accounts and no server-side storage.</p>
        </div>
      </div>
      <div class="card-body">
        <p class="text-xs text-muted" style="line-height:1.7">
          Tickr provides financial information for educational and informational purposes only. It does not
          provide personalized investment advice or guarantee the accuracy or availability of third-party market
          data.
        </p>
        <div class="settings-actions">
          <a class="section-link" href="#/privacy">Privacy ${icon("arrow-right")}</a>
          <a class="section-link" href="#/terms">Terms ${icon("arrow-right")}</a>
          <a class="section-link" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">CoinGecko ${icon("external-link")}</a>
          <a class="section-link" href="https://finnhub.io" target="_blank" rel="noopener noreferrer">Finnhub ${icon("external-link")}</a>
        </div>
      </div>
    </section>
  `;
  mountIcons(root);

  const alertsEl = document.getElementById("settingsAlerts");
  const themeEl = document.getElementById("themeChoices");
  const baseSelect = document.getElementById("baseCurrencySelect");
  const sidebarSwitch = document.getElementById("sidebarSwitch");
  const stockKeyBody = document.getElementById("stockKeyBody");
  const stockKeyBadge = document.getElementById("stockKeyBadge");
  const providerTable = document.getElementById("providerTable");
  const providerSummary = document.getElementById("providerSummary");
  const storageBody = document.getElementById("storageBody");

  function renderAlerts(message) {
    alertsEl.innerHTML = message
      ? `<div class="mb-4">${noteBanner({
          tone: "warning",
          iconName: "alert-triangle",
          text: message,
        })}</div>`
      : "";
    mountIcons(alertsEl);
  }

  function renderThemeChoices() {
    const choices = [
      { value: "dark", label: "Dark", preview: "" },
      { value: "light", label: "Light", preview: "theme-preview-light" },
      { value: "system", label: "System", preview: "theme-preview-system" },
    ];
    themeEl.innerHTML = choices
      .map(
        (choice) => `
        <button class="theme-choice" type="button" data-theme-choice="${choice.value}" aria-pressed="${
          state.theme === choice.value ? "true" : "false"
        }">
          <span class="theme-preview ${choice.preview}">
            <span class="theme-preview-bars"><span></span><span></span><span></span></span>
          </span>
          <span class="theme-choice-label">${choice.label}</span>
        </button>
      `
      )
      .join("");
    mountIcons(themeEl);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const motion = document.getElementById("motionPreference");
    if (motion) {
      motion.innerHTML = `<span class="badge ${reduced ? "badge-accent" : "badge-outline"}">${
        reduced ? "Reduced" : "Standard"
      }</span>`;
    }
  }

  function renderBaseCurrency() {
    const codes = Array.from(new Set([...CURRENCY_OPTIONS, state.baseCurrency]));
    baseSelect.innerHTML = codes
      .map(
        (code) =>
          `<option value="${escapeHtml(code)}"${code === state.baseCurrency ? " selected" : ""}>${escapeHtml(
            code
          )} — ${escapeHtml(formatCurrencyName(code))}</option>`
      )
      .join("");
    baseSelect.value = state.baseCurrency;
  }

  function renderSidebarSwitch() {
    sidebarSwitch.setAttribute("aria-checked", String(state.sidebarCollapsed));
  }

  function renderProviders() {
    const list = getProviderList();
    const summary = getProviderSummary();
    const toneClass =
      summary.state === "live"
        ? "badge-positive"
        : summary.state === "error"
          ? "badge-negative"
          : summary.state === "stale"
            ? "badge-warning"
            : "badge-outline";
    providerSummary.className = `badge ${toneClass}`;
    providerSummary.textContent = summary.title;
    providerSummary.title = summary.meta;

    providerTable.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Provider</th>
              <th scope="col">Status</th>
              <th scope="col">Last update</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map((provider) => {
                const isStockWithoutKey = provider.key === "stocks" && !state.stockKey;
                const status = isStockWithoutKey ? "idle" : provider.status || "idle";
                const statusText = isStockWithoutKey ? "Not configured" : STATUS_LABELS[status] || status;
                const lastUpdated = provider.lastUpdated
                  ? `<span title="${escapeHtml(formatDateTime(provider.lastUpdated))}">${escapeHtml(
                      formatRelativeTime(provider.lastUpdated)
                    )}</span>`
                  : `<span class="text-muted">—</span>`;
                const details = isStockWithoutKey
                  ? "Add a Finnhub key below to enable stock quotes and candles."
                  : provider.error
                    ? `<span style="color:var(--negative)">${escapeHtml(
                        provider.error.message || String(provider.error)
                      )}</span>`
                    : escapeHtml(provider.freshness || provider.attribution || "");
                const sourceUrl = safeUrl(provider.sourceUrl);
                return `
                  <tr>
                    <td>
                      <span class="asset-name">${escapeHtml(provider.label)}</span><br>
                      <span class="asset-symbol">${escapeHtml(provider.attribution || "")}</span>
                    </td>
                    <td>
                      <span class="row" style="gap:6px">
                        <span class="status-dot" data-state="${escapeHtml(status)}" aria-hidden="true"></span>
                        <span>${escapeHtml(statusText)}</span>
                      </span>
                    </td>
                    <td>${lastUpdated}</td>
                    <td>
                      <div class="text-xs">${details}</div>
                      ${
                        sourceUrl
                          ? `<a class="section-link mt-2" href="${escapeHtml(
                              sourceUrl
                            )}" target="_blank" rel="noopener noreferrer">Provider ${icon(
                              "external-link"
                            )}</a>`
                          : ""
                      }
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
    mountIcons(providerTable);
  }

  function stockKeyMessage(text, tone = "muted") {
    const el = document.getElementById("stockKeyMessage");
    if (!el) return;
    el.textContent = text;
    el.style.color = tone === "error" ? "var(--negative)" : "var(--text-muted)";
  }

  function bindStockKeyActions() {
    const form = document.getElementById("settingsStockKeyForm");
    const input = document.getElementById("settingsStockKeyInput");
    const save = document.getElementById("settingsStockKeySave");
    const verify = document.getElementById("settingsStockKeyVerify");
    const remove = document.getElementById("settingsStockKeyRemove");

    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const candidate = String(input?.value || "").trim();
      if (!candidate) {
        stockKeyMessage("Enter a Finnhub API key first.", "error");
        return;
      }
      stockKeyMessage("Testing the key with Finnhub…");
      if (save) {
        save.disabled = true;
        save.innerHTML = `${icon("loader")} Testing…`;
        mountIcons(save);
      }
      try {
        await testStockKey(candidate);
        if (destroyed) return;
        setStockKey(candidate);
        toast("Finnhub key saved and verified.", { type: "success", icon: "check" });
      } catch (error) {
        stockKeyMessage(
          error.code === "unauthorized"
            ? "Finnhub rejected this key. Check the key and try again."
            : error.message || "The key could not be verified.",
          "error"
        );
      } finally {
        if (!destroyed && save) {
          save.disabled = false;
          save.innerHTML = `${icon("check")} Save &amp; test`;
          mountIcons(save);
        }
      }
    });

    verify?.addEventListener("click", async () => {
      if (!state.stockKey) return;
      stockKeyMessage("Verifying the saved key…");
      verify.disabled = true;
      verify.innerHTML = `${icon("loader")} Verifying…`;
      mountIcons(verify);
      try {
        await testStockKey(state.stockKey);
        if (destroyed) return;
        stockKeyMessage("The saved key responded successfully.");
        toast("Finnhub key verified.", { type: "success", icon: "check" });
      } catch (error) {
        if (destroyed) return;
        stockKeyMessage(error.message || "The saved key could not be verified.", "error");
      } finally {
        if (!destroyed && verify) {
          verify.disabled = false;
          verify.innerHTML = `${icon("shield-check")} Verify saved key`;
          mountIcons(verify);
        }
      }
    });

    remove?.addEventListener("click", async () => {
      const confirmed = await confirmDialog({
        title: "Remove Finnhub key?",
        copy: "Stock quotes, search and candles will stop working until a new key is added. Crypto, FX and news are unaffected.",
        confirmLabel: "Remove key",
        tone: "danger",
      });
      if (!confirmed || destroyed) return;
      setStockKey("");
      toast("Finnhub key removed from this browser.", { type: "info", icon: "key-round" });
    });
  }

function renderStockKey() {
    stockKeyBadge.className = "badge badge-positive";
    stockKeyBadge.textContent = "Server-managed";

    stockKeyBody.innerHTML = `
      <div class="settings-form">
        <p class="text-xs text-muted" style="line-height:1.6">
          Stock quotes, company profiles, and symbol searches are proxied through the Tickr backend API.
          API credentials remain safely on the server and are never exposed to the browser.
        </p>
        <div class="settings-actions">
          <button class="btn btn-secondary" type="button" id="settingsStockKeyVerify">${icon(
            "shield-check"
          )} Test backend connection</button>
          <a class="btn btn-ghost" href="#/stocks">${icon("candlestick-chart")} Open stocks</a>
        </div>
        <p class="text-xs mt-2" id="stockKeyMessage"></p>
      </div>
    `;
    mountIcons(stockKeyBody);

    document.getElementById("settingsStockKeyVerify")?.addEventListener("click", async () => {
      const btn = document.getElementById("settingsStockKeyVerify");
      stockKeyMessage("Testing connection to Tickr backend…");
      if (btn) btn.disabled = true;
      try {
        await testStockKey();
        if (destroyed) return;
        stockKeyMessage("Tickr backend responded successfully.");
        toast("Stock backend verified.", { type: "success", icon: "check" });
      } catch (error) {
        if (destroyed) return;
        stockKeyMessage(error.message || "Backend could not be reached.", "error");
      } finally {
        if (!destroyed && btn) btn.disabled = false;
      }
    });
  }

  function renderStorage() {
    const cache = cacheUsage();
    storageBody.innerHTML = `
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">Watchlist</div>
          <p class="setting-description">${state.watchlist.length} saved asset${
            state.watchlist.length === 1 ? "" : "s"
          } and their last known quotes.</p>
        </div>
        <a class="section-link" href="#/watchlist">Open ${icon("arrow-right")}</a>
      </div>
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">Saved articles</div>
          <p class="setting-description">${state.savedArticles.length} article summar${
            state.savedArticles.length === 1 ? "y" : "ies"
          } stored locally.</p>
        </div>
        <a class="section-link" href="#/saved">Open ${icon("arrow-right")}</a>
      </div>
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-title">Provider cache</div>
          <p class="setting-description">${cache.entries} cached response${
            cache.entries === 1 ? "" : "s"
          } · ${formatBytes(cache.bytes)}. Clearing forces fresh provider requests.</p>
        </div>
        <button class="btn btn-sm btn-secondary" type="button" id="clearCacheBtn">${icon(
          "database"
        )} Clear cache</button>
      </div>
      <div class="setting-row danger-row">
        <div class="setting-copy">
          <div class="setting-title">Reset local data</div>
          <p class="setting-description">Removes watchlist, saved articles, cache and the Finnhub key. Theme and base currency are kept.</p>
        </div>
        <button class="btn btn-sm btn-danger" type="button" id="resetDataBtn">${icon(
          "rotate-ccw"
        )} Reset</button>
      </div>
    `;
    mountIcons(storageBody);

    document.getElementById("clearCacheBtn")?.addEventListener("click", () => {
      clearProviderCache();
      renderStorage();
      toast("Provider cache cleared.", { type: "success", icon: "database" });
    });

    document.getElementById("resetDataBtn")?.addEventListener("click", async () => {
      const confirmed = await confirmDialog({
        title: "Reset local data?",
        copy: "This clears your watchlist, saved articles, cached provider responses and the Finnhub key from this browser. Theme and base currency are kept. This cannot be undone.",
        confirmLabel: "Reset data",
        tone: "danger",
      });
      if (!confirmed || destroyed) return;
      resetLocalData();
      renderAll();
      toast("Local data reset.", { type: "success", icon: "rotate-ccw" });
    });
  }

  function renderAll() {
    renderThemeChoices();
    renderBaseCurrency();
    renderSidebarSwitch();
    renderProviders();
    renderStockKey();
    renderStorage();
  }

  async function refreshData() {
    if (refreshing) return;
    refreshing = true;
    const button = root.querySelector("[data-refresh-data]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    const errors = await loadOverviewData({ force: true });
    if (state.stockKey) {
      const indexErrors = await loadIndicesData({ force: true });
      Object.assign(errors, indexErrors);
    }
    if (destroyed) return;
    refreshing = false;
    if (button) {
      button.disabled = false;
      button.innerHTML = `${icon("refresh-cw")} Refresh data`;
      mountIcons(button);
    }
    renderProviders();
    const failed = Object.keys(errors).length;
    if (failed > 0) {
      renderAlerts(
        `${failed} provider request${failed === 1 ? "" : "s"} failed. The affected sections show an unavailable or cached state — no values were estimated.`
      );
      toast("Some provider requests failed.", { type: "warning", icon: "wifi-off" });
    } else {
      renderAlerts("");
      toast("Provider data refreshed.", { type: "success", icon: "check" });
    }
  }

  const onThemeClick = (event) => {
    const button = event.target.closest("[data-theme-choice]");
    if (!button) return;
    const value = button.getAttribute("data-theme-choice");
    if (!value) return;
    setTheme(value);
    renderThemeChoices();
  };

  baseSelect.addEventListener("change", () => {
    const code = baseSelect.value;
    setBaseCurrency(code);
    toast(`Base currency set to ${code}. Cached crypto prices will refresh on the next view.`, {
      type: "info",
      icon: "circle-dollar-sign",
    });
  });

  sidebarSwitch.addEventListener("click", () => {
    setSidebarCollapsed(!state.sidebarCollapsed);
    renderSidebarSwitch();
  });

  root.addEventListener("click", onThemeClick);
  root.querySelector("[data-refresh-data]")?.addEventListener("click", refreshData);

  const unsubscribers = [
    on("tickr:providers", () => {
      if (!destroyed) renderProviders();
    }),
    on("tickr:stock-key", () => {
      if (!destroyed) {
        renderStockKey();
        renderProviders();
      }
    }),
    on("tickr:theme", () => {
      if (!destroyed) renderThemeChoices();
    }),
    on("tickr:sidebar", () => {
      if (!destroyed) renderSidebarSwitch();
    }),
    on("tickr:cache-cleared", () => {
      if (!destroyed) renderStorage();
    }),
  ];

  renderAll();

  return () => {
    destroyed = true;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    root.removeEventListener("click", onThemeClick);
  };
}
