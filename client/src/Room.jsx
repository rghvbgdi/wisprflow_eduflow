import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { LiveCapture, Clock, srSupported, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf, TARGETS, SPEAKERS } from './langs.js';
import { Row } from './ui.jsx';
import { DoubtPanel, FormulaBoard, TermsPanel, ImportantPanel } from './panels.jsx';
import { formulaBoard, detectFormula, detectNotice, NOTICE_LABEL } from './formula.js';
import { saveLesson } from './lessons.js';
import LessonReview from './LessonReview.jsx';
import BookPanel from './BookPanel.jsx';
import { LookupList } from './BookFollow.jsx';

const ERR = {
  MIC_DENIED: 'Microphone access is blocked. Allow the microphone for this site (the icon at the left of the address bar), then press Try again.',
  NO_MIC: 'No microphone was found on this device.',
  CAPTURE_FAILED: 'Could not start capturing audio.',
  NO_TAB_AUDIO: 'No audio was shared. Choose the tab your class is playing in and switch on “Share tab audio”.',
  TAB_ENDED: 'The shared tab stopped sharing audio.',
  KEY_NOT_SET: 'Listening to a browser tab needs the AI key, which is not set on this server. Use the microphone instead.',
  LANG_UNSUPPORTED: 'This browser cannot recognise that language. Please use Chrome.',
  NO_SR: 'This browser has no live speech recognition and the AI key is not set. Please open this page in Chrome or Edge.',
  SR_SILENT: 'This browser’s speech recognition is not responding (this happens in Brave and some Chromium browsers). Please open this page in Chrome or Edge.',
};
const SOFT = {
  SR_NETWORK: 'Speech recognition lost its connection for a moment. Still listening…',
  STT_FAILED: 'The speech service had a hiccup. Still listening…',
  SR_FALLBACK: 'This browser’s live recognition wasn’t responding, so we switched to AI transcription. Text now appears every few seconds.',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const command = (q) => {
  const s = q.toLowerCase().trim();
  if (/^(please )?(mark this|mark it|ये important|यह important)/.test(s)) return 'mark';
  if (/^(please )?(resume|continue|start again|चालू|जारी|फिर से शुरू)/.test(s)) return 'resume';
  if (/^(please )?(unmute)/.test(s)) return 'unmute';
  if (/^(please )?(mute|चुप)/.test(s)) return 'mute';
  return null;
};
const compact = (segs) => segs.map(({ id, t, text, notes, terms, kind, exampleNo, stepNo, formula, notice, marked, autoMarked }) => ({ id, t, text, notes, terms, kind, exampleNo, stepNo, formula, notice, marked, autoMarked }));

/* ---------- guided class: the user plays the teacher, the screen is the student's view ---------- */
const PHRASES = {
  hinglish: { hello: 'Hello बच्चों, आप सब कैसे हो?', topic: 'आज हम Newton’s laws of motion पढ़ेंगे।', formula: 'Force equals mass into acceleration, यानी F equals m into a.', homework: 'Homework में page 112 के questions 3 और 4 करने हैं।', doubt: 'F = m × a का मतलब क्या है?' },
  en: { hello: 'Hello students, how are you today?', topic: 'Today we will learn Newton’s laws of motion.', formula: 'Force equals mass into acceleration, F equals m into a.', homework: 'For homework, solve questions 3 and 4 on page 112.', doubt: 'What does F = m × a mean?' },
  hi: { hello: 'नमस्ते बच्चों, आप सब कैसे हैं?', topic: 'आज हम न्यूटन के गति के नियम पढ़ेंगे।', formula: 'बल बराबर द्रव्यमान गुणा त्वरण, यानी F बराबर m गुणा a।', homework: 'गृहकार्य में पेज 112 के प्रश्न 3 और 4 करने हैं।', doubt: 'F = m × a का क्या मतलब है?' },
};
const STEPS = [
  { id: 'hello', say: 'hello', title: 'Say hello to your class' },
  { id: 'topic', say: 'topic', title: 'Announce today’s topic', tab: 'terms' },
  { id: 'formula', say: 'formula', title: 'Teach a formula', tab: 'formulas' },
  { id: 'homework', say: 'homework', title: 'Give homework', tab: 'important' },
  { id: 'doubt', title: 'Now you are the student: ask a doubt', tab: 'doubts' },
  { id: 'explore', title: 'Your turn: try these, then end the class' },
];

export default function Room({ query, nav }) {
  const mode = query.mode === 'online' ? 'online' : 'offline';
  const [speakerCode, setSpeakerCode] = useState(speakerOf(query.from).code);
  const [mine, setMine] = useState(() => { const c = String(query.to || 'hi').split(',')[0]; return TARGETS.some((x) => x.code === c) ? c : 'hi'; });
  const speaker = speakerOf(speakerCode);
  const targets = useMemo(() => [mine], [mine]);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const myLang = targetOf(mine);
  const touring = !!query.tour;
  const doubtRec = mine === 'en' ? (speaker.code === 'en' ? 'en-IN' : 'hi-IN') : mine === 'hi' ? 'hi-IN' : myLang.rec; // Hinglish doubts are recognised best as hi-IN
  const doubtWhisper = doubtRec === 'en-IN' ? 'en' : doubtRec === 'hi-IN' ? 'hi' : '';
  const phrases = PHRASES[speaker.code] || PHRASES.en;

  const [ai, setAi] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready | live | paused | ended
  const [source, setSource] = useState(touring ? 'mic' : query.src === 'mic' || query.src === 'tab' ? query.src : mode === 'online' ? 'tab' : 'mic');
  const [segments, setSegments] = useState([]);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState(null);
  const [soft, setSoft] = useState(null);
  const [busy, setBusy] = useState(0);
  const [engine, setEngine] = useState(null);
  const [muted, setMuted] = useState(false);
  const [flash, setFlash] = useState(null);
  const [doubts, setDoubts] = useState([]);
  const [tab, setTab] = useState('doubts');
  const [lesson, setLesson] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [audio, setAudio] = useState({});
  const [tour, setTour] = useState(touring ? { i: 0, base: 0, ok: false } : null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [termOpened, setTermOpened] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [bookAsked, setBookAsked] = useState(0);
  const [bookReady, setBookReady] = useState(false);

  const clock = useRef(new Clock());
  const cap = useRef(null);
  const queue = useRef([]);
  const inflight = useRef(false);
  const segsRef = useRef([]);
  segsRef.current = segments;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const aiRef = useRef(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const listRef = useRef(null);
  const nearBottom = useRef(true);
  const lessonId = useRef('l' + Date.now().toString(36));

  useEffect(() => {
    get('/api/status').then((d) => { aiRef.current = d.ai.configured; setAi(d.ai.configured); }).catch(() => setAi(false));
    return () => { cap.current?.stop(); stopSpeaking(); abortListening(); };
  }, []);
  // scroll only when a sentence is finished (the live line sits below the list, so words never move the list)
  useEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [segments.length]);

  // is the textbook indexed? (checked until ready)
  useEffect(() => {
    let stop = false; let t;
    const tick = async () => { try { const s = await get('/api/book/status'); if (stop) return; if (s.status === 'ready') setBookReady(true); else t = setTimeout(tick, 3000); } catch { if (!stop) t = setTimeout(tick, 5000); } };
    tick();
    return () => { stop = true; clearTimeout(t); };
  }, []);
  // manual: "Draw this" turns one line (plus the three before it) into a diagram
  function drawFor(seg) {
    patch(seg.id, { diagram: 'loading' });
    const i = segsRef.current.findIndex((x) => x.id === seg.id);
    const context = segsRef.current.slice(Math.max(0, i - 3), i).map((x) => x.text);
    post('/api/diagram', { text: seg.text, context, lang: mine })
      .then((d) => patch(seg.id, { diagram: d }))
      .catch((e) => patch(seg.id, { diagram: { error: e.status === 503 ? 'Needs the AI key (not set on this server)' : 'Could not draw this right now' } }));
  }
  // manual: only when the student taps "Find in book" under a line
  function findInBook(seg) {
    patch(seg.id, { book: 'loading' });
    post('/api/book/locate', { text: seg.text }).then((b) => patch(seg.id, { book: b })).catch(() => patch(seg.id, { book: { match: false } }));
  }

  /* ---------- guided class: detect when each step has been done ---------- */
  const step = tour ? STEPS[tour.i] : null;

  // Keyboard: double-press I to switch the mic on/off; hold I to talk (push-to-talk).
  const micRef = useRef({ last: 0, downAt: 0, ptt: false, timer: null });
  useEffect(() => {
    const typingIn = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
    const down = (e) => {
      if (e.key.toLowerCase() !== 'i' || e.repeat || typingIn(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (phaseRef.current === 'ready' || phaseRef.current === 'ended') return;
      const m = micRef.current;
      m.downAt = Date.now();
      clearTimeout(m.timer);
      m.timer = setTimeout(() => { if (phaseRef.current !== 'live') { m.ptt = true; micOnRef.current(); } }, 350);
    };
    const up = (e) => {
      if (e.key.toLowerCase() !== 'i' || typingIn(e)) return;
      const m = micRef.current;
      clearTimeout(m.timer);
      if (m.ptt) { m.ptt = false; micOffRef.current(); return; }
      if (Date.now() - m.downAt > 350) return;
      if (Date.now() - m.last < 450) { m.last = 0; phaseRef.current === 'live' ? micOffRef.current() : micOnRef.current(); }
      else m.last = Date.now();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
  useEffect(() => {
    if (!tour || tour.ok || !step) return;
    const fresh = segments.slice(tour.base);
    const ready = (s) => s.status === 'done' || s.status === 'nokey';
    const done = {
      hello: fresh.some(ready),
      topic: fresh.some(ready),
      formula: segments.some((s) => s.formula),
      homework: segments.some((s) => s.notice && s.notice.type !== 'important'),
      doubt: doubts.some((d) => d.phase === 'done' && d.answer?.via !== 'command'),
    }[step.id];
    if (done) {
      setTour((t) => ({ ...t, ok: true }));
      setTyping(false);
      if (step.tab) setTab(step.tab);
      if (step.say && phaseRef.current === 'live') hold(); // step done: switch the mic off so nothing else is recorded
    }
  }, [segments, doubts, tour, step]);
  const nextStep = () => {
    setTyping(false);
    setTour((t) => {
      if (STEPS[t.i + 1]?.id === 'doubt') setTab('doubts'); // the student step happens in the doubt panel
      return { i: t.i + 1, base: segsRef.current.length, ok: false };
    });
  };
  const endTour = () => setTour(null);

  /* ---------------- translation pipeline: one request in flight, sentences batched ---------------- */
  const patch = (id, p) => setSegments((ss) => ss.map((s) => (s.id === id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)));

  function addFinal({ id, text, t }) {
    const seg = { id, t, text, notes: {}, terms: [], status: 'pending', formula: detectFormula(text), notice: null, marked: false };
    setSegments((ss) => [...ss, seg].sort((x, y) => x.t - y.t));
    queue.current.push({ id, text, to: targetsRef.current });
    flush();
  }

  async function flush() {
    if (inflight.current || !queue.current.length) return;
    if (aiRef.current === false) {
      // no AI: show the original text, and still catch homework by keyword
      queue.current.splice(0).forEach((i) => patch(i.id, { status: 'nokey', notice: detectNotice(i.text) }));
      return;
    }
    const key = queue.current[0].to.join(',');
    const items = queue.current.filter((q) => q.to.join(',') === key).slice(0, 6);
    queue.current = queue.current.filter((q) => !items.includes(q));
    inflight.current = true;
    const context = segsRef.current.filter((s) => s.status === 'done').slice(-3).map((s) => s.text);
    try {
      const r = await post('/api/translate', { items: items.map(({ id, text }) => ({ id, text })), from: speakerRef.current.code, to: items[0].to, context });
      for (const x of r.items) {
        const important = x.notice?.type === 'important';
        patch(x.id, (s) => ({
          text: x.clean, notes: { ...s.notes, ...x.tr }, terms: x.terms, formula: x.formula || s.formula, notice: x.notice || null,
          verify: x.verify, status: 'done',
          ...(important ? { marked: true, autoMarked: true } : {}),
        }));
        if (important) {
          // "this is important for the exam" usually refers to what was just taught: star that line too
          const i = segsRef.current.findIndex((s) => s.id === x.id);
          const prev = [...segsRef.current.slice(0, i)].reverse().find(Boolean);
          if (prev) patch(prev.id, { marked: true, autoMarked: true });
        }
      }
    } catch (e) {
      if (e.status === 503) { aiRef.current = false; setAi(false); }
      items.forEach((i) => patch(i.id, { status: e.status === 503 ? 'nokey' : 'error', notice: e.status === 503 ? detectNotice(i.text) : null }));
    } finally {
      inflight.current = false;
      if (queue.current.length) setTimeout(flush, 150);
    }
  }
  const retry = (seg) => { patch(seg.id, { status: 'pending' }); queue.current.push({ id: seg.id, text: seg.text, to: targetsRef.current }); flush(); };
  function appendTo(id, more) {
    const cur = segsRef.current.find((x) => x.id === id);
    if (!cur) return;
    const text = `${cur.text} ${more}`.trim();
    patch(id, { text, status: 'pending', notes: {} });
    queue.current = queue.current.filter((q) => q.id !== id);
    queue.current.push({ id, text, to: targetsRef.current });
    flush();
  }
  const addAudio = (id, blob) => setAudio((m) => ({ ...m, [id]: URL.createObjectURL(blob) }));
  /** Typed instead of spoken (guided class fallback): goes through exactly the same pipeline. */
  function sayTyped(text) {
    text = text.trim();
    if (!text) return;
    if (phaseRef.current === 'ready') { clock.current.start(); setPhase('live'); }
    addFinal({ id: 'typed-' + Date.now().toString(36), text, conf: 0.95, t: clock.current.now() });
  }

  /* ---------------- change languages mid-class ---------------- */
  async function changeSpeaker(code) {
    if (code === speakerCode) return;
    speakerRef.current = speakerOf(code);
    setSpeakerCode(code);
    if (cap.current) {
      const wasOn = phaseRef.current === 'live';
      cap.current.stop();
      cap.current = null;
      if (wasOn) { await sleep(300); await start(); } // listen again, now in the new language
    }
  }
  function changeTarget(code) {
    if (code === mine) return;
    targetsRef.current = [code];
    setMine(code);
    // translate what was already said into the new language (most recent first matters most)
    const todo = segsRef.current.filter((s) => !s.notes?.[code] && s.status !== 'pending').slice(-30);
    if (aiRef.current === false || !todo.length) return;
    todo.forEach((s) => { patch(s.id, { status: 'pending' }); queue.current.push({ id: s.id, text: s.text, to: [code] }); });
    flush();
  }

  /* ---------------- listening ---------------- */
  async function start() {
    setError(null);
    setSoft(null);
    const useBrowser = source === 'mic' && srSupported();
    if (!useBrowser && aiRef.current === false) { setError(source === 'tab' ? 'KEY_NOT_SET' : 'NO_SR'); return; }
    const c = new LiveCapture({
      source, engine: useBrowser ? 'browser' : 'whisper', canWhisper: aiRef.current !== false, speaker, clock: clock.current,
      onEngine: setEngine, onInterim: setInterim, onFinal: addFinal, onAppend: appendTo, onAudio: addAudio, onLevel: setLevel, onBusy: setBusy,
      onError: (e) => {
        if (e.soft) { setSoft(SOFT[e.code]); setTimeout(() => setSoft(null), e.code === 'SR_FALLBACK' ? 9000 : 5000); return; }
        setError(e.code);
        clock.current.pause();
        setPhase((p) => (p === 'live' ? 'paused' : p));
      },
    });
    try { await c.start(); } catch (e) { setError(e.code || 'CAPTURE_FAILED'); if (touring) { clock.current.start(); setPhase('paused'); } return; }
    cap.current?.stop();
    cap.current = c;
    setEngine(useBrowser ? 'browser' : 'whisper');
    clock.current.start();
    setPhase('live');
  }
  function hold() {
    cap.current?.pause();
    clock.current.pause();
    setPhase('paused');
  }
  async function resume() {
    if (cap.current?.active) { setError(null); cap.current.resume(); clock.current.start(); setPhase('live'); } else await start();
  }
  const micOnRef = useRef(resume);
  micOnRef.current = resume;
  const micOffRef = useRef(hold);
  micOffRef.current = () => { if (phaseRef.current === 'live') hold(); };

  /* ---------------- doubts ---------------- */
  async function beforeVoice() {
    if (phaseRef.current === 'live') { hold(); await sleep(450); } // free the microphone from the class first
    stopSpeaking();
  }
  function markLatest() {
    const last = [...segsRef.current].reverse().find(Boolean);
    if (last) patch(last.id, { marked: true });
    return last;
  }
  async function ask(q) {
    const c = command(q);
    const id = 'd' + Date.now().toString(36);
    if (c) {
      if (c === 'mark') markLatest();
      if (c === 'resume') resume();
      if (c === 'mute') setMuted(true);
      if (c === 'unmute') setMuted(false);
      setDoubts((d) => [...d, { id, q, phase: 'done', answer: { found: true, via: 'command', text: { mark: 'Starred the last line ★', resume: 'Class resumed.', mute: 'Spoken answers muted.', unmute: 'Spoken answers on.' }[c] } }]);
      return;
    }
    if (phaseRef.current === 'live') hold();
    stopSpeaking();
    setTab('doubts');
    setDoubts((d) => [...d, { id, q, phase: 'processing' }]);
    let a;
    try { a = await post('/api/ask', { question: q, lang: mine, segments: compact(segsRef.current), lessonId: lessonId.current, general: true }); }
    catch { a = { found: false, text: 'Could not reach the server. Please try again.' }; }
    setDoubts((d) => d.map((x) => (x.id === id ? { ...x, phase: 'done', answer: a } : x)));
  }
  function jump(id) {
    const el = document.getElementById('seg-' + id);
    if (!el) return;
    nearBottom.current = false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(id);
    setTimeout(() => setFlash(null), 2400);
  }
  async function lost(seg) {
    patch(seg.id, { simpler: '…' });
    try {
      const r = await post('/api/simplify', { text: seg.text, lang: mine });
      patch(seg.id, { simpler: r.text });
    } catch {
      patch(seg.id, { simpler: 'Simpler explanations need the AI key.' });
    }
  }
  const toggleMark = (id) => patch(id, (s) => ({ marked: !s.marked, autoMarked: false }));

  /* ---------------- end of class: recap + save ---------------- */
  async function endClass() {
    cap.current?.stop();
    cap.current = null;
    stopSpeaking();
    abortListening();
    clock.current.pause();
    setInterim('');
    setPhase('ended');
    setFinishing(true);
    for (let i = 0; i < 30 && (inflight.current || queue.current.length); i++) await sleep(200);
    const segs = compact(segsRef.current);
    if (!segs.length) { setFinishing(false); return; }
    let recap = null;
    try { recap = await post('/api/recap', { segments: segs, to: targetsRef.current }); } catch {}
    const l = {
      id: lessonId.current, course: touring ? 'Guided class' : 'My classes', title: recap?.title || 'Class',
      date: new Date().toISOString().slice(0, 10), mode, from: speakerRef.current.code, to: targetsRef.current, segments: segs.map((x) => { const g = segsRef.current.find((y) => y.id === x.id)?.diagram; return g && g.type && g.type !== 'none' ? { ...x, diagram: g } : x; }), recap, quiz: null,
      doubts: doubts.filter((d) => d.phase === 'done' && d.answer?.via !== 'command').map((d) => ({ q: d.q, answer: { text: d.answer.text, found: d.answer.found, general: d.answer.general, citations: d.answer.citations || [] } })),
    };
    saveLesson(l);
    setLesson(l);
    setFinishing(false);
  }

  /* ---------------- render ---------------- */
  if (phase === 'ended') {
    if (finishing) return <div className="center-page"><div className="dots big" aria-hidden><i /><i /><i /></div><h2>Saving your class and preparing your revision kit…</h2></div>;
    if (!lesson) return <div className="center-page"><h2>Nothing was captured in this class.</h2><button className="btn primary" onClick={() => nav('/setup')}>Start again</button></div>;
    return <LessonReview lesson={lesson} audio={audio} nav={nav} justEnded tour={!!tour} />;
  }

  const formulas = formulaBoard(segments);
  const terms = [...new Set(segments.flatMap((s) => s.terms || []))];
  const importantCount = segments.filter((s) => s.notice || s.marked).length;
  const held = phase === 'paused';
  const statusText = phase === 'ready' ? 'Not started' : held ? 'Mic off' : engine === 'whisper' && busy ? 'Mic on · transcribing' : 'Mic on · listening';
  const tabs = [
    ['doubts', 'Ask', 'hand', doubts.length],
    ['book', 'Book', 'book', segments.filter((x) => x.book?.match).length + bookAsked],
    ['formulas', 'Formulas', 'sparkle', formulas.length],
    ['terms', 'Terms', 'search', terms.length],
    ['important', 'Notes', 'check', importantCount],
  ];
  const explore = [
    { label: 'Tap “I’m lost” on a line', done: segments.some((s) => s.simpler) },
    { label: 'Star a line with ☆ Mark', done: segments.some((s) => s.marked && !s.autoMarked) },
    { label: 'Tap a key term for its meaning', done: termOpened },
    { label: 'Ask “What did I miss?” (one-tap doubt)', done: doubts.some((d) => /miss|छूट/i.test(d.q) && d.phase === 'done') },
    { label: 'Ask your science textbook a question', done: bookAsked > 0 },
  ];

  return (
    <div className="room">
      <header className="room-head">
        <button className="icon-btn" onClick={() => nav('/')} aria-label="Back"><Icon name="back" size={18} /></button>
        <div className="rh-title">
          <b>{touring ? 'Guided class' : mode === 'online' ? 'Online class' : 'Offline class'}</b>
          <span>{speaker.label} <Icon name="arrow" size={12} /> {targets.map((l) => targetOf(l).label).join(' · ')}</span>
        </div>
        <div className="langpick">
          <button className={'btn sm' + (langOpen ? ' on' : '')} onClick={() => setLangOpen((v) => !v)} aria-expanded={langOpen}><Icon name="globe" size={15} /> Languages</button>
          {langOpen && (
            <div className="lp-pop" role="dialog" aria-label="Change languages">
              <label>Teacher speaks
                <select value={speakerCode} onChange={(e) => changeSpeaker(e.target.value)}>{SPEAKERS.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select>
              </label>
              <label>I want it in
                <select value={mine} onChange={(e) => changeTarget(e.target.value)}>{TARGETS.filter((t) => t.status === 'ready' || ai !== false).map((t) => <option key={t.code} value={t.code}>{t.label} · {t.name}{t.status === 'beta' ? ' (beta)' : ''}</option>)}</select>
              </label>
              <p className="hint">Changes apply right away. Recent sentences are translated again into your new language.</p>
              <button className="btn primary sm" onClick={() => setLangOpen(false)}>Done</button>
            </div>
          )}
        </div>
        <div className={'pill st-' + (error ? 'error' : phase)} role="status" aria-live="polite">
          <span className="dot" />
          {phase === 'live' && <span className="lvl" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 4 + Math.min(14, level * 120 * (1 + i * 0.4)) }} />)}</span>}
          {error ? 'Microphone unavailable' : statusText}
        </div>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {ERR[error] || 'Something went wrong with the audio.'}{touring ? ' You can still follow the guide by typing each sentence.' : ''}
          <div className="row">
            {!['KEY_NOT_SET', 'NO_SR', 'SR_SILENT'].includes(error) && <button className="btn sm" onClick={start}>Try again</button>}
            {mode === 'online' && source === 'tab' && srSupported() && <button className="btn sm" onClick={() => { setSource('mic'); setError(null); }}>Use microphone instead</button>}
          </div>
        </div>
      )}
      {soft && <div className="banner soft">{soft}</div>}
      {ai === false && <div className="banner soft">The AI key is not set on this server, so you will see live text but not translations, formulas or AI answers.</div>}

      <div className="room-body">
        <section className="stage-col" data-tour="transcript">
          {tour && phase !== 'ready' && step && (
            <div className={'guide' + (tour.ok ? ' ok' : '')}>
              <div className="g-top">
                <span className="g-step">Guided class · {tour.i + 1} of {STEPS.length}</span>
                <div className="g-dots">{STEPS.map((x, i) => <i key={x.id} className={i < tour.i || (i === tour.i && tour.ok) ? 'done' : i === tour.i ? 'on' : ''} />)}</div>
                <button className="link small" onClick={endTour}>Exit guide</button>
              </div>
              {step.id === 'explore' ? (
                <>
                  <h3>{step.title}</h3>
                  <ul className="g-check">{explore.map((x) => <li key={x.label} className={x.done ? 'done' : ''}><span className="tick">{x.done ? <Icon name="check" size={12} /> : null}</span>{x.label}</li>)}</ul>
                  <div className="g-end"><span>When you’re ready, end the class to see your <b>revision kit</b>: recap, formula sheet, homework, practice quiz and downloadable notes.</span><button className="btn primary" onClick={endClass}><Icon name="check" size={15} /> End class &amp; see revision kit</button></div>
                </>
              ) : !tour.ok ? (
                <>
                  <h3>{step.title}</h3>
                  {step.say ? (
                    <>
                      <p className="g-role">{tour.i === 0 ? <>You are the <b>teacher</b> now. This screen is what your <b>student</b> sees, in {myLang.name}.</> : 'Speak this line, as the teacher:'}</p>
                      <div className="g-say"><span className="lbl">Say</span><p lang="hi">“{phrases[step.say]}”</p></div>
                      <div className="g-status">
                        {held
                          ? <><button className="btn g-mic" onClick={resume}><Icon name="mic" size={15} /> Tap to speak</button><span className="muted">or hold <kbd>I</kbd> while you talk</span></>
                          : interim ? <span className="g-heard"><span className="live-dot" /> Hearing: “{interim}”</span> : <span className="muted"><span className="live-dot" /> Mic on, speak now… <button className="link" onClick={hold}>Turn mic off</button></span>}
                      </div>
                      {typing ? (
                        <form className="g-type" onSubmit={(e) => { e.preventDefault(); sayTyped(typed); setTyped(''); }}>
                          <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type the sentence" autoFocus />
                          <button className="btn primary" type="submit">Send</button>
                        </form>
                      ) : (
                        <div className="g-alt"><button className="link" onClick={() => { setTyping(true); setTyped(phrases[step.say]); }}>Type it instead</button><button className="link" onClick={nextStep}>Skip this step</button></div>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="g-role">Switch roles: you are the <b>student</b> now. Press and hold the purple mic under <b>Ask a doubt</b> (right) and ask, or type it there:</p>
                      <div className="g-say"><span className="lbl">Ask</span><p lang="hi">“{phrases.doubt}”</p></div>
                      <div className="g-alt"><button className="link" onClick={() => ask(phrases.doubt)}>Ask it for me</button><button className="link" onClick={nextStep}>Skip this step</button></div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <h3><span className="g-check-ic"><Icon name="check" size={16} /></span> {successTitle(step.id)}</h3>
                  <p className="g-result">{successText(step.id, { segments: segments.slice(tour.base), all: segments, mine, myLang, formulas })}</p>
                  <button className="btn primary" onClick={nextStep}>Next <Icon name="arrow" size={15} /></button>
                </>
              )}
            </div>
          )}

          {phase === 'ready' && segments.length === 0 ? (
            <div className="ready">
              {touring ? (
                <>
                  <span className="eyebrow"><Icon name="sparkle" size={13} /> Guided class · about 2 minutes</span>
                  <h1>You are the teacher.<br />This is your student’s screen.</h1>
                  <p className="wiz-sub">You will say five short lines. Watch each one turn into {myLang.name}, key terms, a formula card and homework. Then you switch roles and ask a doubt.</p>
                  <p className="hint">The mic is only on when you want it: tap the mic button, double-press <kbd>I</kbd> to switch it on or off, or hold <kbd>I</kbd> while you talk.</p>
                  {mode === 'online' && <p className="hint">For this guide you speak into your microphone. In a real online class, choose “Share the class tab” in setup.</p>}
                </>
              ) : (
                <>
                  <h1>{source === 'tab' ? 'Share the tab your class is in' : 'Ready when your class is'}</h1>
                  <p className="wiz-sub">{source === 'tab' ? 'Press Start, pick the Meet, Zoom or YouTube tab, and switch on “Share tab audio”.' : `Press Start and talk, or keep this device near the teacher. Every sentence appears in ${myLang.name}.`}</p>
                </>
              )}
              <button className="startbtn" onClick={start}>
                <span className="orb"><span className="ring" /><span className="ring r2" /><Icon name={source === 'tab' ? 'laptop' : 'mic'} size={28} /></span>
                <span><b>{touring ? 'Start the guided class' : source === 'tab' ? 'Share class tab' : 'Start listening'}</b><small>{source === 'tab' ? 'Text appears every few seconds' : 'Allow the microphone when asked'}</small></span>
              </button>
              {!touring && mode === 'online' && (
                <div className="seg-ctl" role="group" aria-label="Audio source">
                  <button className={source === 'tab' ? 'on' : ''} onClick={() => setSource('tab')}><Icon name="laptop" size={14} /> Tab audio</button>
                  <button className={source === 'mic' ? 'on' : ''} onClick={() => setSource('mic')}><Icon name="mic" size={14} /> Microphone</button>
                </div>
              )}
              {source === 'mic' && !srSupported() && <p className="hint">This browser has no live recognition, so text will appear every few seconds via the AI. Chrome or Edge give instant text.</p>}
            </div>
          ) : (
            <>
              <div className="cols-head" style={{ '--n': targets.length }}>
                <span />
                <span>Teacher said · {speaker.label}</span>
                {targets.map((l) => <span key={l}>{targetOf(l).label}{targetOf(l).status === 'beta' ? <em className="beta">beta</em> : null}</span>)}
              </div>
              <div className="list" ref={listRef} onScroll={(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
                {segments.map((s) => <Row key={s.id} seg={s} targets={targets} audio={audio[s.id]} onLost={lost} onRetry={retry} onMark={toggleMark} flash={flash === s.id} onFind={findInBook} bookReady={bookReady} onDraw={drawFor} aiReady={ai !== false} />)}
                {!segments.length && <p className="empty-note">Start talking. Finished sentences appear here with their translation.</p>}
              </div>
              <div className={'interim' + (held ? ' paused' : '')} aria-live="off">
                <span className="live-dot" />
                {held ? <span>Mic off: nothing is being recorded. Tap <b>Mic</b>, double-press <kbd>I</kbd>, or hold <kbd>I</kbd> to talk.</span>
                  : interim ? <span lang="hi">{interim}<i className="caret" /></span>
                  : <span className="muted">{engine === 'whisper' ? (busy ? 'Transcribing the last few seconds…' : 'Listening. Text appears every few seconds.') : 'Listening… start speaking.'}</span>}
              </div>
            </>
          )}
        </section>

        <aside className="side">
          <div className="tabs" role="tablist">
            {tabs.map(([id, label, icon, n]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={'tab' + (tab === id ? ' on' : '')} data-tour={'tab-' + id} onClick={() => setTab(id)}>
                <Icon name={icon} size={14} /> {label}{n ? <span className="count">{n}</span> : null}
              </button>
            ))}
          </div>
          {tab === 'doubts' && <DoubtPanel live={phase === 'live'} held={held} onHold={hold} onResume={resume} doubts={doubts} onAsk={ask} rec={doubtRec} whisperLang={doubtWhisper} beforeVoice={beforeVoice} onJump={jump} lang={mine} canHold={phase !== 'ready'} guidedChip={step?.id === 'explore'} />}
          {tab === 'formulas' && <FormulaBoard formulas={formulas} segments={segments} lang={mine} onJump={jump} onAsk={(q) => ask(q)} />}
          {tab === 'terms' && <TermsPanel terms={terms} lang={mine} onOpen={() => setTermOpened(true)} />}
          {tab === 'important' && <ImportantPanel segments={segments} lang={mine} onJump={jump} onUnmark={toggleMark} />}
          {tab === 'book' && <><LookupList segments={segments} onJump={jump} /><BookPanel compact lang={mine} rec={doubtRec} whisperLang={doubtWhisper} beforeVoice={beforeVoice} onAsked={() => { if (phaseRef.current === 'live') hold(); setBookAsked((n) => n + 1); }} /></>}
        </aside>
      </div>

      {phase !== 'ready' && (
        <footer className="classbar">
          <button className={'btn mic-toggle' + (phase === 'live' ? ' on' : '')} onClick={phase === 'live' ? hold : resume} aria-pressed={phase === 'live'}>
            <span className="mt-dot" /><Icon name={phase === 'live' ? 'mic' : 'mute'} size={16} /> {phase === 'live' ? 'Mic on' : 'Mic off'}
          </button>
          <span className="kbd-hint">Double-press <kbd>I</kbd> · hold <kbd>I</kbd> to talk</span>
          <button className="btn" onClick={() => { const s = markLatest(); if (s) { setFlash(s.id); setTimeout(() => setFlash(null), 1500); } }} disabled={!segments.length}><span className="star">☆</span> Mark moment</button>
          <button className="btn book-btn" onClick={() => { setTab('book'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="book" size={15} /> Ask the book</button>
          <button className="btn ask-btn" onClick={() => { setTab('doubts'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="mic" size={15} /> Ask a doubt</button>
          <button className={'btn end' + (step?.id === 'explore' ? ' attention' : '')} onClick={endClass}><Icon name="check" size={15} /> End class</button>
        </footer>
      )}
    </div>
  );
}

function successTitle(id) {
  return { hello: 'Your student understood you', topic: 'Topic saved as key terms', formula: 'Formula pinned', homework: 'Homework caught', doubt: 'Doubt answered from your class' }[id];
}
function successText(id, { segments, all, mine, myLang, formulas }) {
  const last = [...segments].reverse().find((s) => s.status === 'done' || s.status === 'nokey');
  if (id === 'hello') return last?.notes?.[mine] ? `What you said became ${myLang.name}: “${last.notes[mine]}” Hindi and English words in your sentence are coloured differently.` : 'Your words appear live. (Translation needs the AI key.)';
  if (id === 'topic') { const t = last?.terms || []; return t.length ? `“${t.join('”, “')}” is now in Key terms (right). Tap a term to see its meaning in ${myLang.name}.` : 'Subject words you say collect in Key terms (right). Tap one for its meaning.'; }
  if (id === 'formula') { const f = formulas[0]; return f ? `${f.expr} is on the Formula board with what each symbol means and its unit. Every later example of it gets linked there too.` : 'The formula is on the Formula board.'; }
  if (id === 'homework') { const n = all.find((s) => s.notice && s.notice.type !== 'important'); return n ? `Caught automatically: “${n.notice.text}” Homework, tests, deadlines and anything “important for the exam” collect under Important, so nothing said once is missed.` : 'Homework collects under Important.'; }
  if (id === 'doubt') return 'The answer comes from what you just taught, with the time it was said. Doubts that were never taught get a clearly labelled general explanation.';
  return '';
}
