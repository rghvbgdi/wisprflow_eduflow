// API base: same-origin by default (nginx / vite proxy); set VITE_API_URL for Vercel -> Railway.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const url = (p) => BASE + p;
export async function get(p) {
  const r = await fetch(url(p));
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  return r.json();
}
export async function post(p, body) {
  const r = await fetch(url(p), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP ' + r.status), { status: r.status, data });
  return data;
}
export const streamUrl = (id, lang) => url(`/api/lessons/${id}/stream?lang=${lang}`);
export const audioUrl = (id, segId) => url(`/api/lessons/${id}/audio/${segId}`);
