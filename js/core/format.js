/* ============================================================
   Formatting helpers
   ============================================================ */

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "IDR", "VND", "CLP", "ISK", "HUF"]);

export function formatPrice(value, currency = "USD", options = {}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const number = Number(value);
  const abs = Math.abs(number);
  let digits = 2;
  if (abs > 0 && abs < 0.01) digits = 6;
  else if (abs < 1) digits = 4;
  if (ZERO_DECIMAL_CURRENCIES.has(currency) && abs >= 100) digits = 0;
  if (options.compact) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(number);
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(number);
  } catch {
    return `${formatNumber(number, digits)} ${currency}`;
  }
}

export function formatCompactCurrency(value, currency = "USD") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return `${formatNumber(value, 0)} ${currency}`;
  }
}

export function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number(value));
}

export function formatPercent(value, digits = 2, options = {}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const number = Number(value);
  const signed = options.signed !== false;
  const sign = signed && number > 0 ? "+" : "";
  return `${sign}${number.toFixed(digits)}%`;
}

export function formatDate(value, options = {}) {
  const date = toDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(date);
}

export function formatDateTime(value, options = {}) {
  const date = toDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...options,
  }).format(date);
}

export function formatTime(value) {
  const date = toDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatRelativeTime(value) {
  const date = toDate(value);
  if (!date) return "—";
  const diffSeconds = Math.round((Date.now() - date.getTime()) / 1000);
  const future = diffSeconds < 0;
  const abs = Math.abs(diffSeconds);
  let text;
  if (abs < 45) text = "just now";
  else if (abs < 3600) text = `${Math.round(abs / 60)}m`;
  else if (abs < 86400) text = `${Math.round(abs / 3600)}h`;
  else if (abs < 604800) text = `${Math.round(abs / 86400)}d`;
  else text = formatDate(date);
  if (text === "just now") return text;
  return future ? `in ${text}` : `${text} ago`;
}

export function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCurrencyName(code, locale = "en-US") {
  if (!code) return "";
  try {
    const names = new Intl.DisplayNames([locale], { type: "currency" });
    return names.of(code) || code;
  } catch {
    return code;
  }
}

export function formatQuantity(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    notation: Math.abs(Number(value)) >= 1_000_000 ? "compact" : "standard",
  }).format(Number(value));
}

export function signedClass(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return "is-flat";
  return number > 0 ? "is-up" : "is-down";
}

export function movementIcon(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return "minus";
  return number > 0 ? "arrow-up-right" : "arrow-down-right";
}

export function currencySymbol(code) {
  try {
    const parts = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(1);
    return parts.find((part) => part.type === "currency")?.value || code;
  } catch {
    return code;
  }
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function debounce(fn, wait = 250) {
  let timeout;
  return function debounced(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), wait);
  };
}

export function sampleSeries(values, maxPoints = 80) {
  if (!Array.isArray(values) || values.length === 0) return [];
  if (values.length <= maxPoints) return values.slice();
  const step = Math.ceil(values.length / maxPoints);
  const sampled = values.filter((_, index) => index % step === 0);
  const last = values[values.length - 1];
  if (sampled[sampled.length - 1] !== last) sampled.push(last);
  return sampled;
}

export function samplePairs(points, maxPoints = 80) {
  if (!Array.isArray(points) || points.length === 0) return [];
  if (points.length <= maxPoints) return points.slice();
  const step = Math.ceil(points.length / maxPoints);
  const sampled = points.filter((_, index) => index % step === 0);
  const last = points[points.length - 1];
  if (sampled[sampled.length - 1] !== last) sampled.push(last);
  return sampled;
}

export function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value, window.location.href);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return "";
  }
  return "";
}

export function initials(value) {
  const text = String(value || "").trim();
  if (!text) return "?";
  const words = text.split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function isFiniteNumber(value) {
  return value !== null && value !== undefined && Number.isFinite(Number(value));
}
