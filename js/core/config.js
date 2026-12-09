const isLocal =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.protocol === "file:";

export const BACKEND_API = isLocal
  ? "https://finance-app-backend-xdqb.vercel.app/api"
  : "https://finance-app-backend-xdqb.vercel.app/api";