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
import { initBook, bookStatus, askBook, locateInBook, bookPage } from './rag/book.js';
import { answerFromWeb, webAvailable, googleLink, warmUpWebSearch } from './rag/web.js';
import { config as ragConfig } from './rag/config.js';
import { makeDiagram } from './diagram.js';
import { seedLessons, GLOSSARY, SAMPLE_QUIZ } from './seed.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const needKey = (res) => res.status(503).json({ error: 'KEY_NOT_SET', message: 'GROQ_API_KEY is not set on the server.' });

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

/* ---------------- Ask the book (RAG over the bundled science textbook) ---------------- */
app.get('/api/book/status', (_req, res) => res.json({ ...bookStatus(), ai: hasKey(), web: webAvailable() }));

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
  const r = await askBook({ question: req.body?.question, lang: String(req.body?.lang || 'en') });
  if (r.error === 'EMPTY') return res.status(400).json(r);
  if (r.error === 'BOOK_NOT_READY') return res.status(503).json(r);
  res.json({ ...r, web: webAvailable(), searchLink: r.inBook === false ? googleLink(req.body?.question || '') : undefined });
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
