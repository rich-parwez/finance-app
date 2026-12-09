/* ============================================================
   Persistent application state
   ============================================================ */

const KEYS = {
  theme: "tickr.theme",
  baseCurrency: "tickr.baseCurrency",
  watchlist: "tickr.watchlist.v2",
  savedArticles: "tickr.savedArticles.v2",
  stockKey: "tickr.stockKey",
  onboarding: "tickr.onboardingDismissed",
  sidebar: "tickr.sidebarCollapsed",
  chartAsset: "tickr.chartAsset",
  chartRange: "tickr.chartRange",
  cachePrefix: "tickr.cache.v1.",
};

const PROVIDER_DEFAULTS = {
  crypto: {
    label: "CoinGecko",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://www.coingecko.com/en/api",
    attribution: "Powered by CoinGecko",
    freshness: "Aggregated market data",
  },
  fx: {
    label: "ExchangeRate-API",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://www.exchangerate-api.com",
    attribution: "Rates by ExchangeRate-API",
    freshness: "Daily reference rates",
  },
  news: {
    label: "MarketWatch RSS",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://feeds.content.dowjones.io/public/rss/mw_topstories",
    attribution: "MarketWatch — Top Stories via RSS",
    freshness: "Publisher RSS feed",
  },
  fearGreed: {
    label: "Alternative.me",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://alternative.me/crypto/fear-and-greed-index/",
    attribution: "Crypto Fear & Greed by Alternative.me",
    freshness: "Crypto sentiment, updated daily",
  },
  stocks: {
    label: "Finnhub",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://finnhub.io",
    attribution: "Market data by Finnhub",
    freshness: "Provider-dependent",
  },
  frankfurter: {
    label: "Frankfurter",
    status: "idle",
    lastUpdated: null,
    error: null,
    sourceUrl: "https://frankfurter.dev",
    attribution: "Reference rates from Frankfurter (ECB)",
    freshness: "Daily reference rates",
  },
};

export const state = {
  loaded: false,
  theme: "dark",
  baseCurrency: "USD",
  watchlist: [],
  savedArticles: [],
  stockKey: "backend",
  onboardingDismissed: false,
  sidebarCollapsed: false,
  chartAsset: "bitcoin",
  chartRange: "1D",
  providers: structuredCloneSafe(PROVIDER_DEFAULTS),
  data: {
    cryptoMarkets: null,
    cryptoGlobal: null,
    cryptoPrices: null,
    fx: null,
    fxHistory: null,
    news: null,
    fearGreed: null,
    indices: null,
    stockQuotes: {},
    stockProfiles: {},
    stockSearch: {},
    charts: {},
  },
  ui: {
    currentRoute: "overview",
    newsCategory: "ALL",
    newsQuery: "",
    newsSort: "newest",
    marketTab: "crypto",
    cryptoCurrency: "USD",
    cryptoQuery: "",
    cryptoSort: "market_cap",
    stockSymbol: null,
  },
};

function structuredCloneSafe(value) {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function readRaw(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeRaw(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage may be unavailable */
  }
}

function readJson(key, fallback) {
  const raw = readRaw(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  return writeRaw(key, JSON.stringify(value));
}

function readBoolean(key, fallback = false) {
  const raw = readRaw(key);
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return fallback;
}

function writeBoolean(key, value) {
  writeRaw(key, value ? "1" : "0");
}

export function loadState() {
  if (state.loaded) return state;

  const theme = readRaw(KEYS.theme);
  state.theme = theme === "light" || theme === "system" ? theme : "dark";
  state.baseCurrency = normalizeCurrency(readRaw(KEYS.baseCurrency) || "USD");
  state.watchlist = normalizeWatchlist(readJson(KEYS.watchlist, []));
  state.savedArticles = normalizeSavedArticles(readJson(KEYS.savedArticles, []));
  state.stockKey = String(readRaw(KEYS.stockKey) || "backend").trim();
  state.onboardingDismissed = readBoolean(KEYS.onboarding, false);
  state.sidebarCollapsed = readBoolean(KEYS.sidebar, false);
  state.chartAsset = readRaw(KEYS.chartAsset) || "bitcoin";
  state.chartRange = normalizeRange(readRaw(KEYS.chartRange) || "1D");

  state.providers = structuredCloneSafe(PROVIDER_DEFAULTS);

  state.loaded = true;
  applyTheme(state.theme, { animate: false, persist: false });
  return state;
}

export function normalizeCurrency(value) {
  const code = String(value || "").toUpperCase().trim();
  return /^[A-Z]{3}$/.test(code) ? code : "USD";
}

export function normalizeRange(value) {
  return ["1D", "1W", "1M", "1Y"].includes(value) ? value : "1D";
}

function normalizeWatchlist(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map((item) => {
      if (!item || (item.type !== "crypto" && item.type !== "stock")) return null;
      const id = String(item.id || "").trim();
      const symbol = String(item.symbol || "").trim();
      if (!id || !symbol) return null;
      const key = `${item.type}:${id}`;
      if (seen.has(key)) return null;
      seen.add(key);
      return {
        type: item.type,
        id,
        symbol,
        name: String(item.name || symbol).trim(),
        image: typeof item.image === "string" ? item.image : "",
        addedAt: item.addedAt || new Date().toISOString(),
        quote: item.quote && typeof item.quote === "object" ? item.quote : null,
      };
    })
    .filter(Boolean)
    .slice(0, 50);
}

function normalizeSavedArticles(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map((item) => {
      if (!item || !item.id || !item.title) return null;
      const id = String(item.id);
      if (seen.has(id)) return null;
      seen.add(id);
      return {
        id,
        title: String(item.title),
        description: String(item.description || ""),
        url: typeof item.url === "string" ? item.url : "",
        image: typeof item.image === "string" ? item.image : "",
        source: String(item.source || ""),
        author: String(item.author || ""),
        publishedAt: item.publishedAt || null,
        category: String(item.category || "Business"),
        savedAt: item.savedAt || new Date().toISOString(),
      };
    })
    .filter(Boolean)
    .slice(0, 100);
}

/* ---------- Theme ---------- */

let themeTransitionTimer = null;
let systemThemeMedia = null;

export function resolveTheme(preference) {
  if (preference === "light" || preference === "dark") return preference;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

export function applyTheme(preference, options = {}) {
  const normalized = preference === "light" || preference === "system" ? preference : "dark";
  const effective = resolveTheme(normalized);
  state.theme = normalized;

  if (options.animate !== false && !prefersReducedMotion()) {
    document.documentElement.classList.add("theme-transition");
    clearTimeout(themeTransitionTimer);
    themeTransitionTimer = window.setTimeout(() => {
      document.documentElement.classList.remove("theme-transition");
    }, 260);
  }

  document.documentElement.dataset.theme = effective;
  document.documentElement.dataset.themePreference = normalized;
  document.documentElement.style.colorScheme = effective;

  if (options.persist !== false) writeRaw(KEYS.theme, normalized);

  emit("tickr:theme", { preference: normalized, effective });
  return effective;
}

export function setTheme(preference) {
  return applyTheme(preference, { animate: true, persist: true });
}

export function toggleTheme() {
  const current = document.documentElement.dataset.theme || resolveTheme(state.theme);
  return setTheme(current === "dark" ? "light" : "dark");
}

export function initSystemThemeListener() {
  if (!window.matchMedia || systemThemeMedia) return;
  systemThemeMedia = window.matchMedia("(prefers-color-scheme: light)");
  const handler = () => {
    if (state.theme === "system") applyTheme("system", { animate: false, persist: false });
  };
  if (typeof systemThemeMedia.addEventListener === "function") {
    systemThemeMedia.addEventListener("change", handler);
  } else if (typeof systemThemeMedia.addListener === "function") {
    systemThemeMedia.addListener(handler);
  }
}

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/* ---------- Base currency ---------- */

export function setBaseCurrency(currency) {
  const normalized = normalizeCurrency(currency);
  if (state.baseCurrency === normalized) return normalized;
  state.baseCurrency = normalized;
  state.data.cryptoMarkets = null;
  state.data.charts = {};
  writeRaw(KEYS.baseCurrency, normalized);
  emit("tickr:state", { key: "baseCurrency", value: normalized });
  return normalized;
}

/* ---------- Watchlist ---------- */

export function isInWatchlist(type, id) {
  return state.watchlist.some((item) => item.type === type && item.id === id);
}

export function toggleWatchlist(item) {
  if (!item || (item.type !== "crypto" && item.type !== "stock") || !item.id) {
    return { added: false, reason: "invalid" };
  }
  const index = state.watchlist.findIndex(
    (entry) => entry.type === item.type && entry.id === item.id
  );
  if (index >= 0) {
    state.watchlist.splice(index, 1);
    persistWatchlist();
    emit("tickr:watchlist", { action: "removed", item });
    return { added: false };
  }
  if (state.watchlist.length >= 50) {
    return { added: false, reason: "limit" };
  }
  const entry = {
    type: item.type,
    id: String(item.id),
    symbol: String(item.symbol || item.id),
    name: String(item.name || item.symbol || item.id),
    image: typeof item.image === "string" ? item.image : "",
    addedAt: new Date().toISOString(),
    quote: item.quote || null,
  };
  state.watchlist.push(entry);
  persistWatchlist();
  emit("tickr:watchlist", { action: "added", item: entry });
  return { added: true };
}

export function removeFromWatchlist(type, id) {
  const index = state.watchlist.findIndex((item) => item.type === type && item.id === id);
  if (index < 0) return false;
  const [removed] = state.watchlist.splice(index, 1);
  persistWatchlist();
  emit("tickr:watchlist", { action: "removed", item: removed });
  return true;
}

export function updateWatchlistQuote(type, id, quote) {
  const item = state.watchlist.find((entry) => entry.type === type && entry.id === id);
  if (!item) return;
  item.quote = {
    price: Number.isFinite(Number(quote.price)) ? Number(quote.price) : null,
    change24h: Number.isFinite(Number(quote.change24h)) ? Number(quote.change24h) : null,
    currency: quote.currency || state.baseCurrency,
    asOf: quote.asOf || new Date().toISOString(),
    source: quote.source || "",
  };
  persistWatchlist();
}

export function persistWatchlist() {
  writeJson(KEYS.watchlist, state.watchlist);
}

export function clearWatchlist() {
  state.watchlist = [];
  persistWatchlist();
  emit("tickr:watchlist", { action: "cleared" });
}

/* ---------- Saved articles ---------- */

export function isArticleSaved(id) {
  return state.savedArticles.some((item) => item.id === id);
}

export function toggleSavedArticle(article) {
  if (!article || !article.id) return { saved: false, reason: "invalid" };
  const index = state.savedArticles.findIndex((item) => item.id === article.id);
  if (index >= 0) {
    state.savedArticles.splice(index, 1);
    persistSavedArticles();
    emit("tickr:saved", { action: "removed", article });
    return { saved: false };
  }
  if (state.savedArticles.length >= 100) {
    return { saved: false, reason: "limit" };
  }
  const snapshot = {
    id: String(article.id),
    title: String(article.title || "Untitled article"),
    description: String(article.description || ""),
    url: typeof article.url === "string" ? article.url : "",
    image: typeof article.image === "string" ? article.image : "",
    source: String(article.source || ""),
    author: String(article.author || ""),
    publishedAt: article.publishedAt || null,
    category: String(article.category || "Business"),
    savedAt: new Date().toISOString(),
  };
  state.savedArticles.unshift(snapshot);
  persistSavedArticles();
  emit("tickr:saved", { action: "added", article: snapshot });
  return { saved: true };
}

export function removeSavedArticle(id) {
  const index = state.savedArticles.findIndex((item) => item.id === id);
  if (index < 0) return false;
  const [removed] = state.savedArticles.splice(index, 1);
  persistSavedArticles();
  emit("tickr:saved", { action: "removed", article: removed });
  return true;
}

export function persistSavedArticles() {
  writeJson(KEYS.savedArticles, state.savedArticles);
}

export function clearSavedArticles() {
  state.savedArticles = [];
  persistSavedArticles();
  emit("tickr:saved", { action: "cleared" });
}

/* ---------- Settings ---------- */

export function setStockKey(value) {
  const key = String(value || "").trim();
  state.stockKey = key;
  if (key) writeRaw(KEYS.stockKey, key);
  else removeRaw(KEYS.stockKey);
  state.providers.stocks.status = "idle";
  state.providers.stocks.error = null;
  emit("tickr:stock-key", { hasKey: Boolean(key) });
  emit("tickr:providers");
}

export function setSidebarCollapsed(value) {
  state.sidebarCollapsed = Boolean(value);
  writeBoolean(KEYS.sidebar, state.sidebarCollapsed);
  emit("tickr:sidebar", { collapsed: state.sidebarCollapsed });
}

export function dismissOnboarding() {
  state.onboardingDismissed = true;
  writeBoolean(KEYS.onboarding, true);
  emit("tickr:onboarding", { dismissed: true });
}

export function setChartPreference(assetId, range) {
  if (assetId) {
    state.chartAsset = assetId;
    writeRaw(KEYS.chartAsset, assetId);
  }
  if (range) {
    state.chartRange = normalizeRange(range);
    writeRaw(KEYS.chartRange, state.chartRange);
  }
}

/* ---------- Providers ---------- */

export function setProviderStatus(key, patch) {
  if (!state.providers[key]) return;
  Object.assign(state.providers[key], patch || {});
  emit("tickr:providers", { key, provider: state.providers[key] });
}

export function setProviderLoading(key) {
  setProviderStatus(key, { status: "loading", error: null });
}

export function getProviderSummary() {
  const required = ["crypto", "fx", "news"];
  if (state.stockKey) required.push("stocks");
  const statuses = required.map((key) => state.providers[key]?.status || "idle");

  if (statuses.some((status) => status === "error")) {
    return {
      state: "error",
      title: "Data degraded",
      meta: "One or more providers need attention",
    };
  }
  if (statuses.some((status) => status === "loading" || status === "idle")) {
    return {
      state: "loading",
      title: "Connecting data",
      meta: "Fetching from providers",
    };
  }
  if (statuses.some((status) => status === "stale")) {
    return {
      state: "stale",
      title: "Showing cached data",
      meta: "A provider is temporarily unavailable",
    };
  }
  return {
    state: "live",
    title: "Data live",
    meta: "Configured providers responding",
  };
}

export function getProviderList() {
  return Object.entries(state.providers).map(([key, provider]) => ({
    key,
    ...provider,
  }));
}

/* ---------- Cache ---------- */

export function clearProviderCache() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && key.startsWith(KEYS.cachePrefix)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    /* ignore */
  }
  emit("tickr:cache-cleared");
}

export function clearLegacyBookmarks() {
  removeRaw("tickr_saved");
  removeRaw("theme");
}

export function hasLegacyBookmarks() {
  return Boolean(readRaw("tickr_saved"));
}

export function resetLocalData() {
  clearWatchlist();
  clearSavedArticles();
  clearProviderCache();
  clearLegacyBookmarks();
  removeRaw(KEYS.stockKey);
  state.stockKey = "backend";
  removeRaw(KEYS.onboarding);
  state.onboardingDismissed = false;
  emit("tickr:reset");
}

/* ---------- Events ---------- */

export function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function on(name, handler) {
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}

export const STORAGE_KEYS = KEYS;
