/* ============================================================
   Privacy and terms
   ============================================================ */

import { icon, mountIcons, pageHeader } from "../core/components.js";

const DISCLAIMER =
  "Tickr provides financial information for educational and informational purposes only. It does not provide personalized investment advice or guarantee the accuracy or availability of third-party market data.";

const UPDATED = "November 18, 2026";

function privacyBody() {
  return `
    <section class="legal-page">
      <p class="text-xs text-muted">Last updated: ${UPDATED}</p>

      <h2>1. Overview</h2>
      <p>
        Tickr is a financial market dashboard designed with privacy in mind. All personal preferences—including
        your watchlist, saved articles, theme, and base currency—are stored locally in your browser's
        <code>localStorage</code>. Tickr does not require user accounts, logins, or personal profile data.
      </p>

      <h2>2. Data stored in your browser</h2>
      <p>Tickr uses <code>localStorage</code> to remember preferences and your personal lists:</p>
      <ul>
        <li>Theme preference and base display currency.</li>
        <li>Watchlist entries, including the last known quote, symbol, name, and image URL.</li>
        <li>Saved article summaries, publisher attribution, and the original article URL.</li>
        <li>Chart range, chart asset, sidebar state, and onboarding dismissal.</li>
        <li>Short-lived provider response caches, used to avoid unnecessary requests and to show clearly
          labelled cached data when a provider is unavailable.</li>
      </ul>
      <p>
        This data stays on this device unless you clear it, reset the application, or your browser removes it.
        You can inspect or remove it in <a href="#/settings">Settings → Storage &amp; privacy</a>.
      </p>

      <h2>3. Network requests and third parties</h2>
      <p>
        Stock quotes, company profiles, and symbol searches are routed securely through the Tickr backend API,
        which protects provider credentials on the server without logging personal user identities.
        Cryptocurrency, foreign exchange, and news feed requests are fetched directly from public market data
        providers:
      </p>
      <ul>
        <li><strong>Finnhub (via Tickr API)</strong> — stock quotes, company profiles, and symbol search.</li>
        <li><strong>CoinGecko</strong> — crypto market prices, market caps, charts, and coin search.</li>
        <li><strong>ExchangeRate-API</strong> and <strong>Frankfurter (ECB reference rates)</strong> — currency
          rates and seven-day history.</li>
        <li><strong>MarketWatch RSS via rss2json</strong> — news headlines and summaries; article images may load
          from publisher hosts.</li>
        <li><strong>Alternative.me</strong> — the crypto Fear &amp; Greed index.</li>
        <li><strong>Google Fonts</strong> and <strong>jsDelivr / unpkg</strong> — typefaces and the Chart.js and
          Lucide libraries.</li>
      </ul>
      <p>
        Tickr sets no tracking cookies of its own. Third-party hosts may receive standard request metadata
        (such as IP address and user agent) according to their own privacy policies.
      </p>

      <h2>4. Your controls</h2>
      <p>
        <a href="#/settings">Settings</a> lets you clear provider caches and reset local data. Clearing the
        cache forces fresh provider requests; resetting removes your watchlist, saved articles, and cache while
        keeping your theme and base currency.
      </p>

      <h2>5. Changes</h2>
      <p>
        This page describes the current implementation. If data handling or providers change, this page should be
        updated before those changes are relied upon.
      </p>

      <p class="text-xs text-muted" style="margin-top:24px">
        This is a plain-language description of how the application behaves, not legal advice.
      </p>
    </section>
  `;
}

function termsBody() {
  return `
    <section class="legal-page">
      <p class="text-xs text-muted">Last updated: ${UPDATED}</p>

      <h2>1. Acceptance</h2>
      <p>
        By using Tickr you accept these terms. If you do not agree, do not use the application. Tickr is provided
        as an informational financial intelligence platform.
      </p>

      <h2>2. Educational and informational use only</h2>
      <p>${DISCLAIMER}</p>
      <p>
        Nothing on Tickr constitutes financial, investment, tax, or legal advice. You are solely responsible for
        verifying market figures with official exchange sources before making any financial decisions.
      </p>

      <h2>3. No investment advice</h2>
      <p>
        Tickr is not a broker, dealer, exchange, investment adviser, or fiduciary. Consult a qualified
        professional where appropriate before acting on any market information.
      </p>

      <h2>4. Third-party data</h2>
      <p>
        Tickr provides aggregated financial market data, news headlines, and tracking tools sourced from
        third-party providers—both directly and via the Tickr backend API—and is subject to provider availability,
        rate limits, and reporting delays:
      </p>
      <ul>
        <li>Timestamps and source labels are shown so you can judge data recency.</li>
        <li>Tickr does not fabricate prices or substitute random values. When a provider fails, the affected view
          shows an unavailable or clearly labelled cached state.</li>
        <li>News headlines and summaries belong to their publishers. Tickr links to the original source rather
          than reproducing the full article.</li>
      </ul>

      <h2>5. Availability and warranty</h2>
      <p>
        The application is provided “as is” and “as available”, without warranties of any kind, express or
        implied, including fitness for a particular purpose, accuracy, or non-infringement. Providers may change,
        rate-limit, or discontinue endpoints without notice.
      </p>

      <h2>6. Your responsibilities</h2>
      <ul>
        <li>Use Tickr lawfully and do not attempt to circumvent provider terms or rate limits.</li>
        <li>Independently verify data before relying on it for financial decisions.</li>
        <li>Do not rely on cached data as current market information.</li>
      </ul>

      <h2>7. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by applicable law, Tickr and its authors are not liable for any loss or
        damage arising from the use of, or inability to use, the application or third-party data, including
        trading losses, data inaccuracies, or service interruptions.
      </p>

      <h2>8. Changes</h2>
      <p>
        These terms may be updated as the application changes. Continued use after an update constitutes
        acceptance of the revised terms.
      </p>

      <p class="text-xs text-muted" style="margin-top:24px">
        This is a plain-language summary, not legal advice.
      </p>
    </section>
  `;
}

export function render(root, context = {}) {
  const route = context.route === "terms" ? "terms" : "privacy";
  const isTerms = route === "terms";

  root.innerHTML = `
    ${pageHeader({
      eyebrow: "Legal",
      title: isTerms ? "Terms of use" : "Privacy",
      description: isTerms
        ? "The conditions that apply to this informational financial application."
        : "What Tickr stores locally, which third parties receive requests, and how to remove your data.",
      actions: `<a class="btn btn-secondary" href="#/settings">${icon("settings")} Privacy controls</a>`,
      meta: `<span class="page-meta-item">${icon("calendar")} Updated ${UPDATED}</span><span class="page-meta-item">${icon(
        "shield"
      )} No Tickr account</span>`,
    })}
    ${isTerms ? termsBody() : privacyBody()}
  `;
  mountIcons(root);
  return null;
}
