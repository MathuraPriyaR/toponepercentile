// Small helpers for JSON responses, request bodies and same-origin checks.
export function json(data, status = 200, headers = {}) {
  const h = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(headers)) {
    if (Array.isArray(v)) v.forEach((x) => h.append(k, x)); else h.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function fail(status, message, extra = {}) {
  return json({ error: message, ...extra }, status);
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function readJson(request, maxBytes = 64 * 1024) {
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request too large.");
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, "Invalid JSON."); }
}

// Reject state-changing requests that do not come from this site (CSRF protection on top of SameSite cookies).
export function sameOrigin(request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
  const origin = request.headers.get("Origin");
  return !!origin && origin === new URL(request.url).origin;
}

export function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "local";
}

export const now = () => Math.floor(Date.now() / 1000);

export function str(v, max = 200) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
