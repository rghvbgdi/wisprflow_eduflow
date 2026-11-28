import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import * as store from './store.js';
import { hasKey, models } from './groq.js';
import { attach, demoControl, setStatus, markLost, addSegment, ingestChunk, session } from './live.js';
import { answer, simplifySegment, searchLessons } from './qa.js';
import { rid, clip } from './util.js';
import { GLOSSARY } from './seed.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const L = (req, res) => {
  const l = store.getLesson(req.params.id);
  if (!l) res.status(404).json({ error: 'LESSON_NOT_FOUND' });
  return l;
};
const lang = (v) => (v === 'hi' ? 'hi' : 'en');

app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    db: store.dbKind,
    ai: { configured: hasKey(), provider: 'Groq', ...(hasKey() ? models() : {}) },
    note: hasKey() ? 'Live speech + AI enabled' : 'GROQ_API_KEY not set: demo lesson and built-in search remain fully usable',
  });
});

app.get('/api/glossary', (_req, res) => res.json(GLOSSARY));

// Recap for lessons captured live: extractive (works without a key).
function ensureRecap(l) {
  if (l.recap || !l.segments.length || l.status !== 'ended') return;
  const good = l.segments.filter((s) => !s.unclear && !s.noTranslation);
  const pick = (lng) =>
    good.filter((s) => s.notes?.[lng]).slice(0, 6).map((s) => clip(s.notes[lng], 110)).join(' ') || good.slice(0, 4).map((s) => clip(s.text, 110)).join(' ');
  l.recap = { en: pick('en') || 'No recap available.', hi: pick('hi') || 'कोई सारांश उपलब्ध नहीं।', extractive: true };
  const terms = [...new Set(l.segments.flatMap((s) => s.terms || []))];
  l.keyTerms = terms.slice(0, 12).map((t) => GLOSSARY.find((g) => g.term.toLowerCase() === t.toLowerCase()) || { term: t, en: 'Term as spoken in the lesson (kept in original form).', hi: 'पाठ में बोला गया शब्द (मूल रूप में रखा गया)।' });
}

app.get('/api/courses', (_req, res) => {
  const all = store.allLessons();
  res.json(store.getCourses().map((c) => ({ ...c, lessons: all.filter((l) => l.courseId === c.id).map(store.summary) })));
});

app.get('/api/lessons/by-code/:code', (req, res) => {
  const l = store.findByCode(req.params.code);
  if (!l) return res.status(404).json({ error: 'CODE_NOT_FOUND' });
  res.json(store.summary(l));
});

app.get('/api/lessons/:id', (req, res) => {
  const l = L(req, res);
  if (!l) return;
  ensureRecap(l);
  const { demoScript, demoRecap, demoKeyTerms, ...pub } = l;
  res.json({ ...pub, isDemo: l.source === 'demo' });
});

// Create a live capture session (classroom mic or online-class tab audio).
app.post('/api/lessons', (req, res) => {
  const mode = req.body?.mode === 'online' ? 'online' : 'room';
  const code = rid(5);
  const title = String(req.body?.title || '').trim().slice(0, 80) || (mode === 'online' ? 'Online class' : 'Classroom session');
  const l = store.putLesson({
    id: 'live-' + code.toLowerCase(), code, courseId: 'live', title, date: new Date().toISOString().slice(0, 10),
    status: 'idle', mode, source: 'live', segments: [], recap: null, keyTerms: [],
  });
  res.status(201).json(store.summary(l));
});

app.get('/api/lessons/:id/stream', (req, res) => {
  if (!L(req, res)) return;
  attach(req.params.id, res, req.query.lang === 'obs' ? 'obs' : lang(req.query.lang));
});

app.post('/api/lessons/:id/demo', (req, res) => {
  const l = L(req, res);
  if (!l) return;
  if (!demoControl(l.id, req.body?.action, req.body?.speed)) return res.status(400).json({ error: 'NOT_A_DEMO_LESSON' });
  res.json({ ok: true, status: l.status });
});

app.post('/api/lessons/:id/control', (req, res) => {
  const l = L(req, res);
  if (!l) return;
  const a = req.body?.action;
  const map = { start: 'live', pause: 'paused', resume: 'live', end: 'ended' };
  if (!map[a]) return res.status(400).json({ error: 'BAD_ACTION' });
  setStatus(l.id, map[a]);
  res.json({ ok: true, status: l.status });
});

// Real audio from a capture device -> Whisper -> segments (needs GROQ_API_KEY).
app.post('/api/lessons/:id/chunk', express.raw({ type: () => true, limit: '15mb' }), async (req, res) => {
  const l = L(req, res);
  if (!l) return;
  if (!hasKey()) return res.status(503).json({ error: 'KEY_NOT_SET', message: 'GROQ_API_KEY is not set on the server.' });
  if (!req.body?.length || req.body.length < 1500) return res.json({ added: 0, note: 'chunk too small' });
  try {
    const added = await ingestChunk(l.id, req.body, req.headers['content-type'], Number(req.headers['x-chunk-start'] || 0));
    res.json({ added: added.length });
  } catch (e) {
    res.status(502).json({ error: 'STT_FAILED', message: e.message });
  }
});

// Browser speech-recognition fallback: transcript text from the capture device.
app.post('/api/lessons/:id/text', async (req, res) => {
  const l = L(req, res);
  if (!l) return;
  const text = String(req.body?.text || '').trim().slice(0, 600);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  const conf = Number(req.body?.conf ?? 0.8);
  const seg = await addSegment(l.id, { text, t: Number(req.body?.t || 0), dur: Number(req.body?.dur || 5), conf, unclear: conf < 0.45, via: 'browser' });
  res.json({ ok: true, id: seg.id });
});

app.post('/api/lessons/:id/lost', (req, res) => {
  const l = L(req, res);
  if (!l) return;
  res.json({ count: markLost(l.id, String(req.body?.segId)) });
});

app.post('/api/lessons/:id/simplify', async (req, res) => {
  const l = L(req, res);
  if (!l) return;
  const seg = l.segments.find((s) => s.id === req.body?.segId);
  if (!seg) return res.status(404).json({ error: 'SEGMENT_NOT_FOUND' });
  res.json(await simplifySegment({ segment: seg, lang: lang(req.body?.lang) }));
});

app.post('/api/lessons/:id/ask', async (req, res) => {
  const l = L(req, res);
  if (!l) return;
  const r = await answer({ question: req.body?.question, segments: l.segments, lang: lang(req.body?.lang), nowT: typeof req.body?.nowT === 'number' ? req.body.nowT : undefined, cacheKey: l.id });
  res.json(r);
});

app.get('/api/lessons/:id/audio/:segId', (req, res) => {
  const a = session(req.params.id).audio.get(req.params.segId);
  if (!a) return res.status(404).json({ error: 'NO_AUDIO' });
  res.type(a.mime || 'audio/webm').send(a.buffer);
});

app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').slice(0, 200);
  const course = req.query.courseId;
  const pool = store.allLessons().filter((l) => (!course || l.courseId === course) && l.segments.length);
  res.json({ query: q, results: q ? searchLessons(q, pool, lang(req.query.lang)) : [] });
});

// Single-service deploy: if a built frontend is present, serve it (and fall back to index.html).
const pub = process.env.STATIC_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
if (fs.existsSync(path.join(pub, 'index.html'))) {
  app.use(express.static(pub));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(pub, 'index.html')));
  console.log('[web] serving frontend from', pub);
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'SERVER_ERROR' });
});

const port = Number(process.env.PORT || 4000);
await store.init();
app.listen(port, '0.0.0.0', () => console.log(`EduFlow API on :${port} (db: ${store.dbKind}, AI key: ${hasKey() ? 'set' : 'not set'})`));
