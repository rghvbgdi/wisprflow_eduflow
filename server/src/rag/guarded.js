// The student-facing entry for "ask the book": validate -> semantic cache -> Agent 1 (askBook) -> cache validated answers.
import { askBook, getDocVersion, DOC_ID } from './book.js';
import { validateQuestion } from './guard.js';
import { normalizeFilters } from './filters.js';
import { cacheKey, cacheLookup, cacheStore } from './semcache.js';
import { rlog, qid } from './log.js';

export async function askGuarded({ question, lang = 'en', filters }) {
  const v = await validateQuestion(question);
  if (!v.ok) return { error: v.code === 'INJECTION' ? 'REJECTED' : 'INVALID_QUESTION', code: v.code, message: v.message };
  const f = normalizeFilters(filters);
  if (f.error) return { error: f.error, message: f.message };
  const key = cacheKey({ docId: DOC_ID, docVersion: getDocVersion(), filters: f.canon, lang, mode: 'answer' });
  let looked = null;
  try { looked = await cacheLookup(v.text, key); } catch (e) { rlog('cache', 'lookup failed, continuing without cache', { err: String(e.message).slice(0, 60) }); }
  if (looked?.hit) return { ...looked.value, cached: true, cacheSimilarity: looked.similarity, ms: 0 };

  const t0 = Date.now();
  const r = await askBook({ question: v.text, lang, filters });
  rlog('agent1', 'total', { ms: Date.now() - t0, inBook: !!r.inBook, via: r.via });
  // cache only validated, successful book answers; never errors, rejections, fallbacks or search-only results
  if (r.inBook && r.via === 'book' && r.text && !r.error && looked?.vec) cacheStore(v.text, key, r, looked.vec);
  return r;
}
