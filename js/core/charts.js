/* ============================================================
   Chart.js helpers
   Time-scaled linear axes (no distorted spacing), theme aware,
   and reduced-motion friendly.
   ============================================================ */

import { formatDate, formatDateTime, formatPrice, formatTime } from "./format.js";

const registry = new Set();
const byCanvas = new WeakMap();
let warnedMissingChart = false;
let themeBound = false;

function chartLib() {
  if (typeof window.Chart === "function") return window.Chart;
  if (!warnedMissingChart) {
    warnedMissingChart = true;
    console.warn("Chart.js is not available; charts cannot be rendered.");
  }
  return null;
}

function token(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function palette() {
  return {
    text: token("--text-muted", "#74839a"),
    faint: token("--text-faint", "#53617a"),
    grid: token("--chart-grid", "rgba(148,163,184,0.12)"),
    border: token("--border-strong", "#2a3a52"),
    surface: token("--surface-2", "#141c2b"),
    tooltipBg: token("--surface-3", "#192437"),
    tooltipText: token("--text", "#f1f5f9"),
    positive: token("--positive", "#22c55e"),
    negative: token("--negative", "#f05252"),
    accent: token("--accent", "#4f8cff"),
  };
}

function hexToRgba(color, alpha) {
  const value = String(color || "").trim();
  if (!value) return `rgba(79,140,255,${alpha})`;
  if (value.startsWith("#")) {
    let hex = value.slice(1);
    if (hex.length === 3) hex = hex.split("").map((char) => char + char).join("");
    const number = Number.parseInt(hex, 16);
    if (Number.isNaN(number)) return `rgba(79,140,255,${alpha})`;
    const r = (number >> 16) & 255;
    const g = (number >> 8) & 255;
    const b = number & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if (value.startsWith("rgb")) {
    return value.replace(/rgba?\(([^)]+)\)/, (_, body) => {
      const parts = body.split(",").slice(0, 3).map((part) => part.trim()).join(",");
      return `rgba(${parts},${alpha})`;
    });
  }
  return value;
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function axisTime(value, range) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  if (range === "1D") return formatTime(number);
  if (range === "1W" || range === "1M") {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(number);
  }
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "2-digit" }).format(number);
}

function tooltipTitle(value, range) {
  if (range === "1D") return formatDateTime(value);
  if (range === "1Y") return formatDate(value);
  return formatDateTime(value);
}

const crosshairPlugin = {
  id: "tickrCrosshair",
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements?.();
    if (!active || active.length === 0) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const x = active[0].element.x;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette().border;
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

function disposeRecord(record) {
  registry.delete(record);
  byCanvas.delete(record.canvas);
  try {
    record.chart.destroy();
  } catch {
    /* chart may already be gone */
  }
}

function register(record) {
  const existing = byCanvas.get(record.canvas);
  if (existing) disposeRecord(existing);
  registry.add(record);
  byCanvas.set(record.canvas, record);
  return record.chart;
}

function bindTheme() {
  if (themeBound) return;
  themeBound = true;
  window.addEventListener("tickr:theme", () => {
    registry.forEach((record) => {
      if (record.kind === "price") {
        restylePriceChart(record);
      } else {
        restyleSparkline(record);
      }
    });
  });
}

export function destroyChart(canvas) {
  const record = byCanvas.get(canvas);
  if (record) disposeRecord(record);
}

export function destroyAllCharts() {
  Array.from(registry).forEach(disposeRecord);
}

function lineColor(direction) {
  const colors = palette();
  if (direction === "is-down") return colors.negative;
  if (direction === "is-flat") return colors.accent;
  return colors.positive;
}

function makeGradient(ctx, color, height = 260) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, hexToRgba(color, 0.22));
  gradient.addColorStop(0.72, hexToRgba(color, 0.04));
  gradient.addColorStop(1, hexToRgba(color, 0));
  return gradient;
}

/* ---------- Price line chart ---------- */

export function createPriceChart(canvas, options) {
  const Chart = chartLib();
  if (!Chart || !canvas) return null;
  const points = Array.isArray(options.points) ? options.points : [];
  if (points.length < 2) return null;
  bindTheme();

  const range = options.range || "1M";
  const currency = options.currency || "USD";
  const direction =
    options.direction ||
    (points[points.length - 1].p >= points[0].p ? "is-up" : "is-down");
  const colors = palette();
  const color = lineColor(direction);
  const ctx = canvas.getContext("2d");
  const gradient = makeGradient(ctx, color, canvas.clientHeight || 260);

  const chart = new Chart(ctx, {
    type: "line",
    data: {
      datasets: [
        {
          label: options.label || "Price",
          data: points.map((point) => ({ x: point.t, y: point.p })),
          borderColor: color,
          backgroundColor: gradient,
          fill: "origin",
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: color,
          pointHoverBorderColor: colors.surface,
          pointHoverBorderWidth: 2,
          pointHitRadius: 24,
          tension: 0.16,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: prefersReducedMotion() ? false : { duration: 420, easing: "easeOutQuart" },
      interaction: { mode: "nearest", axis: "x", intersect: false },
      layout: { padding: { top: 6, right: 2, bottom: 0, left: 0 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.border,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: false,
          titleFont: { size: 10, weight: "500" },
          bodyFont: { size: 13, weight: "600", family: "'JetBrains Mono', monospace" },
          callbacks: {
            title: (items) => tooltipTitle(items[0]?.parsed?.x, range),
            label: (item) => formatPrice(item.parsed.y, currency),
          },
        },
      },
      scales: {
        x: {
          type: "linear",
          grid: { display: false, drawBorder: false },
          border: { display: false },
          ticks: {
            maxTicksLimit: 6,
            maxRotation: 0,
            color: colors.text,
            font: { size: 10, family: "'JetBrains Mono', monospace" },
            callback: (value) => axisTime(value, range),
          },
        },
        y: {
          position: "right",
          beginAtZero: false,
          grace: "6%",
          grid: { color: colors.grid, drawTicks: false },
          border: { display: false },
          ticks: {
            maxTicksLimit: 5,
            padding: 8,
            color: colors.text,
            font: { size: 10, family: "'JetBrains Mono', monospace" },
            callback: (value) =>
              formatPrice(value, currency, { compact: Math.abs(Number(value)) >= 1000 }),
          },
        },
      },
    },
    plugins: [crosshairPlugin],
  });

  register({ canvas, chart, kind: "price", range, currency, direction });
  return chart;
}

function restylePriceChart(record) {
  const colors = palette();
  const color = lineColor(record.direction);
  const chart = record.chart;
  const dataset = chart.data.datasets[0];
  dataset.borderColor = color;
  const gradient = makeGradient(
    chart.ctx,
    color,
    chart.chartArea ? chart.chartArea.bottom - chart.chartArea.top : 260
  );
  dataset.backgroundColor = gradient;
  dataset.pointHoverBackgroundColor = color;
  dataset.pointHoverBorderColor = colors.surface;
  chart.options.plugins.tooltip.backgroundColor = colors.tooltipBg;
  chart.options.plugins.tooltip.titleColor = colors.tooltipText;
  chart.options.plugins.tooltip.bodyColor = colors.tooltipText;
  chart.options.plugins.tooltip.borderColor = colors.border;
  chart.options.scales.x.ticks.color = colors.text;
  chart.options.scales.y.ticks.color = colors.text;
  chart.options.scales.y.grid.color = colors.grid;
  chart.update("none");
}

/* ---------- Sparkline ---------- */

export function createSparkline(canvas, values, direction = "is-flat") {
  const Chart = chartLib();
  if (!Chart || !canvas || !Array.isArray(values) || values.length < 2) return null;
  bindTheme();

  const colors = palette();
  const color = lineColor(direction);
  const ctx = canvas.getContext("2d");
  const gradient = makeGradient(ctx, color, canvas.clientHeight || 40);

  const chart = new Chart(ctx, {
    type: "line",
    data: {
      labels: values.map((_, index) => index),
      datasets: [
        {
          data: values,
          borderColor: color,
          backgroundColor: gradient,
          fill: "origin",
          borderWidth: 1.6,
          pointRadius: 0,
          pointHitRadius: 0,
          tension: 0.24,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      events: [],
      layout: { padding: 0 },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: { display: false },
        y: { display: false, grace: "12%" },
      },
      elements: { line: { capBezierPoints: true } },
    },
  });

  register({ canvas, chart, kind: "sparkline", direction });
  return chart;
}

function restyleSparkline(record) {
  const color = lineColor(record.direction);
  record.chart.data.datasets[0].borderColor = color;
  record.chart.data.datasets[0].backgroundColor = makeGradient(
    record.chart.ctx,
    color,
    record.chart.height || 40
  );
  record.chart.update("none");
}

export function chartAvailable() {
  return typeof window.Chart === "function";
}

export { palette as chartPalette };
