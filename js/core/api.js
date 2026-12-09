/* ============================================================
   Provider adapters and data integrity layer

   Rules:
   - Never fabricate values.
   - Every successful response carries source + timestamp.
   - Failed requests throw; cached data may be returned and is
     explicitly marked stale.
   ============================================================ */

import {
  STORAGE_KEYS,
  setProviderLoading,
  setProviderStatus,
} from "./store.js";
import {
  hashString,
  isFiniteNumber,
  samplePairs,
  sampleSeries,
} from "./format.js";

import { BACKEND_API } from "./config.js";
const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const FINNHUB_BASE = "https://finnhub.io/api/v1";
const NEWS_FEED = "https://feeds.content.dowjones.io/public/rss/mw_topstories";
const NEWS_PROXY = "https://api.rss2json.com/v1/api.json?rss_url=";
const FX_LATEST = "https://open.er-api.com/v6/latest/USD";
const FEAR_GREED = "https://api.alternative.me/fng/?limit=2";
const FRANKFURTER_BASE = "https://api.frankfurter.dev/v1";

const TTL = {
  cryptoMarkets: 90 * 1000,
  cryptoGlobal: 5 * 60 * 1000,
  cryptoPrices: 60 * 1000,
  cryptoChart: 2 * 60 * 1000,
  coinSearch: 5 * 60 * 1000,
  fx: 60 * 60 * 1000,
  fxHistory: 6 * 60 * 60 * 1000,
  news: 5 * 60 * 1000,
  fearGreed: 10 * 60 * 1000,
  stockQuote: 60 * 1000,
  stockProfile: 24 * 60 * 60 * 1000,
  stockSearch: 5 * 60 * 1000,
  stockCandles: 5 * 60 * 1000,
  indices: 60 * 1000,
};

export class ApiError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "ApiError";
    this.code = options.code || "unknown";
    this.status = options.status || null;
    this.url = options.url || "";
    this.retryAfter = options.retryAfter || null;
    this.cachedAt = options.cachedAt || null;
  }
}

export class ProviderNotConfiguredError extends ApiError {
  constructor(message = "A stock data provider is not configured.") {
    super(message, { code: "no_provider" });
    this.name = "ProviderNotConfiguredError";
  }
}

/* ---------- HTTP and cache ---------- */

function cacheKey(key) {
  return `${STORAGE_KEYS.cachePrefix}${key}`;
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(cacheKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.t !== "number" || !("data" in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(cacheKey(key), JSON.stringify({ t: Date.now(), data }));
  } catch {
    /* quota or privacy mode: the in-memory result still works */
  }
}

async function requestOnce(url, options = {}) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeout || 12000);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });

    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body?.error || body?.message || body?.status?.error_message || "";
      } catch {
        /* response may not be JSON */
      }
      const retryAfter = response.headers.get("Retry-After");
      if (response.status === 429) {
        throw new ApiError(
          "The provider rate limit was reached. Please wait before refreshing.",
          { code: "rate_limit", status: 429, url, retryAfter }
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new ApiError(
          detail || "The provider rejected this request. Check the provider key or plan.",
          { code: "unauthorized", status: response.status, url }
        );
      }
      if (response.status === 404) {
        throw new ApiError(detail || "The requested data was not found.", {
          code: "not_found",
          status: 404,
          url,
        });
      }
      if (response.status >= 500) {
        throw new ApiError("The provider is temporarily unavailable.", {
          code: "provider_error",
          status: response.status,
          url,
        });
      }
      throw new ApiError(detail || `Provider returned HTTP ${response.status}.`, {
        code: "http_error",
        status: response.status,
        url,
      });
    }

    try {
      return await response.json();
    } catch {
      throw new ApiError("The provider returned an unexpected response.", {
        code: "invalid_json",
        url,
      });
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === "AbortError") {
      throw new ApiError("The provider request timed out.", { code: "timeout", url });
    }
    if (!navigator.onLine) {
      throw new ApiError("You appear to be offline.", { code: "offline", url });
    }
    throw new ApiError("The provider could not be reached. Check your connection.", {
      code: "network",
      url,
      cachedAt: error.cachedAt || null,
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

const RETRYABLE_CODES = new Set(["rate_limit", "provider_error", "timeout", "network"]);

async function requestJson(url, options = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await requestOnce(url, options);
    } catch (error) {
      if (attempt >= 1 || !RETRYABLE_CODES.has(error.code)) throw error;
      const retryAfter = Number(error.retryAfter);
      const waitMs =
        error.code === "rate_limit"
          ? Math.min(4000, Math.max(1000, Number.isFinite(retryAfter) ? retryAfter * 1000 : 1500))
          : 500;
      await new Promise((resolve) => window.setTimeout(resolve, waitMs));
    }
  }
}

async function cachedJson(key, ttl, url, options = {}) {
  const cached = readCache(key);
  const now = Date.now();
  if (!options.force && cached && now - cached.t < ttl) {
    return {
      data: cached.data,
      fetchedAt: new Date(cached.t).toISOString(),
      cached: true,
      stale: false,
      error: null,
    };
  }

  try {
    const data = await requestJson(url, options);
    writeCache(key, data);
    return {
      data,
      fetchedAt: new Date().toISOString(),
      cached: false,
      stale: false,
      error: null,
    };
  } catch (error) {
    if (cached) {
      return {
        data: cached.data,
        fetchedAt: new Date(cached.t).toISOString(),
        cached: true,
        stale: true,
        error,
      };
    }
    throw error;
  }
}

function makeMeta({
  source,
  sourceUrl,
  asOf,
  fetchedAt,
  freshness,
  attribution,
  cached = false,
  stale = false,
  error = null,
}) {
  return {
    source,
    sourceUrl,
    asOf: asOf || fetchedAt,
    fetchedAt: fetchedAt || new Date().toISOString(),
    freshness,
    attribution,
    status: stale ? "stale" : "live",
    cached,
    error: error ? error.message : null,
    errorCode: error ? error.code : null,
  };
}

async function track(providerKey, fn) {
  setProviderLoading(providerKey);
  try {
    const result = await fn();
    setProviderStatus(providerKey, {
      status: result.meta.status,
      lastUpdated: result.meta.asOf || result.meta.fetchedAt,
      error: result.meta.error || null,
    });
    return result;
  } catch (error) {
    setProviderStatus(providerKey, {
      status: "error",
      error: error.message || "Provider unavailable.",
      lastUpdated: error.cachedAt || null,
    });
    throw error;
  }
}

function safeNumber(value) {
  return isFiniteNumber(value) ? Number(value) : null;
}

function safeDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

/* ---------- CoinGecko ---------- */

export function fetchCryptoMarkets(vsCurrency = "usd", options = {}) {
  const vs = String(vsCurrency || "usd").toLowerCase();
  const perPage = options.perPage || 100;
  const url =
    `${COINGECKO_BASE}/coins/markets?vs_currency=${encodeURIComponent(vs)}` +
    `&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=true` +
    `&price_change_percentage=24h,7d`;

  return track("crypto", async () => {
    const result = await cachedJson(`crypto-markets:${vs}:${perPage}`, TTL.cryptoMarkets, url, {
      force: options.force,
    });
    const items = (Array.isArray(result.data) ? result.data : [])
      .map((item, index) => {
        if (!item || !item.id) return null;
        const sparkline = Array.isArray(item.sparkline_in_7d?.price)
          ? sampleSeries(item.sparkline_in_7d.price, 40)
          : [];
        return {
          id: String(item.id),
          symbol: String(item.symbol || "").toUpperCase(),
          name: String(item.name || item.symbol || item.id),
          image: typeof item.image === "string" ? item.image : "",
          rank: safeNumber(item.market_cap_rank) ?? index + 1,
          price: safeNumber(item.current_price),
          change24h: safeNumber(item.price_change_percentage_24h),
          change7d: safeNumber(item.price_change_percentage_7d_in_currency),
          marketCap: safeNumber(item.market_cap),
          volume: safeNumber(item.total_volume),
          high24h: safeNumber(item.high_24h),
          low24h: safeNumber(item.low_24h),
          ath: safeNumber(item.ath),
          atl: safeNumber(item.atl),
          circulatingSupply: safeNumber(item.circulating_supply),
          sparkline,
          lastUpdated: safeDate(item.last_updated),
        };
      })
      .filter(Boolean);

    if (items.length === 0) {
      throw new ApiError("CoinGecko returned no market rows.", { code: "empty" });
    }

    const asOf =
      items
        .map((item) => item.lastUpdated)
        .filter(Boolean)
        .sort()
        .pop() || new Date().toISOString();

    return {
      data: { currency: vs.toUpperCase(), items },
      meta: makeMeta({
        source: "CoinGecko",
        sourceUrl: "https://www.coingecko.com/en/coins",
        asOf,
        fetchedAt: result.fetchedAt,
        freshness: "Aggregated market data, typically refreshed every 1–2 minutes",
        attribution: "Powered by CoinGecko",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchCryptoGlobal(options = {}) {
  return track("crypto", async () => {
    const result = await cachedJson("crypto-global", TTL.cryptoGlobal, `${COINGECKO_BASE}/global`, {
      force: options.force,
    });
    const data = result.data?.data;
    if (!data) throw new ApiError("CoinGecko returned no global market data.", { code: "empty" });

    const global = {
      marketCap: safeNumber(data.total_market_cap?.usd),
      volume: safeNumber(data.total_volume?.usd),
      marketCapChange24h: safeNumber(data.market_cap_change_percentage_24h_usd),
      btcDominance: safeNumber(data.market_cap_percentage?.btc),
      ethDominance: safeNumber(data.market_cap_percentage?.eth),
      activeCryptocurrencies: safeNumber(data.active_cryptocurrencies),
      markets: safeNumber(data.markets),
      updatedAt: safeDate(data.updated_at ? data.updated_at * 1000 : null),
    };

    return {
      data: global,
      meta: makeMeta({
        source: "CoinGecko",
        sourceUrl: "https://www.coingecko.com/en/global-charts",
        asOf: global.updatedAt || result.fetchedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Aggregated global crypto metrics",
        attribution: "Powered by CoinGecko",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchCryptoPrices(ids, vsCurrency = "usd", options = {}) {
  const list = Array.from(new Set((ids || []).filter(Boolean))).sort();
  if (list.length === 0) {
    return Promise.resolve({
      data: {},
      meta: makeMeta({
        source: "CoinGecko",
        sourceUrl: "https://www.coingecko.com",
        freshness: "No assets requested",
      }),
    });
  }
  const vs = String(vsCurrency || "usd").toLowerCase();
  const url =
    `${COINGECKO_BASE}/simple/price?ids=${encodeURIComponent(list.join(","))}` +
    `&vs_currencies=${encodeURIComponent(vs)}&include_24hr_change=true&include_last_updated_at=true`;

  return track("crypto", async () => {
    const result = await cachedJson(
      `crypto-prices:${vs}:${list.join(",")}`,
      TTL.cryptoPrices,
      url,
      { force: options.force }
    );
    const payload = result.data || {};
    const prices = {};
    list.forEach((id) => {
      const row = payload[id];
      if (row) {
        prices[id] = {
          price: safeNumber(row[vs]),
          change24h: safeNumber(row[`${vs}_24h_change`]),
          lastUpdated: row.last_updated_at
            ? new Date(row.last_updated_at * 1000).toISOString()
            : result.fetchedAt,
        };
      }
    });

    if (Object.keys(prices).length === 0) {
      throw new ApiError("CoinGecko returned no prices for the requested assets.", {
        code: "empty",
      });
    }

    return {
      data: prices,
      meta: makeMeta({
        source: "CoinGecko",
        sourceUrl: "https://www.coingecko.com",
        asOf: result.fetchedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Spot prices aggregated across exchanges",
        attribution: "Powered by CoinGecko",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchCryptoChart(id, vsCurrency = "usd", range = "1D", options = {}) {
  const daysByRange = { "1D": 1, "1W": 7, "1M": 30, "1Y": 365 };
  const days = daysByRange[range] || 1;
  const vs = String(vsCurrency || "usd").toLowerCase();
  const url =
    `${COINGECKO_BASE}/coins/${encodeURIComponent(id)}/market_chart` +
    `?vs_currency=${encodeURIComponent(vs)}&days=${days}`;

  return track("crypto", async () => {
    const result = await cachedJson(
      `crypto-chart:${id}:${vs}:${range}`,
      TTL.cryptoChart,
      url,
      { force: options.force }
    );
    const raw = Array.isArray(result.data?.prices) ? result.data.prices : [];
    const points = samplePairs(
      raw
        .filter((pair) => Array.isArray(pair) && pair.length >= 2)
        .map((pair) => ({ t: Number(pair[0]), p: Number(pair[1]) }))
        .filter((point) => Number.isFinite(point.t) && Number.isFinite(point.p)),
      range === "1D" ? 70 : 95
    );

    if (points.length < 2) {
      throw new ApiError("CoinGecko returned no historical series for this asset.", {
        code: "empty",
      });
    }

    return {
      data: {
        id,
        currency: vs.toUpperCase(),
        range,
        points,
        first: points[0].p,
        last: points[points.length - 1].p,
      },
      meta: makeMeta({
        source: "CoinGecko",
        sourceUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(id)}`,
        asOf: new Date(points[points.length - 1].t).toISOString(),
        fetchedAt: result.fetchedAt,
        freshness: "Historical market data",
        attribution: "Powered by CoinGecko",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export async function searchCoins(query, options = {}) {
  const normalized = String(query || "").trim();
  if (normalized.length < 1) return [];
  const url = `${COINGECKO_BASE}/search?query=${encodeURIComponent(normalized)}`;
  const result = await cachedJson(
    `coin-search:${normalized.toLowerCase()}`,
    TTL.coinSearch,
    url,
    { force: options.force }
  );
  const rows = Array.isArray(result.data?.coins) ? result.data.coins : [];
  return rows
    .filter((row) => row && row.id && row.symbol)
    .slice(0, 8)
    .map((row) => ({
      id: String(row.id),
      name: String(row.name || row.symbol),
      symbol: String(row.symbol).toUpperCase(),
      thumb: /^https?:\/\//i.test(row.thumb || "") ? row.thumb : "",
      rank: safeNumber(row.market_cap_rank),
    }));
}

/* ---------- FX ---------- */export function fetchFxLatest(options = {}) {
  return track("fx", async () => {
    const result = await cachedJson("fx-latest", TTL.fx, FX_LATEST, { force: options.force });
    const payload = result.data;
    if (!payload || payload.result !== "success" || !payload.rates) {
      throw new ApiError("ExchangeRate-API returned no rates.", { code: "empty" });
    }
    const updatedAt = payload.time_last_update_unix
      ? new Date(payload.time_last_update_unix * 1000).toISOString()
      : safeDate(payload.time_last_update_utc) || result.fetchedAt;

    return {
      data: {
        base: payload.base_code || "USD",
        rates: payload.rates,
        updatedAt,
        nextUpdate: payload.time_next_update_unix
          ? new Date(payload.time_next_update_unix * 1000).toISOString()
          : null,
        provider: payload.provider || "https://www.exchangerate-api.com",
      },
      meta: makeMeta({
        source: "ExchangeRate-API",
        sourceUrl: "https://www.exchangerate-api.com",
        asOf: updatedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Daily reference rates",
        attribution: "Rates By Exchange Rate API",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

const FX_HISTORY_SYMBOLS = [
  "USD",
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
];

export function fetchFxHistory(base = "USD", options = {}) {
  const baseCode = String(base || "USD").toUpperCase();
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const iso = (date) => date.toISOString().slice(0, 10);
  const symbols = FX_HISTORY_SYMBOLS.filter((code) => code !== baseCode).join(",");
  const url = `${FRANKFURTER_BASE}/${iso(start)}..${iso(end)}?base=${encodeURIComponent(
    baseCode
  )}&symbols=${encodeURIComponent(symbols)}`;

  return track("frankfurter", async () => {
    const result = await cachedJson(`fx-history:${baseCode}`, TTL.fxHistory, url, {
      force: options.force,
    });
    const payload = result.data;
    if (!payload || !payload.rates || Object.keys(payload.rates).length === 0) {
      throw new ApiError("Frankfurter returned no historical FX data.", { code: "empty" });
    }

    const dates = Object.keys(payload.rates).sort();
    const firstDate = dates[0];
    const lastDate = dates[dates.length - 1];
    const performance = FX_HISTORY_SYMBOLS.filter((code) => code !== baseCode)
      .map((code) => {
        const first = safeNumber(payload.rates[firstDate]?.[code]);
        const last = safeNumber(payload.rates[lastDate]?.[code]);
        if (first === null || last === null || first === 0) return null;
        const series = dates
          .map((date) => safeNumber(payload.rates[date]?.[code]))
          .filter((value) => value !== null);
        return {
          code,
          rate: last,
          change7d: ((last - first) / first) * 100,
          series: sampleSeries(series, 24),
        };
      })
      .filter(Boolean);

    if (performance.length === 0) {
      throw new ApiError("Frankfurter returned no comparable currency series.", {
        code: "empty",
      });
    }

    return {
      data: {
        base: payload.base || baseCode,
        startDate: payload.start_date || firstDate,
        endDate: payload.end_date || lastDate,
        performance,
      },
      meta: makeMeta({
        source: "Frankfurter",
        sourceUrl: "https://frankfurter.dev",
        asOf: `${payload.end_date || lastDate}T00:00:00Z`,
        fetchedAt: result.fetchedAt,
        freshness: "Daily ECB reference rates; weekends and holidays may be omitted",
        attribution: "Reference rates from Frankfurter (ECB)",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

/* ---------- News ---------- */

function cleanText(value) {
  if (!value) return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(value), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
  } catch {
    return String(value)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}

function parseRssDate(value) {
  if (!value) return new Date().toISOString();
  const normalized = String(value).includes("T")
    ? String(value)
    : `${String(value).replace(" ", "T")}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function extractNewsImage(item) {
  const candidates = [
    item?.enclosure?.link,
    item?.thumbnail,
    item?.enclosure?.url,
  ];
  for (const candidate of candidates) {
    if (candidate && /^https?:\/\//i.test(candidate)) return candidate;
  }
  const content = String(item?.content || "");
  const match = content.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match && /^https?:\/\//i.test(match[1]) ? match[1] : "";
}

const NEWS_CATEGORY_RULES = [
  {
    category: "Crypto",
    terms: ["bitcoin", "crypto", "ethereum", "blockchain", "token", "defi", "stablecoin", "coinbase"],
  },
  {
    category: "Stocks",
    terms: ["stock", "shares", "earnings", "nasdaq", "dow", "s&p", "wall street", "ipo", "nvidia", "tesla", "apple"],
  },
  {
    category: "Global Economy",
    terms: ["fed", "federal reserve", "inflation", "interest rate", "economy", "gdp", "central bank", "tariff", "recession", "jobs report"],
  },
  {
    category: "Technology",
    terms: ["artificial intelligence", " ai ", "chip", "software", "google", "microsoft", "amazon", "meta", "openai", "semiconductor"],
  },
  {
    category: "Personal Finance",
    terms: ["retire", "retirement", "savings", "mortgage", "credit", "401(k)", "tax", "budget", "insurance", "student loan"],
  },
];

function categorizeNews(text) {
  const normalized = ` ${String(text || "").toLowerCase()} `;
  for (const rule of NEWS_CATEGORY_RULES) {
    if (rule.terms.some((term) => normalized.includes(term))) return rule.category;
  }
  return "Business";
}

export function fetchNews(options = {}) {
  const url = `${NEWS_PROXY}${encodeURIComponent(NEWS_FEED)}`;
  return track("news", async () => {
    const result = await cachedJson("news:marketwatch", TTL.news, url, {
      force: options.force,
    });
    const payload = result.data;
    if (!payload || payload.status !== "ok" || !Array.isArray(payload.items)) {
      throw new ApiError("The news feed returned an unexpected response.", { code: "empty" });
    }

    const feedTitle = payload.feed?.title || "MarketWatch";
    const source = feedTitle.includes("MarketWatch") ? "MarketWatch" : feedTitle;
    const seen = new Set();

    const articles = payload.items
      .map((item) => {
        const title = cleanText(item.title);
        const description = cleanText(item.description || item.content);
        if (!title) return null;
        const publishedAt = parseRssDate(item.pubDate);
        const id = String(item.guid || `news-${hashString(title + publishedAt)}`);
        if (seen.has(id)) return null;
        seen.add(id);
        return {
          id,
          title,
          description,
          url: /^https?:\/\//i.test(item.link || "") ? item.link : "",
          image: extractNewsImage(item),
          source,
          author: cleanText(item.author),
          publishedAt,
          category: categorizeNews(`${title} ${description}`),
          categoryAuto: true,
        };
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

    if (articles.length === 0) {
      throw new ApiError("The news feed returned no articles.", { code: "empty" });
    }

    return {
      data: {
        articles,
        feedTitle,
        source,
      },
      meta: makeMeta({
        source: `${source} — Top Stories via RSS`,
        sourceUrl: NEWS_FEED,
        asOf: articles[0].publishedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Publisher RSS; publication times and availability are controlled by the source",
        attribution: "Headlines and summaries via MarketWatch RSS",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

/* ---------- Fear & Greed (crypto-specific) ---------- */

export function fetchFearGreed(options = {}) {
  return track("fearGreed", async () => {
    const result = await cachedJson("fear-greed", TTL.fearGreed, FEAR_GREED, {
      force: options.force,
    });
    const rows = result.data?.data;
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new ApiError("Alternative.me returned no sentiment data.", { code: "empty" });
    }
    const current = rows[0];
    const previous = rows[1];
    const value = Number(current.value);
    if (!Number.isFinite(value)) {
      throw new ApiError("Alternative.me returned an invalid sentiment value.", {
        code: "invalid",
      });
    }
    return {
      data: {
        value,
        classification: String(current.value_classification || "Unknown"),
        asOf: current.timestamp
          ? new Date(Number(current.timestamp) * 1000).toISOString()
          : result.fetchedAt,
        previousValue: previous ? Number(previous.value) : null,
        previousClassification: previous ? String(previous.value_classification) : null,
      },
      meta: makeMeta({
        source: "Alternative.me — Crypto Fear & Greed",
        sourceUrl: "https://alternative.me/crypto/fear-and-greed-index/",
        asOf: current.timestamp
          ? new Date(Number(current.timestamp) * 1000).toISOString()
          : result.fetchedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Crypto-specific sentiment index, updated daily",
        attribution: "Crypto Fear & Greed Index by Alternative.me",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

/* ---------- Stocks (via Tickr Backend) ---------- */

export function fetchStockQuote(symbol, _key, options = {}) {
  const normalized = String(symbol || "").trim().toUpperCase();
  if (!normalized) throw new ApiError("A stock symbol is required.", { code: "invalid_symbol" });
  const url = `${BACKEND_API}/stocks/${encodeURIComponent(normalized)}`;

  return track("stocks", async () => {
    const result = await cachedJson(
      `stock-quote:${normalized}`,
      TTL.stockQuote,
      url,
      { force: options.force }
    );
    const payload = result.data?.data;
    const price = safeNumber(payload?.currentPrice);
    if (price === null || price <= 0) {
      throw new ApiError(`No quote is available for ${normalized}.`, { code: "empty" });
    }
    const asOf = payload.timestamp
      ? new Date(payload.timestamp * 1000).toISOString()
      : result.fetchedAt;

    return {
      data: {
        symbol: normalized,
        price,
        change: safeNumber(payload.change),
        changePercent: safeNumber(payload.percentChange),
        high: safeNumber(payload.high),
        low: safeNumber(payload.low),
        open: safeNumber(payload.open),
        previousClose: safeNumber(payload.previousClose),
        asOf,
      },
      meta: makeMeta({
        source: "Finnhub (via Tickr API)",
        sourceUrl: "https://finnhub.io",
        asOf,
        fetchedAt: result.fetchedAt,
        freshness: "Proxied securely via Tickr Backend",
        attribution: "Market data by Finnhub",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchStockProfile(symbol, _key, options = {}) {
  const normalized = String(symbol || "").trim().toUpperCase();
  const url = `${BACKEND_API}/stocks/${encodeURIComponent(normalized)}/profile`;

  return track("stocks", async () => {
    const result = await cachedJson(
      `stock-profile:${normalized}`,
      TTL.stockProfile,
      url,
      { force: options.force }
    );
    const payload = result.data?.data;
    if (!payload || !payload.name) {
      throw new ApiError(`No company profile is available for ${normalized}.`, {
        code: "empty",
      });
    }
    return {
      data: {
        symbol: normalized,
        name: String(payload.name),
        exchange: String(payload.exchange || ""),
        industry: String(payload.industry || ""),
        logo: /^https?:\/\//i.test(payload.logo || "") ? payload.logo : "",
        weburl: /^https?:\/\//i.test(payload.weburl || "") ? payload.weburl : "",
        currency: String(payload.currency || "USD"),
        ipo: payload.ipo || "",
        marketCap: safeNumber(payload.marketCap),
        shareOutstanding: safeNumber(payload.shareOutstanding),
        country: String(payload.country || ""),
      },
      meta: makeMeta({
        source: "Finnhub (via Tickr API)",
        sourceUrl: "https://finnhub.io",
        asOf: result.fetchedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Company profile data",
        attribution: "Company data by Finnhub",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchStockSearch(query, _key, options = {}) {
  const normalized = String(query || "").trim();
  if (normalized.length < 1) {
    return Promise.resolve({ data: [], meta: makeMeta({ source: "Finnhub", freshness: "No query" }) });
  }
  const url = `${BACKEND_API}/stocks/search?q=${encodeURIComponent(normalized)}`;

  return track("stocks", async () => {
    const result = await cachedJson(
      `stock-search:${normalized.toLowerCase()}`,
      TTL.stockSearch,
      url,
      { force: options.force }
    );
    const items = Array.isArray(result.data?.data) ? result.data.data : [];
    return {
      data: items,
      meta: makeMeta({
        source: "Finnhub (via Tickr API)",
        sourceUrl: "https://finnhub.io",
        asOf: result.fetchedAt,
        fetchedAt: result.fetchedAt,
        freshness: "Symbol search",
        attribution: "Search by Finnhub",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

export function fetchStockCandles(symbol, _key, range = "1M", options = {}) {
  const normalized = String(symbol || "").trim().toUpperCase();
  const url = `${BACKEND_API}/stocks/${encodeURIComponent(normalized)}/candles?range=${encodeURIComponent(range)}`;

  return track("stocks", async () => {
    const result = await cachedJson(
      `stock-candles:${normalized}:${range}`,
      TTL.stockCandles,
      url,
      { force: options.force }
    );
    const payload = result.data?.data;
    if (!payload || !Array.isArray(payload.timestamps) || !Array.isArray(payload.closes)) {
      throw new ApiError(
        "Historical candles are not available for this symbol on the current Finnhub plan.",
        { code: "not_available" }
      );
    }
    const points = samplePairs(
      payload.timestamps
        .map((time, index) => ({ t: Number(time) * 1000, p: Number(payload.closes[index]) }))
        .filter((point) => Number.isFinite(point.t) && Number.isFinite(point.p)),
      range === "1D" ? 70 : 95
    );
    if (points.length < 2) {
      throw new ApiError("No historical series was returned for this symbol.", { code: "empty" });
    }
    return {
      data: {
        symbol: normalized,
        range,
        points,
        first: points[0].p,
        last: points[points.length - 1].p,
      },
      meta: makeMeta({
        source: "Finnhub (via Tickr API)",
        sourceUrl: "https://finnhub.io",
        asOf: new Date(points[points.length - 1].t).toISOString(),
        fetchedAt: result.fetchedAt,
        freshness: "Historical market data",
        attribution: "Market data by Finnhub",
        cached: result.cached,
        stale: result.stale,
        error: result.error,
      }),
    };
  });
}

const INDEX_DEFINITIONS = [
  { key: "sp500", label: "S&P 500", symbol: "^GSPC", proxy: "SPY" },
  { key: "nasdaq", label: "NASDAQ Composite", symbol: "^IXIC", proxy: "QQQ" },
  { key: "dow", label: "Dow Jones Industrial Average", symbol: "^DJI", proxy: "DIA" },
];

export function fetchIndices(_key, options = {}) {
  const cachedKey = "market-indices";

  return track("stocks", async () => {
    const cached = readCache(cachedKey);
    if (!options.force && cached && Date.now() - cached.t < TTL.indices) {
      return {
        data: cached.data,
        meta: makeMeta({
          source: "Finnhub (via Tickr API)",
          sourceUrl: "https://finnhub.io",
          asOf: cached.data?.items?.[0]?.asOf || new Date(cached.t).toISOString(),
          fetchedAt: new Date(cached.t).toISOString(),
          freshness: "Index quotes or ETF proxies; labelled when proxied",
          attribution: "Market data by Finnhub",
          cached: true,
        }),
      };
    }

    const items = [];
    for (const definition of INDEX_DEFINITIONS) {
      let item = null;
      try {
        const quote = await fetchStockQuote(definition.symbol, null, { force: options.force });
        item = {
          key: definition.key,
          label: definition.label,
          symbol: definition.symbol,
          proxy: false,
          price: quote.data.price,
          changePercent: quote.data.changePercent,
          asOf: quote.meta.asOf,
          source: quote.meta.source,
        };
      } catch {
        try {
          const quote = await fetchStockQuote(definition.proxy, null, { force: options.force });
          item = {
            key: definition.key,
            label: `${definition.label} ETF proxy`,
            symbol: definition.proxy,
            proxy: true,
            price: quote.data.price,
            changePercent: quote.data.changePercent,
            asOf: quote.meta.asOf,
            source: quote.meta.source,
          };
        } catch {
          item = null;
        }
      }
      if (item) items.push(item);
    }

    if (items.length === 0) {
      throw new ApiError(
        "No index or ETF proxy quotes were available from Finnhub.",
        { code: "not_available" }
      );
    }

    const data = { items };
    writeCache(cachedKey, data);
    return {
      data,
      meta: makeMeta({
        source: "Finnhub (via Tickr API)",
        sourceUrl: "https://finnhub.io",
        asOf: items[0].asOf,
        fetchedAt: new Date().toISOString(),
        freshness: "Index quotes or ETF proxies; labelled when proxied",
        attribution: "Market data by Finnhub",
      }),
    };
  });
}

export async function testStockKey() {
  const url = `${BACKEND_API}/stocks/AAPL`;
  const data = await requestJson(url, { timeout: 10000 });
  if (!data?.success || !Number.isFinite(Number(data?.data?.currentPrice))) {
    throw new ApiError("Backend responded, but no stock quote was returned.", {
      code: "invalid_response",
    });
  }
  setProviderStatus("stocks", {
    status: "live",
    lastUpdated: new Date().toISOString(),
    error: null,
  });
  return true;
}

/* ---------- Cross rates ---------- */

export function crossRate(fx, from, to) {
  if (!fx || !fx.rates) return null;
  const fromRate = Number(fx.rates[from]);
  const toRate = Number(fx.rates[to]);
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate === 0) return null;
  return toRate / fromRate;
}

export function convertCurrency(amount, from, to, fx) {
  const rate = crossRate(fx, from, to);
  if (rate === null) return null;
  return Number(amount) * rate;
}

export function getSupportedCurrencies(fx) {
  if (!fx || !fx.rates) return [];
  return Object.keys(fx.rates).sort();
}

export async function submitFeedback({ category, message, email, page }) {
  const response = await fetch(`${BACKEND_API}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, message, email, page }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiError(payload?.message || "Failed to send feedback.", {
      code: "feedback_error",
      status: response.status,
    });
  }
  return payload;
}