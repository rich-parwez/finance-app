/* ============================================================
   Hash router
   ============================================================ */

import { destroyAllCharts } from "./charts.js";
import { state } from "./store.js";

const ROUTES = {
  overview: {
    title: "Overview",
    eyebrow: "Dashboard",
    load: () => import("../pages/overview.js"),
  },
  markets: {
    title: "Markets",
    eyebrow: "Explore",
    load: () => import("../pages/markets.js"),
  },
  watchlist: {
    title: "Watchlist",
    eyebrow: "Personal",
    load: () => import("../pages/watchlist.js"),
  },
  news: {
    title: "News",
    eyebrow: "Explore",
    load: () => import("../pages/news.js"),
  },
  stocks: {
    title: "Stocks",
    eyebrow: "Explore",
    load: () => import("../pages/stocks.js"),
  },
  crypto: {
    title: "Crypto",
    eyebrow: "Explore",
    load: () => import("../pages/crypto.js"),
  },
  currencies: {
    title: "Currencies",
    eyebrow: "Explore",
    load: () => import("../pages/currencies.js"),
  },
  saved: {
    title: "Saved Articles",
    eyebrow: "Personal",
    load: () => import("../pages/saved.js"),
  },
  settings: {
    title: "Settings",
    eyebrow: "Personal",
    load: () => import("../pages/settings.js"),
  },
  privacy: {
    title: "Privacy",
    eyebrow: "Legal",
    load: () => import("../pages/legal.js"),
  },
  terms: {
    title: "Terms",
    eyebrow: "Legal",
    load: () => import("../pages/legal.js"),
  },
};

let currentCleanup = null;
let currentToken = 0;
let started = false;

export function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, "").trim();
  const name = raw.split("?")[0].split("/")[0] || "overview";
  return ROUTES[name] ? name : "not-found";
}

export function routeHref(name) {
  return `#/${name}`;
}

export function navigate(name) {
  const target = ROUTES[name] ? name : "overview";
  const next = `#/${target}`;
  if (window.location.hash === next) {
    handleRoute();
    return;
  }
  window.location.hash = next;
}

function setActiveNav(route) {
  document.querySelectorAll("[data-route]").forEach((element) => {
    const isActive = element.getAttribute("data-route") === route;
    if (element.classList.contains("nav-item") || element.classList.contains("mobile-nav-item")) {
      if (isActive) element.setAttribute("aria-current", "page");
      else element.removeAttribute("aria-current");
    }
  });
}

function setChrome(route, meta) {
  document.title = route === "overview" ? "Tickr — Financial Intelligence" : `Tickr — ${meta.title}`;
  const eyebrow = document.getElementById("topbarEyebrow");
  const title = document.getElementById("topbarTitle");
  if (eyebrow) eyebrow.textContent = meta.eyebrow;
  if (title) title.textContent = meta.title;
  setActiveNav(route);
}

function renderNotFound(root) {
  root.innerHTML = `
    <section class="page-header page-enter">
      <p class="page-eyebrow">Not found</p>
      <h1 class="page-title">This page does not exist</h1>
      <p class="page-description">The route you requested is not part of Tickr. Use the navigation or return to the overview.</p>
      <div class="page-actions">
        <a class="btn btn-primary" href="#/overview">Go to overview</a>
        <a class="btn btn-secondary" href="#/markets">Browse markets</a>
      </div>
    </section>
  `;
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

async function handleRoute() {
  const route = parseRoute();
  const meta = ROUTES[route];
  const root = document.getElementById("main-content");
  if (!root) return;

  const token = ++currentToken;

  if (typeof currentCleanup === "function") {
    try {
      currentCleanup();
    } catch {
      /* page cleanup must not block navigation */
    }
    currentCleanup = null;
  }
  destroyAllCharts();

  if (route === "not-found") {
    state.ui.currentRoute = "not-found";
    setChrome("not-found", { title: "Not found", eyebrow: "404" });
    renderNotFound(root);
    root.focus({ preventScroll: true });
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return;
  }

  state.ui.currentRoute = route;
  setChrome(route, meta);
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  window.dispatchEvent(new CustomEvent("tickr:route", { detail: { route } }));

  root.setAttribute("aria-busy", "true");

  try {
    const module = await meta.load();
    if (token !== currentToken) return;
    root.innerHTML = "";
    currentCleanup = module.render(root, { route, navigate }) || null;
    root.removeAttribute("aria-busy");
    if (window.lucide?.createIcons) window.lucide.createIcons();
    root.focus({ preventScroll: true });
  } catch (error) {
    if (token !== currentToken) return;
    console.error(`Failed to render ${route}`, error);
    root.removeAttribute("aria-busy");
    root.innerHTML = `
      <section class="page-header page-enter">
        <p class="page-eyebrow">Something went wrong</p>
        <h1 class="page-title">This page could not be rendered</h1>
        <p class="page-description">An unexpected error occurred while loading this view. No data has been altered.</p>
        <div class="page-actions">
          <button class="btn btn-primary" type="button" data-retry-route>
            <i data-lucide="refresh-cw" aria-hidden="true"></i>
            Try again
          </button>
          <a class="btn btn-secondary" href="#/overview">Go to overview</a>
        </div>
      </section>
    `;
    root.querySelector("[data-retry-route]")?.addEventListener("click", () => handleRoute());
    if (window.lucide?.createIcons) window.lucide.createIcons();
  }
}

export function initRouter() {
  if (started) return;
  started = true;
  if (!window.location.hash) {
    window.history.replaceState(null, "", "#/overview");
  }
  window.addEventListener("hashchange", handleRoute);
  handleRoute();
}

export function startRouter() {
  initRouter();
}
