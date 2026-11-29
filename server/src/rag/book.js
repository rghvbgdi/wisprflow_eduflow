// "Ask the book": retrieval-augmented answers from the bundled NCERT Class IX Science textbook.
//   question (any language) -> English search query -> Chroma top-k -> LangChain prompt | ChatGroq | JSON parser
//   -> answer in the student's language + page citations, or "not in the book" (the UI then asks permission for web search).
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { JsonOutputParser } from '@langchain/core/output_parsers';
import { config, BOOK } from './config.js';
import { ensureIndexed, makeClient, makeStore } from './ingest.js';
import { jsonModel, llmAvailable } from './llm.js';
import { LANG_NAMES } from '../ai.js';
import { startChromaIfNeeded } from './chroma-local.js';

/* ---------------- index lifecycle (non-blocking; never prevents the app from starting) ---------------- */
const state = { status: 'starting', message: 'Starting…', chunks: 0, pages: 0, progress: 0 };
let store = null;
let chromaClient = null;
export const bookStatus = () => ({ title: BOOK.title, ...state });

export async function initBook() {
  const c = config();
  if (!c.pdfPath) { Object.assign(state, { status: 'error', message: 'The textbook PDF was not found on the server.' }); return; }
  const client = makeClient();
  chromaClient = client;
  for (let attempt = 0; ; attempt++) {
    try {
      await client.heartbeat();
      break;
    } catch {
      // nothing is answering: start our own local Chroma (no Python or Docker needed), then keep checking
      const started = attempt === 0 && startChromaIfNeeded();
      Object.assign(state, started
        ? { status: 'starting', message: 'Starting the local vector database…' }
        : { status: 'unavailable', message: `Chroma is not reachable at ${c.chromaUrl}. ${process.env.CHROMA_AUTOSTART === '0' ? 'Start it, or remove CHROMA_AUTOSTART=0.' : 'See the README.'}` });
      await new Promise((r) => setTimeout(r, attempt < 20 ? 1000 : 10000));
    }
  }
  try {
    Object.assign(state, { status: 'indexing', message: 'Preparing the textbook…', progress: 1 });
    const r = await ensureIndexed(client, (p) => Object.assign(state, { status: 'indexing', progress: p.pct, message: p.step === 'reading' ? 'Reading the textbook…' : 'Indexing the textbook (first run only)…' }));
    store = makeStore(client);
    Object.assign(state, { status: 'ready', message: 'Ready', chunks: r.chunks, pages: r.pages, progress: 100 });
    console.log(`[book] ready: ${r.chunks} chunks ${r.reused ? '(reused existing index)' : '(freshly indexed)'}`);
  } catch (e) {
    Object.assign(state, { status: 'error', message: 'Indexing failed: ' + (e.message || e).toString().slice(0, 160) });
    console.error('[book] indexing failed:', e);
  }
}

/* ---------------- chains ---------------- */
const parser = new JsonOutputParser();

const REWRITE = ChatPromptTemplate.fromMessages([
  ['system', `You turn a student's question into ONE short English search query for a school science textbook (Class 9 NCERT). The question may be in Hindi, another Indian language, or Hinglish (Hindi in English letters). Keep scientific terms, symbols and numbers. Do not answer. Return JSON {{"query": "<english search query>"}}`],
  ['human', '{question}'],
]);

const ANSWER = ChatPromptTemplate.fromMessages([
  ['system', `You are a patient science tutor answering from ONE textbook: {book}. You are given numbered SOURCES: excerpts retrieved from the book.
RULES
- Answer ONLY with facts that are stated in the SOURCES. Never add facts from your own knowledge, and never guess.
- First decide "in_book": true only if the SOURCES actually contain the answer to the student's question. If they are merely on a related topic, or the question is not about this textbook's science (sports, general knowledge, other subjects, poems, coding, etc.), set "in_book" to false.
- If in_book is true, write "answer" in {language}: clear, simple, at most 6 short lines for a Class 9 student. Keep formulas, symbols, numbers and units exactly as in the SOURCES. Keep scientific terms in English, with the {language} word beside them when that helps. Do not mention "SOURCES" in the answer text.
- "used" lists the numbers of the SOURCES you relied on (at most 3), best first.
- Always write "not_in_book" in {language}: ONE short, friendly sentence telling the student that this question is not in {book_short}.
Return JSON exactly: {{"in_book": true|false, "answer": "<text, or empty if not in book>", "used": [1], "not_in_book": "<sentence>"}}`],
  ['human', `STUDENT QUESTION: {question}\n\nSOURCES:\n{sources}`],
]);

/** Short "not in the book" sentence for the fast-reject path (no model call for English/Hindi). */
const NOT_IN_BOOK = {
  en: 'This question doesn’t seem to be in your Class 9 Science book.',
  hi: 'यह सवाल आपकी कक्षा 9 की विज्ञान की किताब में नहीं लगता।',
};
const msgCache = new Map();
async function notInBookMessage(lang) {
  if (NOT_IN_BOOK[lang]) return NOT_IN_BOOK[lang];
  if (msgCache.has(lang)) return msgCache.get(lang);
  let msg = NOT_IN_BOOK.en;
  if (llmAvailable()) {
    try {
      const out = await ChatPromptTemplate.fromMessages([['system', 'Translate this sentence into {language}. Return JSON {{"text": "<translation>"}}'], ['human', '{s}']])
        .pipe(jsonModel()).pipe(parser).invoke({ language: LANG_NAMES[lang] || 'English', s: NOT_IN_BOOK.en });
      if (out?.text) msg = String(out.text).slice(0, 220);
    } catch {}
  }
  msgCache.set(lang, msg);
  return msg;
}

const looksNonEnglish = (q) =>
  /[^\x00-\x7f]/.test(q) || /\b(kya|hai|hain|kaise|kyun|kyon|batao|bataiye|samjhao|samjhaiye|ka|ki|ke|mein|me|se|ko|nahi|aur|kaun|kab|kitna|kitni|matlab|hota|hoti|hote|diya|kahan)\b/i.test(q);

const STOP = new Set('the a an is are was were of to in on and or what which who how why does do did this that it for with from by be as at can give state define explain about'.split(' '));
const toks = (t) => (String(t).toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 2 && !STOP.has(w));

/** The sentence(s) of a passage that best match the question/answer, instead of just the start of the chunk. */
export function bestSnippet(text, focus, max = 230) {
  const sentences = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.?!])\s+(?=[A-Z0-9•(])/);
  const want = new Set(toks(focus));
  let bi = 0;
  let bs = -1;
  sentences.forEach((s, i) => {
    const sc = toks(s).filter((w) => want.has(w)).length / Math.sqrt(1 + toks(s).length);
    if (sc > bs) { bs = sc; bi = i; }
  });
  let out = sentences[bi];
  for (let j = bi + 1; j < sentences.length && out.length + sentences[j].length < max; j++) out += ' ' + sentences[j];
  if (out.length > max + 60) out = out.slice(0, max + 60).replace(/\s+\S*$/, '') + '…';
  return (bi > 0 ? '… ' : '') + out + (bi + 1 < sentences.length && !out.endsWith('…') ? ' …' : '');
}
/** Figure / table captions mentioned in a passage, e.g. "Fig. 9.6: Only the carom coin at the bottom ..." */
export function figuresIn(text) {
  const out = [];
  const re = /\b(Fig(?:ure)?\.?\s*\d{1,2}\.\d{1,2}(?:\s*\([a-z]\))?)(?::\s*([^\n]{0,140}))?/g;
  let m;
  while ((m = re.exec(String(text)))) {
    const label = m[1].replace(/\s+/g, ' ').replace(/^Fig\b\.?/, 'Fig.').replace(/Fig\.(\d)/, 'Fig. $1');
    if (!out.some((f) => f.label === label)) out.push({ label, caption: (m[2] || '').trim() });
  }
  return out.slice(0, 4);
}
const cite = (doc, score, n, focus = '') => ({
  n,
  page: doc.metadata.page,
  printedPage: doc.metadata.printedPage || null,
  chapter: doc.metadata.chapter,
  chapterNumber: doc.metadata.chapterNumber,
  section: doc.metadata.section || '',
  sectionNumber: doc.metadata.sectionNumber || '',
  snippet: bestSnippet(doc.pageContent, focus),
  passage: String(doc.pageContent).replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 1100),
  figures: figuresIn(doc.pageContent),
  score: Number(score.toFixed(3)),
  url: `/api/book/pdf#page=${doc.metadata.page}`,
});

export async function askBook({ question, lang = 'en' }) {
  question = String(question || '').trim().slice(0, 500);
  if (!question) return { error: 'EMPTY' };
  if (state.status !== 'ready' || !store) return { error: 'BOOK_NOT_READY', state: bookStatus() };
  const c = config();
  const language = LANG_NAMES[lang] || 'English';
  const t0 = Date.now();

  // 1) a search query in the book's language (English), only when the question is not already plain English
  let query = question;
  let rewrote = false;
  if (llmAvailable() && looksNonEnglish(question)) {
    try {
      const out = await REWRITE.pipe(jsonModel()).pipe(parser).invoke({ question });
      if (out?.query) { query = String(out.query).slice(0, 300); rewrote = true; }
    } catch (e) { console.warn('[book] rewrite failed:', e.message?.slice(0, 100)); }
  }

  // 2) retrieve from Chroma (cosine similarity)
  const hits = await store.similaritySearchWithScore(query, c.topK + 6);
  const qt = new Set(toks(query));
  // semantic similarity stays the score shown to the student; keyword overlap only reorders close candidates
  const ranked = hits.map(([doc, dist]) => {
    const sim = 1 - dist;
    const dt = new Set(toks(doc.pageContent));
    const overlap = qt.size ? [...qt].filter((w) => dt.has(w)).length / qt.size : 0;
    return { doc, sim, rank: sim + 0.12 * overlap };
  }).sort((a, b) => b.rank - a.rank).slice(0, c.topK);
  const best = Math.max(0, ...ranked.map((r) => r.sim));
  const base = { query, rewrote, bestSimilarity: Number(best.toFixed(3)), ms: 0 };

  const uniquePages = (list) => list.filter((c, i, a) => a.findIndex((x) => x.page === c.page) === i);
  const closest = uniquePages(ranked.slice(0, 4).map((r, i) => cite(r.doc, r.sim, i + 1, query))).slice(0, 2);
  if (best < c.simLow) return { ...base, inBook: false, reason: 'low-similarity', notInBook: await notInBookMessage(lang), closest: [], ms: Date.now() - t0 };

  // 3) no AI key: be honest and show the best passages instead of an answer
  if (!llmAvailable()) {
    return { ...base, inBook: true, via: 'search-only', text: null, citations: uniquePages(ranked.slice(0, 5).map((r, i) => cite(r.doc, r.sim, i + 1, query))).slice(0, 3), note: 'AI key not set: showing the most relevant passages from the book.', ms: Date.now() - t0 };
  }

  // 4) generate a grounded answer in the student's language; the model also judges whether the book answers it
  const top = ranked.slice(0, 5);
  const sources = top.map((r, i) => `[${i + 1}] (Chapter ${r.doc.metadata.chapterNumber}: ${r.doc.metadata.chapter}, page ${r.doc.metadata.printedPage || r.doc.metadata.page})\n${r.doc.pageContent}`).join('\n\n');
  let out;
  try {
    out = await ANSWER.pipe(jsonModel()).pipe(parser).invoke({ book: BOOK.title, book_short: BOOK.short, language, question, sources });
  } catch (e) {
    console.warn('[book] answer failed:', e.message?.slice(0, 120));
    return { ...base, inBook: true, via: 'search-only', text: null, citations: uniquePages(top.map((r, i) => cite(r.doc, r.sim, i + 1, query))).slice(0, 3), note: 'The AI service is busy, so here are the most relevant passages from the book.', ms: Date.now() - t0 };
  }
  if (!out?.in_book || !String(out.answer || '').trim()) {
    return { ...base, inBook: false, reason: 'not-covered', notInBook: String(out?.not_in_book || '').slice(0, 220) || (await notInBookMessage(lang)), closest, ms: Date.now() - t0 };
  }
  const used = (Array.isArray(out.used) ? out.used : []).map(Number).filter((n) => n >= 1 && n <= top.length);
  const order = used.length ? [...new Set(used)] : [1];
  return {
    ...base,
    inBook: true,
    via: 'book',
    text: String(out.answer).trim().slice(0, 1200),
    citations: uniquePages(order.map((n) => cite(top[n - 1].doc, top[n - 1].sim, n, query + ' ' + (String(out.answer).match(/[A-Za-z0-9]+/g) || []).join(' ')))).slice(0, 3),
    ms: Date.now() - t0,
  };
}

/* ---------------- follow the teacher: where in the book is this sentence? (no answer is generated) ---------------- */
const locCache = new Map();
const LOCATE_MIN = Number(process.env.RAG_LOCATE_MIN || 0.45);
export async function locateInBook({ text }) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (text.length < 15) return { match: false, reason: 'short' };
  if (state.status !== 'ready' || !store) return { error: 'BOOK_NOT_READY' };
  if (locCache.has(text)) return locCache.get(text);
  let query = text;
  if (llmAvailable() && looksNonEnglish(text)) {
    try {
      const out = await REWRITE.pipe(jsonModel()).pipe(parser).invoke({ question: text });
      if (out?.query) query = String(out.query).slice(0, 300);
    } catch (e) { console.warn('[book] locate rewrite failed:', e.message?.slice(0, 100)); }
  }
  const hits = await store.similaritySearchWithScore(query, 4);
  const ranked = hits.map(([doc, dist]) => ({ doc, sim: 1 - dist })).sort((a, b) => b.sim - a.sim);
  const best = ranked[0];
  let res;
  if (!best || best.sim < LOCATE_MIN) res = { match: false, reason: 'not-in-book', score: Number((best?.sim ?? 0).toFixed(3)) };
  else {
    const seen = new Set([best.doc.metadata.page]);
    const also = ranked.slice(1).filter((r) => r.sim >= LOCATE_MIN && !seen.has(r.doc.metadata.page) && seen.add(r.doc.metadata.page)).slice(0, 1).map((r) => cite(r.doc, r.sim, 2, query));
    res = { match: true, query, ...cite(best.doc, best.sim, 1, query), also };
  }
  locCache.set(text, res);
  if (locCache.size > 300) locCache.delete(locCache.keys().next().value);
  return res;
}

/* ---------------- one whole page of the book: its text and figure captions (for the big "look inside" view) ---------------- */
const pageCache = new Map();
const joinChunks = (parts) => parts.reduce((acc, next) => {
  if (!acc) return next;
  for (let k = Math.min(220, acc.length, next.length); k >= 25; k--) if (acc.endsWith(next.slice(0, k))) return acc + next.slice(k);
  return acc + '\n' + next;
}, '');
export async function bookPage(page) {
  page = Number(page);
  if (!Number.isInteger(page) || page < 1) return { error: 'BAD_PAGE' };
  if (!chromaClient || state.status !== 'ready') return { error: 'BOOK_NOT_READY' };
  if (pageCache.has(page)) return pageCache.get(page);
  const col = await chromaClient.getCollection({ name: config().collection, embeddingFunction: null });
  const r = await col.get({ where: { page }, include: ['documents', 'metadatas'] });
  const rows = r.ids.map((id, i) => ({ idx: Number(String(id).split('-')[1]) || 0, text: r.documents[i], meta: r.metadatas[i] })).sort((a, b) => a.idx - b.idx);
  if (!rows.length) return { error: 'NO_TEXT', page };
  const text = joinChunks(rows.map((x) => x.text)).replace(/-\n(?=[a-z])/g, '').replace(/([^\n.:?!])\n(?=[a-z(])/g, '$1 ');
  const m = rows[0].meta;
  const out = { page, printedPage: m.printedPage || null, chapterNumber: m.chapterNumber, chapter: m.chapter, section: m.section || '', sectionNumber: m.sectionNumber || '', text, figures: figuresIn(text) };
  pageCache.set(page, out);
  return out;
}
