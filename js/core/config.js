const isLocal =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.protocol === "file:";

export const BACKEND_API = isLocal
  ? "http://localhost:3000/api"
  : "https://URL-BACKEND-DEPLOY-KAMU.com/api";