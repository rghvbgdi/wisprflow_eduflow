// Live sessions: SSE fan-out to learners, language presence, "I'm lost" signals,
// demo replay (simulated teacher) and real audio-chunk ingestion (Whisper + translation).
import { getLesson, persist } from './store.js';
import { hasKey, transcribe, chatJSON } from './groq.js';
import { extractProtected, missingProtected } from './terms.js';
import { COURSE_GLOSSARY_TERMS } from './seed.js';
import { scriptOf, rid } from './util.js';

const sessions = new Map();

export function session(id) {
  let s = sessions.get(id);
  if (!s) {
    s = { clients: new Map(), timer: null, idx: 0, speed: 1, confusion: {}, audio: new Map(), seq: 0 };
    sessions.set(id, s);
  }
  return s;
}

function presence(s) {
  const langs = {};
  let total = 0;
  for (const c of s.clients.values()) {
    if (c.lang === 'obs') continue; // observers (teacher panel) are not learners
    langs[c.lang] = (langs[c.lang] || 0) + 1;
    total++;
  }
  return { total, langs };
}

export function broadcast(id, event, data) {
  const s = session(id);
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of s.clients.values()) c.res.write(payload);
}

const snapshot = (id) => {
  const l = getLesson(id);
  const s = session(id);
  return {
    id: l.id, title: l.title, status: l.status, mode: l.mode, source: l.source, code: l.code || null,
    segments: l.segments, presence: presence(s), confusion: s.confusion,
  };
};

export function attach(id, res, lang) {
  const s = session(id);
  const cid = rid(8);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  s.clients.set(cid, { res, lang });
  res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot(id))}\n\n`);
  broadcast(id, 'presence', presence(s));
  const hb = setInterval(() => res.write(': hb\n\n'), 15000);
  res.on('close', () => {
    clearInterval(hb);
    s.clients.delete(cid);
    broadcast(id, 'presence', presence(s));
  });
}

export function setStatus(id, status) {
  const l = getLesson(id);
  l.status = status;
  persist(id);
  broadcast(id, 'status', { status });
}

export function markLost(id, segId) {
  const s = session(id);
  s.confusion[segId] = (s.confusion[segId] || 0) + 1;
  broadcast(id, 'confusion', s.confusion);
  return s.confusion[segId];
}

/* ---------------- demo replay (simulated teacher) ---------------- */
const GAP_MS = () => Number(process.env.DEMO_GAP_MS || 4500);

function pushSegment(id, seg) {
  const l = getLesson(id);
  l.segments.push(seg);
  broadcast(id, 'segment', seg);
}

function tick(id) {
  const l = getLesson(id);
  const s = session(id);
  if (l.status !== 'live') return;
  const script = l.demoScript || [];
  if (s.idx >= script.length) return endDemo(id);
  pushSegment(id, { ...script[s.idx], simulated: true });
  s.idx += 1;
  if (s.idx >= script.length) {
    s.timer = setTimeout(() => endDemo(id), GAP_MS() / s.speed);
  } else {
    s.timer = setTimeout(() => tick(id), GAP_MS() / s.speed);
  }
}

function endDemo(id) {
  const l = getLesson(id);
  const s = session(id);
  clearTimeout(s.timer);
  l.recap = l.demoRecap;
  l.keyTerms = l.demoKeyTerms;
  setStatus(id, 'ended');
}

export function demoControl(id, action, speed) {
  const l = getLesson(id);
  const s = session(id);
  if (!l?.demoScript) return false;
  if (speed) s.speed = Math.max(0.5, Math.min(8, Number(speed)));
  if (action === 'start' || action === 'restart') {
    clearTimeout(s.timer);
    l.segments = [];
    l.recap = null;
    l.keyTerms = [];
    s.idx = 0;
    s.confusion = {};
    broadcast(id, 'reset', snapshot(id));
    setStatus(id, 'live');
    tick(id);
  } else if (action === 'pause') {
    clearTimeout(s.timer);
    setStatus(id, 'paused');
  } else if (action === 'resume') {
    if (l.status === 'paused') {
      setStatus(id, 'live');
      s.timer = setTimeout(() => tick(id), 600);
    }
  } else if (action === 'stop') {
    clearTimeout(s.timer);
    endDemo(id);
  }
  return true;
}

/* ---------------- real capture: audio chunk / browser transcript ---------------- */
const NOTE_UNCLEAR = {
  en: 'Audio unclear here. I am not confident enough to translate this, so I have not guessed.',
  hi: 'यहाँ आवाज़ साफ़ नहीं थी। मैं भरोसे से अनुवाद नहीं कर सकता, इसलिए अंदाज़ा नहीं लगाया।',
};

async function explain(text, protectedList) {
  if (!hasKey()) return null;
  try {
    const out = await chatJSON(
      `You help learners follow a live classroom. The teacher's speech may mix English and Hindi (code-switching).
Return JSON {"en": string, "hi": string}: "en" = clear English rendering of what was said; "hi" = simple Hindi (Devanagari) rendering.
Rules: do NOT add facts the teacher did not say; do not "fix" or guess unclear words; keep these protected items EXACTLY as written (do not translate or alter): ${JSON.stringify(protectedList)}; keep numbers and units unchanged.`,
      { speech: text }
    );
    return { en: String(out.en || ''), hi: String(out.hi || '') };
  } catch (e) {
    console.warn('[ai] translate failed:', e.cause?.code || e.message);
    return null;
  }
}

export async function addSegment(id, { text, t, dur = 6, conf = 0.9, unclear = false, audio = null, via = 'whisper' }) {
  const l = getLesson(id);
  const s = session(id);
  const terms = extractProtected(text, COURSE_GLOSSARY_TERMS);
  const seg = {
    id: 'c' + ++s.seq + '-' + rid(3),
    t: Math.max(0, Math.round(t)),
    dur: Math.round(dur),
    kind: unclear ? 'unclear' : 'speech',
    text: text.trim(),
    terms,
    conf: Number(conf.toFixed(2)),
    unclear,
    lang: scriptOf(text),
    via,
    notes: null,
    simple: null,
  };
  if (unclear) {
    seg.notes = NOTE_UNCLEAR;
    seg.simple = NOTE_UNCLEAR;
  } else {
    const ex = await explain(seg.text, terms);
    if (ex) {
      seg.notes = ex;
      seg.simple = ex;
      const miss = [...new Set([...missingProtected(ex.en, terms), ...missingProtected(ex.hi, terms)])];
      if (miss.length) seg.verify = miss; // UI: "check these against the original"
    } else {
      seg.notes = {
        en: hasKey() ? 'Translation unavailable right now. Showing what the teacher said.' : 'Translation needs an API key (not set). Showing what the teacher said.',
        hi: hasKey() ? 'अनुवाद अभी उपलब्ध नहीं है। शिक्षक ने जो कहा वह दिखाया जा रहा है।' : 'अनुवाद के लिए API key चाहिए (सेट नहीं है)। शिक्षक ने जो कहा वह दिखाया जा रहा है।',
      };
      seg.simple = seg.notes;
      seg.noTranslation = true;
    }
  }
  if (audio) s.audio.set(seg.id, audio);
  l.segments.push(seg);
  persist(id);
  broadcast(id, 'segment', seg);
  return seg;
}

// Whisper invents text on silence/noise ("Thank you.", "END", "."). Never show that as teaching.
const HALLU = /^(thank you[.! ]*|thanks for watching[.! ]*|please subscribe.*|subscribe.*|bye[.! ]*|you[.! ]*|the end[.! ]*|end[.! ]*|subtitles? by.*|amara\.org.*|\[?(music|applause|silence|noise)\]?[.! ]*|धन्यवाद[.! ।]*)$/i;
export function isJunk(text, lp, ns) {
  const words = text.match(/[\p{L}\p{N}]+/gu) || [];
  if (words.length === 0) return true;
  if (HALLU.test(text.trim()) && (lp < -0.25 || ns > 0.2)) return true;
  if (words.length === 1 && (lp < -0.4 || ns > 0.3)) return true;
  return false;
}

export async function ingestChunk(id, buffer, mime, offsetSec) {
  const prompt = `Classroom lesson, speaker mixes English and Hindi. Subject terms: ${COURSE_GLOSSARY_TERMS.join(', ')}.`;
  const res = await transcribe(buffer, mime, { prompt });
  const added = [];
  for (const sg of res.segments || []) {
    const text = (sg.text || '').trim();
    if (!text || text.length < 2) continue;
    const ns = sg.no_speech_prob ?? 0;
    const lp = sg.avg_logprob ?? -0.3;
    if (ns > 0.85 || isJunk(text, lp, ns)) continue; // silence / pure noise: ignore rather than invent text
    const unclear = lp < -0.85 || ns > 0.5 || (sg.compression_ratio ?? 1) > 2.4;
    const conf = Math.max(0.05, Math.min(0.99, Math.exp(lp) * (1 - ns)));
    added.push(await addSegment(id, { text, t: offsetSec + (sg.start || 0), dur: (sg.end || 0) - (sg.start || 0), conf, unclear, audio: { buffer, mime } }));
  }
  return added;
}
