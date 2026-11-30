// EduFlow API: stateless AI endpoints. The browser holds the live class; the server never stores audio or lessons.
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasKey, models, transcribe } from './groq.js';
import { answer } from './qa.js';
import { translateBatch, defineTerm, simplify, recap, quiz } from './ai.js';
import { isJunk, echoesPrompt } from './stt-filter.js';
import { initBook, bookStatus, locateInBook, bookPage, bookOutline, syllabusCoverage } from './rag/book.js';
import { answerFromWeb, webAvailable, googleLink, warmUpWebSearch } from './rag/web.js';
import { config as ragConfig, BOOK } from './rag/config.js';
const BOOK_ID = BOOK.id;
import { askGuarded } from './rag/guarded.js';
import { adaptAnswer } from './rag/agent2.js';
import { runCrew } from './crew/conductor.js';
import { runLineCrew } from './crew/line.js';
import { translateUi } from './i18n.js';
import { cleanCode, upsertDoubt, retractDoubt, resolveDoubts, clearSimulated, snapshot, subscribe, setPlan, setCoverage, setDoubtSection } from './room.js';
import { suggest } from './teacher.js';
import { makeDiagram } from './diagram.js';
import { seedLessons, GLOSSARY, SAMPLE_QUIZ } from './seed.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const needKey = (res) => res.status(503).json({ error: 'KEY_NOT_SET', message: 'GROQ_API_KEY is not set on the server.' });

// Liveness probe for hosts (Railway, Render, Fly, Docker healthcheck): answers without touching any AI or database service.
app.get('/healthz', (_req, res) => res.json({ ok: true, book: bookStatus().status }));

app.get('/api/status', (_req, res) => {
  const m = models();
  res.json({ ok: true, ai: { configured: hasKey(), provider: 'Groq', ...(hasKey() ? { stt: m.stt, chat: m.chat } : {}) } });
});

// Sample content: a simulated class (for people without a microphone) and one past lesson for revision.
app.get('/api/sample', (_req, res) => {
  const [past, live] = seedLessons();
  res.json({
    live: { title: live.title, subject: 'Class 10 Physics', lines: live.demoScript, quiz: SAMPLE_QUIZ, recap: { title: live.title, summary: live.demoRecap, keyTerms: live.demoKeyTerms.map((k) => ({ term: k.term, meaning: { en: k.en, hi: k.hi } })), via: 'sample' } },
    past: {
      id: 'sample-newton-1', sample: true, course: 'Class 10 Physics', title: past.title, date: past.date, mode: 'offline', from: 'hinglish', to: ['hi', 'en'],
      segments: past.segments,
      recap: { title: past.title, summary: past.recap, keyTerms: past.keyTerms.map((k) => ({ term: k.term, meaning: { en: k.en, hi: k.hi } })), via: 'sample' },
    },
  });
});
app.get('/api/glossary', (_req, res) => res.json(GLOSSARY));

// Live translation of finished sentences (batched by the browser).
app.post('/api/translate', wrap(async (req, res) => {
  if (!hasKey()) return needKey(res);
  const items = Array.isArray(req.body?.items) ? req.body.items.filter((i) => i && i.id && i.text) : [];
  if (!items.length) return res.status(400).json({ error: 'NO_ITEMS' });
  try {
    res.json(await translateBatch({ items, from: req.body.from, to: req.body.to, context: req.body.context || [], subject: req.body.subject }));
  } catch (e) {
    console.warn('[ai] translate failed:', e.status || e.message);
    res.status(502).json({ error: 'AI_UNAVAILABLE', message: 'Translation service is busy or unavailable.' });
  }
}));

// Speech-to-text for audio the browser cannot recognise itself (online-class tab audio, or browsers without live recognition).
app.post('/api/stt', express.raw({ type: () => true, limit: '15mb' }), wrap(async (req, res) => {
  if (!hasKey()) return needKey(res);
  if (!req.body?.length || req.body.length < 1500) return res.json({ segments: [] });
  const lang = ['hi', 'en'].includes(req.headers['x-lang']) ? req.headers['x-lang'] : undefined;
  // A neutral hint only. Whisper can parrot its prompt back on silence, so any output that just repeats the prompt is dropped below.
  let prompt = '';
  try { if (req.headers['x-prompt']) prompt = decodeURIComponent(String(req.headers['x-prompt'])).slice(-200); } catch {}
  try {
    const r = await transcribe(req.body, req.headers['content-type'], { prompt, language: lang });
    const segments = [];
    for (const sg of r.segments || []) {
      const text = String(sg.text || '').trim();
      const lp = sg.avg_logprob ?? -0.3;
      const ns = sg.no_speech_prob ?? 0;
      if (!text || ns > 0.85 || isJunk(text, lp, ns) || echoesPrompt(text, prompt)) continue; // silence/noise: never invent text
      segments.push({ text, start: sg.start || 0, end: sg.end || 0, conf: Number(Math.max(0.05, Math.min(0.99, Math.exp(lp) * (1 - ns))).toFixed(2)) });
    }
    res.json({ segments });
  } catch (e) {
    console.warn('[ai] stt failed:', e.status || e.message);
    res.status(502).json({ error: 'STT_FAILED', message: 'Speech service is busy or unavailable.' });
  }
}));

// The crew: a Conductor runs Class, Book, Visual and Language agents and streams progress as NDJSON (one JSON event per line).
app.post('/api/crew/ask', async (req, res) => {
  const segs = (Array.isArray(req.body?.segments) ? req.body.segments : []).slice(-400).map((s) => ({ ...s, t: Number(s.t) || 0, text: String(s.text || '') }));
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const emit = (e) => { try { res.write(JSON.stringify(e) + '\n'); } catch {} };
  try {
    const r = await runCrew({ question: req.body?.question, lang: String(req.body?.lang || 'en'), segments: segs, nowT: typeof req.body?.nowT === 'number' ? req.body.nowT : undefined, scope: cleanScope(req.body?.scope), emit });
    if (r.error) emit({ type: 'final', ...r });
  } catch (e) { console.warn('[crew] failed:', e.message); emit({ type: 'final', error: 'CREW_FAILED', message: 'The crew could not finish. Please try again.' }); }
  res.end();
});

// The crew on one teacher line: Book Agent + Notes Agent (homework -> page number).
app.post('/api/crew/line', wrap(async (req, res) => {
  const text = String(req.body?.text || '');
  if (text.trim().length < 12) return res.json({ book: null, verdict: null, homework: null, trace: [], short: true });
  const f = req.body?.formula && typeof req.body.formula === 'object' ? { expr: String(req.body.formula.expr || ''), type: String(req.body.formula.type || ''), name: String(req.body.formula.name || '').slice(0, 80) } : null;
  const r = await runLineCrew({ text, formula: f, scope: cleanScope(req.body?.scope) });
  if (r.error === 'BOOK_NOT_READY') return res.status(503).json(r);
  res.json(r);
}));

// Grounded Q&A over the transcript the browser sends.
app.post('/api/ask', wrap(async (req, res) => {
  const segs = (Array.isArray(req.body?.segments) ? req.body.segments : []).slice(-400).map((s) => ({ ...s, t: Number(s.t) || 0, text: String(s.text || '') }));
  res.json(await answer({ question: req.body?.question, segments: segs, lang: String(req.body?.lang || 'en'), nowT: typeof req.body?.nowT === 'number' ? req.body.nowT : undefined, cacheKey: req.body?.lessonId, general: !!req.body?.general }));
}));

app.post('/api/define', wrap(async (req, res) => {
  const term = String(req.body?.term || '').slice(0, 80);
  if (!term) return res.status(400).json({ error: 'NO_TERM' });
  try { res.json(await defineTerm({ term, lang: req.body?.lang, context: req.body?.context })); }
  catch { res.json({ term, meaning: null, via: 'error' }); }
}));

app.post('/api/simplify', wrap(async (req, res) => {
  try {
    const text = await simplify({ text: req.body?.text, lang: req.body?.lang });
    if (!text) return needKey(res);
    res.json({ text });
  } catch { res.status(502).json({ error: 'AI_UNAVAILABLE' }); }
}));

app.post('/api/recap', wrap(async (req, res) => {
  const segs = (Array.isArray(req.body?.segments) ? req.body.segments : []).slice(-600);
  res.json(await recap({ segments: segs, to: req.body?.to }));
}));

app.post('/api/quiz', wrap(async (req, res) => {
  if (!hasKey()) return needKey(res);
  const segs = (Array.isArray(req.body?.segments) ? req.body.segments : []).slice(-200);
  if (!segs.length) return res.status(400).json({ error: 'NO_SEGMENTS' });
  try { res.json(await quiz({ segments: segs, lang: String(req.body?.lang || 'en') })); }
  catch (e) { console.warn('[ai] quiz failed:', e.status || e.message); res.status(502).json({ error: 'AI_UNAVAILABLE' }); }
}));

app.post('/api/diagram', wrap(async (req, res) => {
  if (!hasKey()) return needKey(res);
  const text = String(req.body?.text || '');
  if (!text.trim()) return res.status(400).json({ error: 'EMPTY' });
  try { res.json(await makeDiagram({ text, context: req.body?.context, lang: String(req.body?.lang || 'en') })); }
  catch (e) { console.warn('[ai] diagram failed:', e.status || e.message); res.status(502).json({ error: 'AI_UNAVAILABLE' }); }
}));

// Interface translation (everything on screen except the teacher's words follows the student's language).
app.post('/api/i18n', wrap(async (req, res) => {
  res.json({ map: await translateUi({ lang: String(req.body?.lang || ''), strings: req.body?.strings }) });
}));

/* ---------------- Teacher view: students choose to send doubts to a class code ---------------- */
const roomCode = (req, res) => { const c = cleanCode(req.body?.room ?? req.params?.code); if (!c) { res.status(400).json({ error: 'BAD_CODE', message: 'A class code is 3 to 8 letters or digits.' }); return null; } return c; };
app.post('/api/room/doubt', (req, res) => {
  const c = roomCode(req, res); if (!c) return;
  const r = upsertDoubt(c, req.body || {});
  res.status(r.error ? 400 : 200).json(r);
  // which section of the book is this doubt about? (embedding search, in the background) -> the teacher's map shows it
  if (r.ok) locateInBook({ text: String(req.body?.text || ''), noLlm: true }).then((l) => { if (l.match) setDoubtSection(c, r.id, topSectionOf(l.sectionNumber)); }).catch(() => {});
});
app.post('/api/room/plan', (req, res) => { const c = roomCode(req, res); if (!c) return; const r = setPlan(c, req.body?.plan); res.status(r.error ? 400 : 200).json(r); });
app.post('/api/room/coverage', (req, res) => { const c = roomCode(req, res); if (!c) return; res.json(setCoverage(c, req.body?.coverage)); });
app.post('/api/room/retract', (req, res) => { const c = roomCode(req, res); if (!c) return; res.json(retractDoubt(c, req.body?.student, req.body?.segKey)); });
app.post('/api/room/resolve', (req, res) => { const c = roomCode(req, res); if (!c) return; res.json(resolveDoubts(c, req.body?.ids, req.body?.resolved !== false)); });
app.post('/api/room/clear-simulated', (req, res) => { const c = roomCode(req, res); if (!c) return; clearSimulated(c); res.json({ ok: true }); });
app.get('/api/room/:code', (req, res) => { const c = cleanCode(req.params.code); if (!c) return res.status(400).json({ error: 'BAD_CODE' }); res.json(snapshot(c)); });
app.get('/api/room/:code/stream', (req, res) => {
  const c = cleanCode(req.params.code);
  if (!c) return res.status(400).json({ error: 'BAD_CODE' });
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  subscribe(c, res);
});
app.post('/api/teacher/suggest', wrap(async (req, res) => {
  try {
    const r = await suggest({ text: req.body?.text, notes: req.body?.notes, pages: req.body?.pages, lang: String(req.body?.lang || 'en') });
    if (r.error === 'EMPTY') return res.status(400).json(r);
    res.status(r.error === 'KEY_NOT_SET' ? 503 : r.error ? 502 : 200).json(r);
  } catch (e) { console.warn('[teacher] suggest failed:', e.status || e.message); res.status(502).json({ error: 'AI_UNAVAILABLE' }); }
}));

/* ---------------- Syllabus: the map, and coverage of what was taught ---------------- */
const topSectionOf = (n) => String(n || '').split('.').slice(0, 2).join('.');
const cleanScope = (raw) => { const ch = Number(raw?.chapter); return Number.isInteger(ch) && ch >= 1 && ch <= 30 ? { chapter: ch, sections: (Array.isArray(raw.sections) ? raw.sections : []).map(String).filter((x) => /^\d{1,2}\.\d{1,2}$/.test(x)).slice(0, 12) } : undefined; };
app.get('/api/book/outline', wrap(async (_req, res) => { const o = await bookOutline(); if (!o) return res.status(503).json({ error: 'BOOK_NOT_READY' }); res.json(o); }));
app.post('/api/coverage', wrap(async (req, res) => {
  const plan = req.body?.plan && Number.isInteger(Number(req.body.plan.chapter)) ? { chapter: Number(req.body.plan.chapter), sections: (Array.isArray(req.body.plan.sections) ? req.body.plan.sections : []).map((s) => ({ num: String(s?.num || s) })).filter((s) => /^\d{1,2}\.\d{1,2}$/.test(s.num)).slice(0, 12) } : null;
  const r = await syllabusCoverage({ lines: req.body?.lines, plan });
  res.status(r.error ? 503 : 200).json(r);
}));

/* ---------------- Ask the book (RAG over the bundled science textbook) ---------------- */
app.get('/api/book/status', (_req, res) => res.json({ ...bookStatus(), ai: hasKey(), web: webAvailable() }));

// The library: every textbook the app can search. Today one book is bundled; the shape is a list so more can be added.
app.get('/api/books', (_req, res) => {
  const st = bookStatus();
  const c = ragConfig();
  res.json({ books: c.pdfPath ? [{ id: BOOK_ID, title: st.title, status: st.status, pages: st.pages || 0, passages: st.chunks || 0, pdf: '/api/book/pdf' }] : [], ai: hasKey(), web: webAvailable() });
});

app.get('/api/book/pdf', (_req, res) => {
  const f = ragConfig().pdfPath;
  if (!f) return res.status(404).json({ error: 'NO_PDF' });
  res.type('application/pdf').sendFile(f); // supports range requests, so #page=N opens quickly
});

// As the teacher speaks, the client sends each finished sentence here to learn which chapter/section/page it is from.
app.post('/api/book/locate', wrap(async (req, res) => {
  const r = await locateInBook({ text: req.body?.text });
  if (r.error === 'BOOK_NOT_READY') return res.status(503).json(r);
  res.json(r);
}));

app.get('/api/book/page/:n', wrap(async (req, res) => {
  const r = await bookPage(req.params.n);
  if (r.error === 'BAD_PAGE') return res.status(400).json(r);
  if (r.error === 'BOOK_NOT_READY') return res.status(503).json(r);
  if (r.error) return res.status(404).json(r);
  res.json(r);
}));

app.post('/api/book/ask', wrap(async (req, res) => {
  const r = await askGuarded({ question: req.body?.question, lang: String(req.body?.lang || 'en'), filters: req.body?.filters, scope: cleanScope(req.body?.scope) });
  if (r.error === 'BOOK_NOT_READY') return res.status(503).json(r);
  if (r.error) return res.status(400).json(r);
  res.json({ ...r, web: webAvailable(), searchLink: r.inBook === false ? googleLink(req.body?.question || '') : undefined });
}));

// Agent 2 (optional, student-triggered): translate/explain Agent 1's finished answer. No retrieval, no new facts.
app.post('/api/book/adapt', wrap(async (req, res) => {
  const r = await adaptAnswer({ question: req.body?.question, answer: req.body?.answer, citations: req.body?.citations, language: req.body?.language });
  if (r.error === 'KEY_NOT_SET') return res.status(503).json(r);
  if (r.error === 'AI_UNAVAILABLE' || r.error === 'VALIDATION_FAILED') return res.status(502).json(r);
  if (r.error) return res.status(400).json(r);
  res.json(r);
}));

// The web is searched ONLY when the student has said yes: the request must carry consent: true.
app.post('/api/book/web', wrap(async (req, res) => {
  if (req.body?.consent !== true) return res.status(400).json({ error: 'CONSENT_REQUIRED', message: 'The student must agree to a web search first.' });
  const q = String(req.body?.question || '').trim().slice(0, 300);
  if (!q) return res.status(400).json({ error: 'EMPTY' });
  if (!webAvailable()) return res.status(503).json({ error: 'KEY_NOT_SET', message: 'TAVILY_API_KEY is not set on the server.', searchLink: googleLink(q) });
  try { res.json(await answerFromWeb({ question: q, lang: String(req.body?.lang || 'en') })); }
  catch (e) {
    console.warn('[web] search failed:', e.status || e.message);
    if (e.code === 'WEB_KEY_INVALID' || e.status === 401) return res.status(502).json({ error: 'WEB_KEY_INVALID', message: 'The Tavily API key was rejected. Check TAVILY_API_KEY in the server’s .env file.', searchLink: googleLink(q) });
    res.status(502).json({ error: 'WEB_FAILED', message: 'Web search is unavailable right now.', searchLink: googleLink(q) });
  }
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

// Single-service deploy: serve the built frontend if present.
const pub = process.env.STATIC_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
if (fs.existsSync(path.join(pub, 'index.html'))) {
  app.use(express.static(pub));
  app.get('*', (_req, res) => res.sendFile(path.join(pub, 'index.html')));
  console.log('[web] serving frontend from', pub);
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'SERVER_ERROR' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, '0.0.0.0', () => console.log(`EduFlow API on :${port} (AI key: ${hasKey() ? 'set' : 'not set'}, web search: ${webAvailable() ? 'on' : 'off'})`));
warmUpWebSearch(); // optional: starts the Tavily MCP server only when TAVILY_API_KEY is set
initBook(); // index the textbook in the background; the rest of the app never waits for it
