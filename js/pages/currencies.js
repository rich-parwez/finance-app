/* ============================================================
   Currencies
   ============================================================ */

import {
  escapeHtml,
  formatCurrencyName,
  formatDateTime,
  formatNumber,
  formatPercent,
} from "../core/format.js";
import { state } from "../core/store.js";
import {
  convertCurrency,
  crossRate,
  getSupportedCurrencies,
} from "../core/api.js";
import {
  icon,
  mountIcons,
  noteBanner,
  pageHeader,
  sourceNote,
  statePanel,
  toast,
} from "../core/components.js";
import {
  fxRate,
  loadCurrenciesData,
} from "../core/dashboard.js";

const DISPLAY_CODES = [
  "EUR",
  "GBP",
  "JPY",
  "CNY",
  "AUD",
  "CAD",
  "CHF",
  "SGD",
  "HKD",
  "INR",
  "KRW",
  "IDR",
  "MYR",
  "THB",
  "PHP",
  "NZD",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "BRL",
  "MXN",
  "ZAR",
  "TRY",
  "AED",
  "SAR",
];

function formatRate(value) {
  if (value === null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
  return formatNumber(value, digits);
}

function formatConverted(value, currency) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  let digits = 2;
  if (abs > 0 && abs < 0.01) digits = 6;
  else if (abs < 1) digits = 4;
  if (["JPY", "KRW", "IDR", "VND", "CLP", "ISK", "HUF"].includes(currency) && abs >= 100) {
    digits = 0;
  }
  return formatNumber(value, digits);
}

function trendSvg(performance) {
  const series = performance?.series;
  const change = performance?.change7d;
  if (!Array.isArray(series) || series.length < 2 || !Number.isFinite(change)) {
    return `<span class="text-muted text-xs">—</span>`;
  }
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const points = series
    .map((value, index) => {
      const x = (index / (series.length - 1)) * 72;
      const y = 21 - ((value - min) / span) * 17;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const direction = change > 0 ? "is-up" : change < 0 ? "is-down" : "is-flat";
  return `
    <span class="sparkline ${direction}" aria-hidden="true">
      <svg viewBox="0 0 72 24" preserveAspectRatio="none" width="72" height="24">
        <polyline class="spark-line" points="${points}" />
      </svg>
    </span>
  `;
}

export function render(root) {
  let destroyed = false;
  let loadSequence = 0;
  let from = state.baseCurrency;
  let to = from === "EUR" ? "USD" : "EUR";
  let amount = 100;

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Explore",
      title: "Currencies",
      description:
        "Convert between currencies with published reference rates, and compare majors against the US dollar with a seven-day view.",
      actions: `
        <a class="btn btn-secondary" href="#/settings">${icon("settings")} Base currency</a>
        <button class="btn btn-primary" type="button" data-refresh-currencies>${icon("refresh-cw")} Refresh</button>
      `,
      meta: `<span class="page-meta-item">${icon("circle-dollar-sign")} Reference rates</span><span class="page-meta-item">${icon(
        "clock"
      )} Provider timestamps included</span>`,
    })}
    <div id="currencyAlerts"></div>
    <div class="currency-layout">
      <section class="card converter-card" aria-label="Currency converter">
        <div class="card-header-plain">
          <div>
            <h2 class="card-title">Convert</h2>
            <p class="card-subtitle">Mid-market reference rate, not a transaction quote.</p>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="fxAmount">Amount</label>
          <input class="input" id="fxAmount" type="number" min="0" step="any" inputmode="decimal" value="100" />
        </div>
        <div class="quick-amounts" aria-label="Quick amounts">
          ${[10, 100, 1000, 10000]
            .map(
              (value) =>
                `<button class="quick-amount" type="button" data-quick-amount="${value}">${formatNumber(
                  value,
                  0
                )}</button>`
            )
            .join("")}
        </div>

        <div class="converter-row mt-3">
          <div class="field">
            <label class="field-label" for="fxFrom">From</label>
            <select class="select" id="fxFrom" aria-label="Source currency"></select>
          </div>
          <div class="field">
            <label class="field-label" for="fxTo">To</label>
            <select class="select" id="fxTo" aria-label="Target currency"></select>
          </div>
        </div>

        <div class="converter-swap-row">
          <button class="swap-btn" type="button" data-swap-currencies aria-label="Swap currencies" title="Swap currencies">
            ${icon("arrow-up-down")}
          </button>
        </div>

        <div class="converter-result" aria-live="polite">
          <div class="converter-result-label">Converted amount</div>
          <div class="converter-result-value">
            <strong id="fxResult">—</strong>
            <span id="fxResultCode"></span>
          </div>
          <div class="converter-rate" id="fxRateLine">Rates are loading…</div>
        </div>

        <div class="converter-footer">
          <button class="link-btn" type="button" data-copy-conversion>${icon("copy")} Copy result</button>
          <span class="text-xs text-muted" id="fxUpdated"></span>
        </div>

        <div class="mt-3" id="fxSourceNote"></div>
      </section>

      <section class="card" aria-label="Reference rates">
        <div class="card-header">
          <div>
            <h2 class="card-title">Reference rates</h2>
            <p class="card-subtitle">Per 1 USD · 7-day change from ECB reference rates</p>
          </div>
          <span class="badge badge-outline">USD base</span>
        </div>
        <div id="fxTable"></div>
        <div class="px-4 pb-4" id="fxTableSource"></div>
      </section>
    </div>
  `;
  mountIcons(root);

  const amountInput = document.getElementById("fxAmount");
  const fromSelect = document.getElementById("fxFrom");
  const toSelect = document.getElementById("fxTo");
  const resultEl = document.getElementById("fxResult");
  const resultCodeEl = document.getElementById("fxResultCode");
  const rateEl = document.getElementById("fxRateLine");
  const updatedEl = document.getElementById("fxUpdated");
  const sourceEl = document.getElementById("fxSourceNote");
  const tableEl = document.getElementById("fxTable");
  const tableSourceEl = document.getElementById("fxTableSource");

  function currencies() {
    return getSupportedCurrencies(state.data.fx?.data);
  }

  function renderSelects() {
    const codes = currencies();
    const options = codes
      .map(
        (code) =>
          `<option value="${escapeHtml(code)}">${escapeHtml(code)} — ${escapeHtml(
            formatCurrencyName(code)
          )}</option>`
      )
      .join("");
    fromSelect.innerHTML = options;
    toSelect.innerHTML = options;
    if (!codes.includes(from)) from = codes.includes("USD") ? "USD" : codes[0] || "";
    if (!codes.includes(to)) to = codes.find((code) => code !== from) || from;
    fromSelect.value = from;
    toSelect.value = to;
    const disabled = codes.length === 0;
    fromSelect.disabled = disabled;
    toSelect.disabled = disabled;
    amountInput.disabled = disabled;
  }

  function updateResult() {
    const fx = state.data.fx?.data;
    const meta = state.data.fx?.meta || null;
    const numeric = Number(amountInput.value);
    const validAmount = Number.isFinite(numeric) && numeric >= 0;
    const rate = crossRate(fx, from, to);
    const converted = validAmount ? convertCurrency(numeric, from, to, fx) : null;

    amount = validAmount ? numeric : 0;

    if (converted === null) {
      resultEl.textContent = "—";
      resultCodeEl.textContent = to || "";
      rateEl.textContent = fx ? "Select two currencies to convert." : "Rates unavailable.";
    } else {
      resultEl.textContent = formatConverted(converted, to);
      resultCodeEl.textContent = to;
      rateEl.textContent = `1 ${from} = ${formatRate(rate)} ${to}`;
    }

    updatedEl.textContent = meta?.asOf ? `Rate dated ${formatDateTime(meta.asOf)}` : "";
    amountInput.classList.toggle("is-error", !validAmount);

    sourceEl.innerHTML = meta
      ? sourceNote(meta, {
          note: "Rates are daily reference values and may differ from live bank or card rates.",
        })
      : "";
    mountIcons(sourceEl);
  }

  function historyByCode() {
    const performance = state.data.fxHistory?.data?.performance || [];
    return new Map(performance.map((entry) => [entry.code, entry]));
  }

  function renderTable() {
    const rates = state.data.fx?.data?.rates;
    const meta = state.data.fx?.meta || null;
    const historyMeta = state.data.fxHistory?.meta || null;

    if (!rates) {
      tableEl.innerHTML = statePanel({
        iconName: "circle-dollar-sign",
        tone: "warning",
        title: "Reference rates are unavailable",
        copy: "ExchangeRate-API did not return usable rates. No estimated or synthetic rates are shown.",
        actions: `<button class="btn btn-secondary" type="button" data-retry-currencies>${icon(
          "refresh-cw"
        )} Retry</button>`,
      });
      tableSourceEl.innerHTML = "";
      return;
    }

    const history = historyByCode();
    const rows = DISPLAY_CODES.filter((code) => rates[code] !== undefined);
    const body = rows
      .map((code) => {
        const rate = fxRate(code);
        const performance = history.get(code);
        const change = performance?.change7d;
        return `
          <tr class="is-clickable" data-fx-row="${escapeHtml(code)}" tabindex="0" title="Convert into ${escapeHtml(
            code
          )}">
            <td>
              <span class="asset-name">${escapeHtml(code)}</span><br>
              <span class="asset-symbol">${escapeHtml(formatCurrencyName(code))}</span>
            </td>
            <td class="num">${escapeHtml(rate === null ? "—" : formatRate(rate))}</td>
            <td class="num">${
              Number.isFinite(change)
                ? `<span class="${change >= 0 ? "positive" : "negative"}">${escapeHtml(
                    formatPercent(change)
                  )}</span>`
                : `<span class="text-muted">—</span>`
            }</td>
            <td class="text-right">${trendSvg(performance)}</td>
          </tr>
        `;
      })
      .join("");

    tableEl.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">Currency</th>
              <th scope="col" class="num">Per 1 USD</th>
              <th scope="col" class="num">7d</th>
              <th scope="col" class="text-right">Trend</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      ${rows.length === 0 ? `<div class="px-4 pb-4 text-xs text-muted">No display currencies were returned by the provider.</div>` : ""}
    `;

    tableSourceEl.innerHTML = `
      <div class="stack" style="gap:6px">
        ${
          meta
            ? sourceNote(meta, {
                note: "Reference rates per 1 USD. Not suitable for settlement or trading.",
              })
            : ""
        }
        ${
          historyMeta
            ? sourceNote(historyMeta, {
                note: "7-day change and trend use ECB reference rates and may have a different date from the rate column.",
              })
            : `<p class="text-xs text-muted">7-day history is unavailable; rate column is still live from ExchangeRate-API.</p>`
        }
      </div>
    `;
    mountIcons(tableSourceEl);
  }

  function renderAlerts(errors) {
    const container = document.getElementById("currencyAlerts");
    if (!container) return;
    const labels = { fx: "reference rates", fxHistory: "7-day history" };
    const failed = Array.from(
      new Set(Object.keys(errors || {}).map((key) => labels[key] || key))
    );
    container.innerHTML =
      failed.length === 0
        ? ""
        : `<div class="mb-4">${noteBanner({
            tone: "warning",
            iconName: "wifi-off",
            text: `Some currency data is unavailable: ${failed.join(
              ", "
            )}. Available rates are shown with their provider date.`,
          })}</div>`;
  }

  function renderAll(errors) {
    renderSelects();
    updateResult();
    renderTable();
    renderAlerts(errors);
  }

  async function load(force) {
    const sequence = ++loadSequence;
    renderAlerts({});
    const errors = await loadCurrenciesData({ force });
    if (destroyed || sequence !== loadSequence) return;
    renderAll(errors);
  }

  function onAmountInput() {
    updateResult();
  }

  function onFromChange() {
    from = fromSelect.value;
    if (from === to) {
      to = currencies().find((code) => code !== from) || to;
      toSelect.value = to;
    }
    updateResult();
  }

  function onToChange() {
    to = toSelect.value;
    if (to === from) {
      from = currencies().find((code) => code !== to) || from;
      fromSelect.value = from;
    }
    updateResult();
  }

  function swapCurrencies() {
    const previousFrom = from;
    from = to;
    to = previousFrom;
    fromSelect.value = from;
    toSelect.value = to;
    updateResult();
  }

  function setQuickAmount(event) {
    const button = event.target.closest("[data-quick-amount]");
    if (!button) return;
    amountInput.value = button.getAttribute("data-quick-amount");
    updateResult();
  }

  async function copyConversion() {
    const text = `${amountInput.value} ${from} = ${resultEl.textContent} (${to})`;
    try {
      await navigator.clipboard.writeText(text);
      toast("Conversion copied to clipboard.", { type: "success", icon: "clipboard-check" });
    } catch {
      toast("Clipboard access was blocked by the browser.", { type: "warning", icon: "clipboard" });
    }
  }

  function onRowClick(event) {
    const row = event.target.closest("[data-fx-row]");
    if (!row) return;
    const code = row.getAttribute("data-fx-row");
    if (!code) return;
    if (code === from) {
      from = to;
      to = code;
    } else {
      to = code;
    }
    fromSelect.value = from;
    toSelect.value = to;
    updateResult();
    toast(`Target currency set to ${code}.`, { type: "info", icon: "arrow-right-left" });
  }

  function onRowKeydown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest("[data-fx-row]");
    if (!row) return;
    event.preventDefault();
    onRowClick(event);
  }

  async function refresh(force) {
    const button = root.querySelector("[data-refresh-currencies]");
    if (button) {
      button.disabled = true;
      button.innerHTML = `${icon("loader")} Refreshing…`;
      mountIcons(button);
    }
    await load(force);
    if (!destroyed && button) {
      button.disabled = false;
      button.innerHTML = `${icon("refresh-cw")} Refresh`;
      mountIcons(button);
    }
  }

  amountInput.addEventListener("input", onAmountInput);
  fromSelect.addEventListener("change", onFromChange);
  toSelect.addEventListener("change", onToChange);
  root.addEventListener("click", setQuickAmount);
  root.addEventListener("click", onRowClick);
  root.addEventListener("keydown", onRowKeydown);

  root.querySelector("[data-swap-currencies]")?.addEventListener("click", swapCurrencies);
  root.querySelector("[data-copy-conversion]")?.addEventListener("click", copyConversion);
  root.querySelector("[data-refresh-currencies]")?.addEventListener("click", () => refresh(true));
  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-retry-currencies]")) refresh(true);
  });

  if (state.data.fx) {
    renderAll({});
  } else {
    renderSelects();
    renderTable();
    updateResult();
  }
  load(false);

  return () => {
    destroyed = true;
    loadSequence += 1;
    root.removeEventListener("click", setQuickAmount);
    root.removeEventListener("click", onRowClick);
    root.removeEventListener("keydown", onRowKeydown);
  };
}
