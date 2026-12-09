/* ============================================================
   Aggregated data loading for dashboard and market pages
   ============================================================ */

import {
  fetchCryptoChart,
  fetchCryptoGlobal,
  fetchCryptoMarkets,
  fetchCryptoPrices,
  fetchFearGreed,
  fetchFxHistory,
  fetchFxLatest,
  fetchIndices,
  fetchNews,
  fetchStockQuote,
} from "./api.js";
import { state, updateWatchlistQuote, emit } from "./store.js";

function store(key, result) {
  state.data[key] = result;
}

async function runTasks(tasks) {
  const keys = Object.keys(tasks);
  const settled = await Promise.allSettled(keys.map((key) => tasks[key]));
  const errors = {};
  keys.forEach((key, index) => {
    if (settled[index].status === "fulfilled") {
      store(key, settled[index].value);
    } else {
      errors[key] = settled[index].reason;
    }
  });
  emit("tickr:data", { keys, errors });
  return errors;
}

export async function loadOverviewData(options = {}) {
  const base = state.baseCurrency;
  const force = Boolean(options.force);
  const tasks = {
    cryptoMarkets: fetchCryptoMarkets(base.toLowerCase(), { force }),
    cryptoGlobal: fetchCryptoGlobal({ force }),
    fx: fetchFxLatest({ force }),
    fxHistory: fetchFxHistory("USD", { force }),
    news: fetchNews({ force }),
    fearGreed: fetchFearGreed({ force }),
  };
  if (state.stockKey) {
    tasks.indices = fetchIndices(state.stockKey, { force });
  }
  return runTasks(tasks);
}

export async function loadMarketsData(options = {}) {
  const force = Boolean(options.force);
  return runTasks({
    cryptoMarkets: fetchCryptoMarkets(state.baseCurrency.toLowerCase(), { force }),
    cryptoGlobal: fetchCryptoGlobal({ force }),
    fx: fetchFxLatest({ force }),
    fxHistory: fetchFxHistory("USD", { force }),
  });
}

export async function loadIndicesData(options = {}) {
  if (!state.stockKey) return {};
  return runTasks({ indices: fetchIndices(state.stockKey, { force: Boolean(options.force) }) });
}

export async function loadCryptoData(currency, options = {}) {
  const force = Boolean(options.force);
  const vs = String(currency || state.baseCurrency).toLowerCase();
  return runTasks({
    cryptoMarkets: fetchCryptoMarkets(vs, { force, perPage: 100 }),
    cryptoGlobal: fetchCryptoGlobal({ force }),
    fearGreed: fetchFearGreed({ force }),
  });
}

export async function loadNewsData(options = {}) {
  const force = Boolean(options.force);
  return runTasks({ news: fetchNews({ force }) });
}

export async function loadCurrenciesData(options = {}) {
  const force = Boolean(options.force);
  return runTasks({
    fx: fetchFxLatest({ force }),
    fxHistory: fetchFxHistory("USD", { force }),
  });
}

export async function loadChart(assetId, range, options = {}) {
  const key = `${assetId}:${range}:${state.baseCurrency}`;
  const existing = state.data.charts[key];
  if (existing && !options.force) return existing;
  const result = await fetchCryptoChart(
    assetId,
    state.baseCurrency.toLowerCase(),
    range,
    { force: options.force }
  );
  state.data.charts[key] = result;
  return result;
}

export async function getChartData(assetId, range) {
  return state.data.charts[`${assetId}:${range}:${state.baseCurrency}`] || null;
}

export async function refreshWatchlistQuotes(options = {}) {
  if (state.watchlist.length === 0) return { crypto: 0, stocks: 0, errors: [] };
  const errors = [];
  const cryptoEntries = state.watchlist.filter((entry) => entry.type === "crypto");
  const stockEntries = state.watchlist.filter((entry) => entry.type === "stock");

  let cryptoCount = 0;
  if (cryptoEntries.length > 0) {
    try {
      const result = await fetchCryptoPrices(
        cryptoEntries.map((entry) => entry.id),
        state.baseCurrency.toLowerCase(),
        { force: options.force }
      );
      Object.entries(result.data).forEach(([id, quote]) => {
        updateWatchlistQuote("crypto", id, {
          price: quote.price,
          change24h: quote.change24h,
          currency: state.baseCurrency,
          asOf: quote.lastUpdated || result.meta.asOf,
          source: result.meta.source,
        });
        cryptoCount += 1;
      });
      state.data.cryptoPrices = result;
    } catch (error) {
      errors.push(error);
    }
  }

  let stockCount = 0;
  if (stockEntries.length > 0 && state.stockKey) {
    const settled = await Promise.allSettled(
      stockEntries.map((entry) =>
        fetchStockQuote(entry.id, state.stockKey, { force: options.force })
      )
    );
    settled.forEach((result, index) => {
      const entry = stockEntries[index];
      if (result.status === "fulfilled") {
        updateWatchlistQuote("stock", entry.id, {
          price: result.value.data.price,
          change24h: result.value.data.changePercent,
          currency: "USD",
          asOf: result.value.meta.asOf,
          source: result.value.meta.source,
        });
        stockCount += 1;
      } else {
        errors.push(result.reason);
      }
    });
  }

  return { crypto: cryptoCount, stocks: stockCount, errors };
}

/* ---------- Derived read helpers ---------- */

export function cryptoItems() {
  return state.data.cryptoMarkets?.data?.items || [];
}

export function cryptoMeta() {
  return state.data.cryptoMarkets?.meta || null;
}

export function globalData() {
  return state.data.cryptoGlobal?.data || null;
}

export function globalMeta() {
  return state.data.cryptoGlobal?.meta || null;
}

export function findCrypto(id) {
  return cryptoItems().find((item) => item.id === id) || null;
}

export function topMovers(items = cryptoItems(), count = 4) {
  const valid = items.filter(
    (item) =>
      typeof item.change24h === "number" &&
      Number.isFinite(item.change24h) &&
      typeof item.price === "number" &&
      item.price > 0
  );
  const sorted = [...valid].sort((a, b) => b.change24h - a.change24h);
  return {
    gainers: sorted.slice(0, count),
    losers: sorted.slice(-count).reverse(),
  };
}

export function fxRate(code) {
  const rates = state.data.fx?.data?.rates;
  if (!rates) return null;
  const value = Number(rates[code]);
  return Number.isFinite(value) ? value : null;
}

export function overviewMetrics() {
  const items = cryptoItems();
  const global = globalData();
  const base = state.baseCurrency;
  const btc = items.find((item) => item.id === "bitcoin") || null;
  const eth = items.find((item) => item.id === "ethereum") || null;

  return [
    {
      id: "market-cap",
      label: "Total crypto market cap",
      value: global?.marketCap ?? null,
      currency: "USD",
      format: "compact",
      change: global?.marketCapChange24h ?? null,
      changeLabel: "24h",
      sparkline: [],
      direction: "is-flat",
      meta: "USD · CoinGecko",
      source: "CoinGecko",
    },
    {
      id: "btc",
      label: "Bitcoin",
      value: btc?.price ?? null,
      currency: base,
      format: "price",
      change: btc?.change24h ?? null,
      changeLabel: "24h",
      sparkline: btc?.sparkline || [],
      direction:
        typeof btc?.change24h === "number"
          ? btc.change24h > 0
            ? "is-up"
            : btc.change24h < 0
              ? "is-down"
              : "is-flat"
          : "is-flat",
      meta: `BTC · ${base}`,
      source: "CoinGecko",
      assetId: "bitcoin",
    },
    {
      id: "eth",
      label: "Ethereum",
      value: eth?.price ?? null,
      currency: base,
      format: "price",
      change: eth?.change24h ?? null,
      changeLabel: "24h",
      sparkline: eth?.sparkline || [],
      direction:
        typeof eth?.change24h === "number"
          ? eth.change24h > 0
            ? "is-up"
            : eth.change24h < 0
              ? "is-down"
              : "is-flat"
          : "is-flat",
      meta: `ETH · ${base}`,
      source: "CoinGecko",
      assetId: "ethereum",
    },
    {
      id: "volume",
      label: "24h trading volume",
      value: global?.volume ?? null,
      currency: "USD",
      format: "compact",
      change: null,
      changeLabel: "",
      sparkline: [],
      direction: "is-flat",
      meta: "Global spot volume",
      source: "CoinGecko",
    },
  ];
}

export function fxSnapshot(codes = ["EUR", "GBP", "JPY", "IDR"]) {
  const fx = state.data.fx;
  if (!fx?.data?.rates) return [];
  return codes
    .map((code) => {
      const rate = fxRate(code);
      if (rate === null) return null;
      return {
        code,
        rate,
        inverse: rate !== 0 ? 1 / rate : null,
        asOf: fx.meta.asOf,
      };
    })
    .filter(Boolean);
}

export function fearGreedData() {
  return state.data.fearGreed?.data || null;
}

export function indicesData() {
  return state.data.indices?.data?.items || [];
}

export function watchlistCryptoItems() {
  return state.watchlist
    .filter((entry) => entry.type === "crypto")
    .map((entry) => {
      const live = findCrypto(entry.id);
      return {
        type: "crypto",
        id: entry.id,
        symbol: entry.symbol,
        name: entry.name,
        image: entry.image || live?.image || "",
        price: live?.price ?? entry.quote?.price ?? null,
        change24h: live?.change24h ?? entry.quote?.change24h ?? null,
        currency: live ? state.baseCurrency : entry.quote?.currency || state.baseCurrency,
        sparkline: live?.sparkline || [],
        asOf: live?.lastUpdated || entry.quote?.asOf || null,
        source: live ? "CoinGecko" : entry.quote?.source || "",
      };
    });
}
