# Tickr — Financial Intelligence Platform

Tickr is a static, dark-first financial dashboard built with plain HTML, CSS and vanilla
ES modules. It shows cryptocurrency markets, reference currency rates, market headlines and
— when a Finnhub key is supplied — stock quotes, profiles and index proxies. Every data point
is displayed with its provider, timestamp and freshness state.

## Run locally

Tickr has no build step, but ES modules require an HTTP origin.

```bash
cd finance-app
python -m http.server 8765
# open http://127.0.0.1:8765/index.html
```

The app also works from any static host. Opening `index.html` directly from the file system
will not work because module imports are blocked by the browser.

## Technology

- Static HTML with a hash router (`#/overview`, `#/markets`, …) in `js/core/router.js`
- Vanilla ES modules, no framework and no bundler
- Chart.js 4.4.7 (CDN) for price charts and sparklines
- Lucide icons (CDN)
- CSS custom properties for theme tokens, dark first with light and system options

## Providers

Requests go directly from the browser to the providers below. There is no Tickr backend.

| Provider | Used for | Credentials | Freshness |
| --- | --- | --- | --- |
| CoinGecko | Crypto market list, global metrics, charts, search | None (public endpoints) | Aggregated market data, typically refreshed every 1–2 minutes |
| ExchangeRate-API (open) | Current USD reference rates | None | Daily reference rates |
| Frankfurter (ECB) | 7-day FX history and change | None | Daily reference rates; weekends/holidays may be omitted |
| MarketWatch RSS via rss2json | Headlines and summaries | None | Publisher feed |
| Alternative.me | Crypto Fear & Greed Index | None | Updated daily |
| Finnhub | Stock quotes, profiles, search, candles, index quotes/proxies | User-supplied API key | Provider plan dependent |

### Finnhub key

Stock features stay disabled until a key is saved. The key is stored in
`localStorage` under `tickr.stockKey` and is sent only to `https://finnhub.io`. It is never
included in URLs for other providers, in analytics, or in the page markup beyond a masked
last-four display in Settings. On a shared computer, remove the key in Settings when finished.

The free Finnhub plan does not include every endpoint. In particular, stock candles and some
index symbols may be unavailable; Tickr then shows an explicit unavailable state instead of a
stand-in chart. Index tiles fall back to labelled ETF proxies when the index symbol itself is
not available.

## Data integrity

- No random or invented prices, changes, sparklines or headlines. A failed request never
  becomes a fake value.
- Every loader returns `{ data, meta }` with `source`, `sourceUrl`, `asOf`, `fetchedAt`,
  `freshness`, `attribution`, `status`, `cached`, `error` and `errorCode`. Pages render that
  provenance next to the data.
- A stale-while-revalidate cache in `localStorage` (`tickr.cache.v1.*`) keeps the last real
  response. When a refresh fails and a cached copy exists, the UI labels the data as cached and
  the provider status as `stale`.
- When no cached copy exists, failed loads render an unavailable state with a retry action and
  an error banner. Provider errors are also listed in Settings and the data-status popover.
- Requests have timeouts, typed error codes (`rate_limit`, `unauthorized`, `offline`, `timeout`,
  …) and a single retry policy in the API layer. CoinGecko and other public endpoints can still
  rate-limit; the UI reports that instead of hiding it.
- Charts use a linear, time-scaled axis. Crypto chart windows come from CoinGecko's provider
  granularity; FX history is daily reference data. Up/down colours are consistent across
  charts, sparklines and change chips.

## Privacy and security

- No accounts, no server-side storage and no third-party analytics.
- Watchlist, saved articles, theme, base currency and the optional Finnhub key live only in
  this browser's `localStorage`. Settings offers cache clearing and a full local-data reset.
- The Content-Security-Policy in `index.html` allowlists only the provider and CDN hosts used
  by the app. `frame-ancestors` cannot be enforced from a `<meta>` tag, so it is intentionally
  omitted; add it as an HTTP response header if clickjacking protection is required.
- Headlines are summaries from the publisher feed. The full article always opens at the
  original source; images are publisher-provided or omitted.

## Known limitations

- Static hosting means no proxy. Provider CORS policies and free-plan rate limits apply
  directly to the browser. If a provider blocks or limits requests, Tickr shows cached or
  unavailable data rather than substituting values.
- CoinGecko may throttle sustained refreshes. Cached values are labelled with their original
  timestamp; refresh buttons are manual and the app does not poll aggressively.
- MarketWatch RSS availability depends on rss2json and the publisher feed. Article images are
  not guaranteed.
- Finnhub stock candles and index symbols are plan dependent. Real-key success paths for those
  features were not exercised here because no key was supplied; the invalid-key, disabled and
  unavailable paths were verified.
- Clipboard copy uses the async Clipboard API. Browsers can deny it without a user gesture or
  permission; Tickr reports the denial in a toast.
- FX and index values are reference/delayed data, not real-time trading quotes.
- Local storage is limited and can be unavailable in private modes; the app then falls back to
  in-memory state and explains that caching is unavailable where relevant.

## Verification performed

- All routes render with no JavaScript console errors: overview, markets, watchlist, news,
  stocks, crypto, currencies, saved, settings, privacy, terms and the not-found route.
- Layout checked at 1440, 1024, 768 and 375 px widths with no page-level horizontal overflow;
  wide tables scroll inside their own container.
- Theme toggle (dark/light/system), sidebar collapse, mobile drawer and scrim, desktop and
  mobile search, `/` shortcut, provider status popover, watchlist add/remove and nav counts,
  article save/remove, crypto detail chart, chart ranges, converter swap/copy, cache clearing,
  disclaimer modal and the stock-key gate were exercised in the browser.
- Failure behaviour was simulated by blocking `fetch`: cached responses were labelled
  "Cached — provider unavailable" with a `stale` provider state; with cache removed, explicit
  error banners and degraded-provider status appeared. No fabricated values were displayed.

## Disclaimer

Tickr provides financial information for educational and informational purposes only. It does
not provide personalized investment advice or guarantee the accuracy or availability of
third-party market data.
