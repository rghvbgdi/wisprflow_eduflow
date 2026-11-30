// Semantic cache: reuse a validated answer when a new question means the same thing (embedding similarity, not string match).
// Local JSON file, no external services. Entries are only reused when document version, filters, language and mode all match.
import fs from 'node:fs';
import path from 'node:path';
import { getEmbeddings } from './embeddings.js';
import { config } from './config.js';
import { rlog, qid } from './log.js';

const THRESHOLD = () => Number(process.env.SEMCACHE_THRESHOLD || 0.82);
const MAX = Number(process.env.SEMCACHE_MAX || 400);
const enabled = () => process.env.SEMCACHE !== 'off';
const file = () => process.env.SEMCACHE_PATH || path.resolve(config().chromaPath, '..', '.semcache', 'semcache.json');

let entries = null;
let timer = null;
const load = () => {
  if (entries) return entries;
  try { entries = JSON.parse(fs.readFileSync(file(), 'utf8')); if (!Array.isArray(entries)) entries = []; } catch { entries = []; }
  return entries;
};
const save = () => {
  clearTimeout(timer);
  timer = setTimeout(() => { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(entries)); } catch (e) { rlog('cache', 'could not persist', { err: e.code }); } }, 1500);
  timer.unref?.();
};
export const cosine = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / (Math.sqrt(x * y) || 1); };

/** The identity an entry must share to be reused. */
export const cacheKey = ({ docId, docVersion, filters, scope = null, lang, mode = 'answer' }) => JSON.stringify({ docId, docVersion, filters: filters || null, scope, lang, mode });

export async function cacheLookup(question, key, embed = (q) => getEmbeddings().embedQuery(q)) {
  if (!enabled()) return null;
  const list = load().filter((e) => e.key === key);
  if (!list.length) { rlog('cache', 'miss (empty)', { q: qid(question) }); return { miss: true, vec: await embed(question) }; }
  const vec = await embed(question);
  let best = null;
  for (const e of list) { const s = cosine(vec, e.vec); if (!best || s > best.s) best = { e, s }; }
  if (best && best.s >= THRESHOLD()) {
    best.e.hits = (best.e.hits || 0) + 1; best.e.at = Date.now(); save();
    rlog('cache', 'HIT', { q: qid(question), similarity: Number(best.s.toFixed(3)), threshold: THRESHOLD() });
    return { hit: true, value: best.e.value, similarity: Number(best.s.toFixed(3)), matched: best.e.q };
  }
  rlog('cache', 'miss', { q: qid(question), best: best ? Number(best.s.toFixed(3)) : 0, threshold: THRESHOLD() });
  return { miss: true, vec };
}
/** Store only validated, successful answers. `vec` comes from the lookup so the question is embedded once. */
export function cacheStore(question, key, value, vec) {
  if (!enabled() || !vec) return;
  load();
  entries = entries.filter((e) => !(e.key === key && e.q.toLowerCase() === question.toLowerCase()));
  entries.push({ q: question, key, vec, value, at: Date.now() });
  if (entries.length > MAX) entries = entries.sort((a, b) => b.at - a.at).slice(0, MAX);
  save();
  rlog('cache', 'stored', { q: qid(question), size: entries.length });
}
export const cacheClear = () => { entries = []; save(); };
export const cacheSize = () => load().length;
