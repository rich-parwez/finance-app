/* ============================================================
   Crypto asset detail modal
   ============================================================ */

import {
  escapeHtml,
  formatCompactCurrency,
  formatDateTime,
  formatPercent,
  formatPrice,
  formatQuantity,
  formatRelativeTime,
} from "./format.js";
import { state } from "./store.js";
import { findCrypto, loadChart } from "./dashboard.js";
import {
  assetIcon,
  delta,
  icon,
  mountIcons,
  openModal,
  sourceNote,
  statePanel,
  watchButton,
} from "./components.js";
import { createPriceChart, destroyChart } from "./charts.js";

const RANGES = ["1D", "1W", "1M", "1Y"];

function stat(label, value) {
  return `<div class="asset-stat"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(
    value
  )}</dd></div>`;
}

export function openCryptoAsset(assetId, fallback = null) {
  const asset = findCrypto(assetId) || fallback;
  if (!asset) {
    return;
  }
  const currency = state.baseCurrency;
  const priceText =
    asset.price === null || asset.price === undefined
      ? "—"
      : formatPrice(asset.price, currency);
  let chartCanvas = null;
  let sequence = 0;
  let activeRange = state.chartRange;

  const close = openModal({
    title: `${asset.name} (${asset.symbol})`,
    subtitle: `Rank #${asset.rank ?? "—"} · CoinGecko · updated ${
      asset.lastUpdated ? formatRelativeTime(asset.lastUpdated) : "unknown"
    }`,
    size: "lg",
    body: `
      <div class="stack" style="gap:16px">
        <div class="asset-detail-head">
          ${assetIcon(asset.image, asset.symbol)}
          <div class="grow">
            <div class="asset-detail-name">${escapeHtml(asset.name)}</div>
            <div class="asset-detail-symbol">${escapeHtml(asset.symbol)} · ${escapeHtml(
              currency
            )}</div>
          </div>
          <span class="badge badge-outline">Crypto</span>
        </div>
        <div class="asset-detail-price">
          <strong>${escapeHtml(priceText)}</strong>
          ${asset.change24h === null || asset.change24h === undefined ? "" : delta(asset.change24h)}
          <span class="text-xs text-muted">24h</span>
        </div>
        <dl class="asset-stat-grid">
          ${stat("Market cap", asset.marketCap === null ? "—" : formatCompactCurrency(asset.marketCap, "USD"))}
          ${stat("24h volume", asset.volume === null ? "—" : formatCompactCurrency(asset.volume, "USD"))}
          ${stat("24h high", asset.high24h === null ? "—" : formatPrice(asset.high24h, currency))}
          ${stat("24h low", asset.low24h === null ? "—" : formatPrice(asset.low24h, currency))}
          ${stat("All-time high", asset.ath === null ? "—" : formatPrice(asset.ath, currency))}
          ${stat("All-time low", asset.atl === null ? "—" : formatPrice(asset.atl, currency))}
          ${stat("Circulating supply", asset.circulatingSupply === null ? "—" : `${formatQuantity(asset.circulatingSupply, 0)} ${asset.symbol}`)}
          ${stat("Last updated", asset.lastUpdated ? formatDateTime(asset.lastUpdated) : "—")}
        </dl>
        <div class="detail-chart-box">
          <div class="chart-toolbar" style="padding:0 0 8px">
            <div class="range-tabs" role="group" aria-label="Detail chart range">
              ${RANGES.map(
                (range) =>
                  `<button class="range-tab" type="button" data-detail-range="${range}" aria-pressed="${
                    activeRange === range ? "true" : "false"
                  }">${range}</button>`
              ).join("")}
            </div>
            <span class="text-xs text-muted">${escapeHtml(currency)}</span>
          </div>
          <div id="detailChartBody">
            <div class="skeleton" style="height:190px;border-radius:8px"></div>
          </div>
          <div id="detailChartMeta" class="mt-2"></div>
        </div>
        <div class="detail-actions">
          ${watchButton({
            type: "crypto",
            id: asset.id,
            symbol: asset.symbol,
            name: asset.name,
            image: asset.image,
            price: asset.price,
            change: asset.change24h,
            currency,
            asOf: asset.lastUpdated || "",
          })}
          <a class="btn btn-secondary" href="https://www.coingecko.com/en/coins/${encodeURIComponent(
            asset.id
          )}" target="_blank" rel="noopener noreferrer">${icon("external-link")} CoinGecko</a>
          <a class="btn btn-ghost" href="#/crypto">${icon("arrow-left")} Crypto markets</a>
        </div>
        <div class="article-preview-note">Values are provider-reported and may be delayed. Always compare with the source before making a decision.</div>
        ${sourceNote(state.data.cryptoMarkets?.meta)}
      </div>
    `,
    footer: `<span class="text-xs text-muted">Provider data only — no estimated values</span>
      <button class="btn btn-secondary" type="button" data-modal-close>Close</button>`,
    onMount(wrapper) {
      mountIcons(wrapper);

      async function load(range) {
        activeRange = range;
        const currentSequence = ++sequence;
        const body = wrapper.querySelector("#detailChartBody");
        const meta = wrapper.querySelector("#detailChartMeta");
        if (!body) return;
        if (chartCanvas) {
          destroyChart(chartCanvas);
          chartCanvas = null;
        }
        body.innerHTML = `<div class="skeleton" style="height:190px;border-radius:8px"></div>`;
        if (meta) meta.innerHTML = "";

        try {
          const result = await loadChart(asset.id, range);
          if (currentSequence !== sequence || !body.isConnected) return;
          body.innerHTML = `<div class="chart-frame chart-frame-sm"><canvas id="detailChartCanvas" aria-label="${escapeHtml(
            asset.symbol
          )} ${escapeHtml(range)} chart"></canvas></div>`;
          chartCanvas = wrapper.querySelector("#detailChartCanvas");
          const direction = result.data.last >= result.data.first ? "is-up" : "is-down";
          createPriceChart(chartCanvas, {
            points: result.data.points,
            currency: result.data.currency,
            range,
            direction,
          });
          const periodChange =
            result.data.first > 0
              ? ((result.data.last - result.data.first) / result.data.first) * 100
              : null;
          if (meta) {
            meta.innerHTML = sourceNote(result.meta, {
              note: periodChange === null ? "" : `${range} change ${formatPercent(periodChange)}`,
            });
          }
        } catch (error) {
          if (currentSequence !== sequence || !body.isConnected) return;
          body.innerHTML = statePanel({
            iconName: "line-chart",
            tone: "warning",
            title: "Chart unavailable",
            copy: error.message || "CoinGecko did not return a historical series.",
            actions: `<button class="btn btn-sm btn-secondary" type="button" data-retry-detail>${icon(
              "refresh-cw"
            )} Retry</button>`,
          });
          body.querySelector("[data-retry-detail]")?.addEventListener("click", () => load(range));
        }
      }

      wrapper.querySelectorAll("[data-detail-range]").forEach((button) => {
        button.addEventListener("click", () => {
          const range = button.getAttribute("data-detail-range");
          wrapper.querySelectorAll("[data-detail-range]").forEach((tab) => {
            tab.setAttribute("aria-pressed", tab === button ? "true" : "false");
          });
          load(range);
        });
      });

      load(activeRange);
    },
    onClose() {
      sequence += 1;
      if (chartCanvas) {
        destroyChart(chartCanvas);
        chartCanvas = null;
      }
    },
  });

  return close;
}
