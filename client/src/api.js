// Same-origin by default (single service / vite proxy). Set VITE_API_URL only when the API lives elsewhere.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const url = (p) => BASE + p;

async function req(p, init) {
  const r = await fetch(url(p), init);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP ' + r.status), { status: r.status, data });
  return data;
}
export const get = (p) => req(p);
export const post = (p, body) => req(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
