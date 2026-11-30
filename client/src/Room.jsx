import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { LiveCapture, Clock, srSupported, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf, TARGETS, SPEAKERS } from './langs.js';
import { Row } from './ui.jsx';
import { DoubtPanel, FormulaBoard, ImportantPanel } from './panels.jsx';
import MyDoubts from './MyDoubts.jsx';
import AgentPopup from './AgentPopup.jsx';
import SyllabusTab from './syllabus/SyllabusTab.jsx';
import { getPlan, setPlan as storePlan, planScope, samePlan } from './plan/planStore.js';
import { loadSession, saveSession, touchClock, clearSession, rememberRoom } from './room/roomSession.js';
import { parseCrewCommand, resolveCrewCommand, agentName } from './voice/crewCommand.js';
import { getClassCode, setClassCode, setLang, normCode, sendDoubt, retractDoubt, watchRoom, doubtId } from './room/roomSync.js';
import { useOpenPage } from './SourceViewer.jsx';
import { formulaBoard, detectFormula, detectNotice } from './formula.js';
import { saveLesson } from './lessons.js';
import LessonReview from './LessonReview.jsx';
import BookPanel from './BookPanel.jsx';
import { LookupList } from './BookFollow.jsx';
import { setUiLang, useT } from './i18n.jsx';
import BookShelf from './BookShelf.jsx';
import BookMenu from './BookMenu.jsx';
import { streamCrew, reduceCrew } from './crew/streamCrew.js';
import { LINE_AGENTS } from './crew/AgentCard.jsx';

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
  hinglish: { teach: 'आज हम Newton’s law of motion पढ़ेंगे, F equals m into a.', problem: 'Question: 200 N horizontal force से wooden cabinet constant velocity से खिंचता है। Friction force क्या होगा?', homework: 'Chapter 3 exercise का question 10 homework है।', ask: 'Who wrote Julius Caesar?' },
  en: { teach: 'Today we learn Newton’s law of motion, F equals m into a.', problem: 'Using a horizontal force of 200 N, we pull a wooden cabinet at constant velocity. What is the friction force?', homework: 'Question 10 of the chapter 3 exercise is homework.', ask: 'Who wrote Julius Caesar?' },
  hi: { teach: 'आज हम Newton’s law of motion पढ़ेंगे, F equals m into a.', problem: 'प्रश्न: 200 N horizontal force से wooden cabinet constant velocity से खिंचता है। Friction force क्या होगा?', homework: 'अध्याय 3 के अभ्यास का प्रश्न 10 गृहकार्य है।', ask: 'Who wrote Julius Caesar?' },
};
/* The guided demo: five stages, each one product capability. A stage is complete when ALL its checks are ticked. */
const STAGES = [
  { id: 'teach', title: '1 · Teach from the book', say: 'teach', tab: 'formulas' },
  { id: 'problem', title: '2 · One problem, three agents', say: 'problem', tab: 'doubts' },
  { id: 'homework', title: '3 · Homework, page and doubt', say: 'homework', tab: 'flagged' },
  { id: 'ask', title: '4 · Beyond the book', say: 'ask', tab: 'doubts' },
  { id: 'coverage', title: '5 · Syllabus coverage', hint: 'Open the Syllabus tab and tap Check coverage: it shows what the class covered, and what to catch up on.', tab: 'syllabus' },
  { id: 'revise', title: '6 · Wrap up' },
];
const drawn = (s) => s.diagram && s.diagram !== 'loading' && s.diagram.type && s.diagram.type !== 'none';
const isHw = (s) => s.crew?.homework || (s.notice && s.notice.type !== 'important');
const stageChecks = (id, { segments, base, doubts, webUsed, coverage, tab, bookOpened }) => {
  const fresh = segments.slice(base);
  const said = fresh.some((s) => s.status === 'done' || s.status === 'nokey');
  const booked = fresh.some((s) => s.crew && s.crew !== 'loading' && s.crew.book);
  const hwSeg = fresh.find((s) => s.crew?.homework);
  if (id === 'teach') return [
    { label: 'Say it', done: said },
    { label: 'Formula pinned', done: fresh.some((s) => s.formula) },
    { label: 'Book Agent', done: booked },
    { label: 'See page', done: bookOpened && booked },
  ];
  if (id === 'problem') return [
    { label: 'Say it', done: said },
    { label: 'Book Agent', done: booked },
    { label: 'Visual Agent', done: fresh.some(drawn) },
    { label: 'Language Agent', done: fresh.some((s) => s.simpler && s.simpler !== '…') },
  ];
  if (id === 'homework') return [
    { label: 'Say it', done: said },
    { label: 'In Notes', done: fresh.some((s) => s.notice && s.notice.type !== 'important') || !!hwSeg },
    { label: 'Book Agent: page', done: !!hwSeg },
    { label: '⚑ Doubt + page', done: fresh.some((s) => s.flag && s.flag.page) },
  ];
  if (id === 'ask') return [
    { label: 'Ask Julius Caesar', done: doubts.some((d) => d.crew?.final && /julius/i.test(d.q)) },
    { label: 'Search the web', done: webUsed },
  ];
  if (id === 'coverage') return [
    { label: 'Open Syllabus', done: tab === 'syllabus' || !!coverage },
    { label: 'Check coverage', done: !!coverage },
  ];
  return [];
};

export default function Room({ query, nav }) {
  const mode = 'offline'; // one kind of class: the teacher's voice, heard by the microphone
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
  // what the student says to the app (questions, "Book Agent, run on message 3") is recognised in the language they chose, never the teacher's
  const doubtRec = mine === 'hi' ? 'hi-IN' : myLang.rec || 'en-IN';
  const doubtWhisper = doubtRec === 'en-IN' ? 'en' : doubtRec === 'hi-IN' ? 'hi' : '';
  const phrases = PHRASES[speaker.code] || PHRASES.en;

  const [ai, setAi] = useState(null);
  const sessKey = JSON.stringify(query);
  const restored = useRef(loadSession(sessKey)).current; // coming back from the Teacher view: the class is exactly as you left it
  const [phase, setPhase] = useState(restored?.segments?.length ? 'paused' : 'ready'); // ready | live | paused | ended
  const [source, setSource] = useState(touring ? 'mic' : query.src === 'mic' || query.src === 'tab' ? query.src : mode === 'online' ? 'tab' : 'mic');
  const [segments, setSegments] = useState(restored?.segments || []);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState(null);
  const [soft, setSoft] = useState(null);
  const [busy, setBusy] = useState(0);
  const [engine, setEngine] = useState(null);
  const [muted, setMuted] = useState(false);
  const [flash, setFlash] = useState(null);
  const [doubts, setDoubts] = useState(restored?.doubts || []);
  const [tab, setTab] = useState(restored?.tab || 'doubts');
  const [lesson, setLesson] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [audio, setAudio] = useState(restored?.audio || {});
  const [tour, setTour] = useState(restored ? restored.tour ?? null : touring ? { i: 0, base: 0, ok: false } : null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [webUsed, setWebUsed] = useState(!!restored?.webUsed);
  const [plan, setPlanState] = useState(() => getPlan()); // today's topics, chosen by the teacher
  const [coverage, setCoverage] = useState(restored?.coverage || null);
  const [checking, setChecking] = useState(false);
  const planRef = useRef(plan);
  planRef.current = plan;
  const scope = planScope(plan);
  const [toast, setToast] = useState(null); // { msg, kind } feedback for voice / crew commands
  const [popup, setPopup] = useState(null); // { agents } : "Book Agent, do this" -> which message?
  const [classCode, setCode] = useState(() => getClassCode());
  const [roomLink, setRoomLink] = useState('');
  const resumeAfterVoice = useRef(false);
  const toastTimer = useRef(null);
  const syncTimers = useRef({});
  const showToast = (msg, kind = 'ok', undo) => { setToast({ msg, kind, undo }); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(null), undo ? 7000 : 4200); };
  const [gpos, setGpos] = useState(() => { try { return JSON.parse(localStorage.getItem('eduflow.guide.pos') || 'null'); } catch { return null; } });
  const drag = useRef(null);
  const pv = useOpenPage();
  useEffect(() => { const f = () => setWebUsed(true); window.addEventListener('eduflow-web-searched', f); return () => window.removeEventListener('eduflow-web-searched', f); }, []);
  const [langOpen, setLangOpen] = useState(false);
  const [bookAsked, setBookAsked] = useState(0);
  const [bookReady, setBookReady] = useState(false);
  const [armed, setArmed] = useState(null); // the agent the student picked on the right; the next message tapped on the left runs it
  const [bookOpened, setBookOpened] = useState(!!restored?.bookOpened);
  const t = useT(); // subscribes the room (and everything under it) to translation updates
  useEffect(() => { setUiLang(mine); setLang(mine); return () => setUiLang('en'); }, [mine]); // the whole screen, and the Teacher view, follow the student's language

  const clock = useRef(null);
  if (!clock.current) { clock.current = new Clock(); if (restored?.clock) clock.current.acc = restored.clock * 1000; }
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
  const lessonId = useRef(restored?.lessonId || 'l' + Date.now().toString(36));

  useEffect(() => {
    get('/api/status').then((d) => { aiRef.current = d.ai.configured; setAi(d.ai.configured); }).catch(() => setAi(false));
    return () => { cap.current?.stop(); stopSpeaking(); abortListening(); };
  }, []);
  // the moment someone starts speaking, glide the transcript down to the newest line
  const wasSpeaking = useRef(false);
  useEffect(() => {
    const speaking = !!interim;
    if (speaking && !wasSpeaking.current) { nearBottom.current = true; const el = listRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }
    wasSpeaking.current = speaking;
  }, [interim]);
  // scroll only when a sentence is finished (the live line sits below the list, so words never move the list)
  useEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [segments.length]);

  useEffect(() => { rememberRoom(window.location.hash); }, []); // so the Teacher view can always send you back here
  // remember the class so leaving (Teacher view, another page) and coming back loses nothing
  useEffect(() => {
    if (phase === 'ended') { clearSession(sessKey); return; }
    saveSession(sessKey, { segments, doubts, tab, tour, audio, webUsed, bookOpened, coverage, lessonId: lessonId.current, clock: clock.current.now(), hash: window.location.hash });
  }, [segments, doubts, tab, tour, audio, webUsed, bookOpened, coverage, phase]);
  useEffect(() => () => touchClock(sessKey, clock.current.now()), []);
  // sentences that were still being translated when the student left are translated now
  useEffect(() => {
    const todo = (restored?.segments || []).filter((s) => s.status === 'pending');
    if (todo.length) { todo.forEach((s) => queue.current.push({ id: s.id, text: s.text, to: targetsRef.current })); flush(); }
  }, []);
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
  // The crew on ONE teacher line, only when the student asks (agent picked on the right, or "Call crew" under the message).
  //   (the Book Agent also finds a homework question's page)
  function crewLine(seg) {
    patch(seg.id, { crew: 'loading' });
    post('/api/crew/line', { text: seg.text, formula: seg.formula || undefined, scope })
      .then((r) => patch(seg.id, (s) => {
        const pg = r.homework ? (r.homework.questionPage || r.homework.exercisePage) : r.book ? (r.book.printedPage || r.book.page) : '';
        return {
          crew: r,
          book: r.book ? { match: true, ...r.book } : { match: false },
          ...(r.homework && !s.notice ? { notice: { type: 'homework', text: String(seg.text).slice(0, 160) } } : {}),
          // a doubt gets its book page filled in by the Book Agent
          ...(s.flag && !s.flag.page && pg ? { flag: { ...s.flag, page: String(pg) } } : {}),
        };
      }))
      .catch(() => patch(seg.id, { crew: { error: true }, book: { match: false } }));
  }
  // Class Agent on one message: what the class said around it (the transcript only, never outside knowledge)
  function classLine(seg) {
    patch(seg.id, { classCtx: 'loading' });
    post('/api/ask', { question: `Explain what the teacher meant by this line, using only the class: "${String(seg.text).slice(0, 200)}"`, lang: mine, segments: compact(segsRef.current), nowT: seg.t + 1, general: false })
      .then((a) => patch(seg.id, { classCtx: { text: a.text || '', citations: a.citations || [] } }))
      .catch(() => patch(seg.id, { classCtx: { text: t('Could not reach the class agent. Try again.'), citations: [] } }));
  }
  // ---- send a saved doubt to the teacher's class code (anonymous, only when the student presses Send) ----
  async function sendToTeacher(seg) {
    if (normCode(classCode).length < 3) return;
    try { await sendDoubt(classCode, lessonId.current, seg, mine); patch(seg.id, (x) => ({ flag: { ...x.flag, sent: true, resolved: false } })); }
    catch { showToast('Could not reach the teacher view. Check the code and try again.', 'warn'); }
  }
  const resync = (id) => { // a sent doubt follows the student's edits to the note or page
    clearTimeout(syncTimers.current[id]);
    syncTimers.current[id] = setTimeout(() => { const sg = segsRef.current.find((x) => x.id === id); if (sg?.flag?.sent && normCode(classCode).length >= 3) sendDoubt(classCode, lessonId.current, sg, mine).catch(() => {}); }, 700);
  };
  // teacher marks a doubt as re-explained -> it shows on the student's card
  useEffect(() => {
    if (normCode(classCode).length < 3) { setRoomLink(''); return undefined; }
    return watchRoom(classCode, (snap) => {
      if (snap.plan && !samePlan(snap.plan, planRef.current)) { storePlan(snap.plan); setPlanState(snap.plan); } // the teacher chose today's topics
      const done = new Set(snap.resolvedIds || []);
      setSegments((ss) => ss.map((x) => (x.flag?.sent && !x.flag.resolved && done.has(doubtId(lessonId.current, x)) ? { ...x, flag: { ...x.flag, resolved: true } } : x)));
    }, setRoomLink);
  }, [classCode]);
  // delete one message (and everything attached to it); Undo puts it back where it was
  function deleteSeg(seg) {
    const gone = segsRef.current.find((x) => x.id === seg.id);
    if (!gone) return;
    queue.current = queue.current.filter((q) => q.id !== seg.id); // a pending translation is dropped too
    if (gone.flag?.sent) retractDoubt(classCode, lessonId.current, gone).catch(() => {}); // it also leaves the teacher's view
    setSegments((ss) => ss.filter((x) => x.id !== seg.id));
    setCoverage(null); // coverage counted this line: check again
    showToast(t('Message deleted'), 'ok', () => { setSegments((ss) => (ss.some((x) => x.id === gone.id) ? ss : [...ss, gone].sort((a, b) => a.t - b.t))); setToast(null); });
  }
  const toggleFlag = (seg) => { if (seg.flag?.sent) retractDoubt(classCode, lessonId.current, seg).catch(() => {}); patch(seg.id, seg.flag ? { flag: null } : { flag: { note: '', page: String(seg.crew?.homework?.questionPage || seg.crew?.homework?.exercisePage || seg.crew?.book?.printedPage || ''), at: Date.now() } }); if (!seg.flag) setTab('flagged'); };
  function runAgent(seg, id) {
    if (id === 'book') crewLine(seg);
    else if (id === 'class') classLine(seg);
    else if (id === 'language') lost(seg);
    else if (id === 'visual') drawFor(seg);
  }
  const pickAgent = (seg) => armed && runAgent(seg, armed);

  /* ---------- guided class: detect when each step has been done ---------- */
  const step = tour ? STAGES[tour.i] : null;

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
  const checks = step ? stageChecks(step.id, { segments, base: tour.base, doubts, webUsed, coverage, tab, bookOpened }) : [];
  useEffect(() => {
    if (!tour || tour.ok || !step || !checks.length || !checks.every((c) => c.done)) return;
    setTour((t) => ({ ...t, ok: true }));
    setTyping(false);
    if (step.tab) setTab(step.tab);
  }, [checks.map((c) => c.done).join(), tour?.i]);
  // the mic goes off as soon as the teacher's line has been heard, so nothing else is recorded
  useEffect(() => { if (step?.say && checks[0]?.done && phaseRef.current === 'live') hold(); }, [checks[0]?.done, tour?.i]);
  // pulse the next thing to click: Call crew on the newest message, then the agent / button this stage wants
  useEffect(() => {
    if (!step) return undefined;
    const c = checks.map((x) => x.done);
    const agentFor = { teach: [null, 'book'], problem: [null, 'book', 'visual', 'language'], homework: [null, null, 'book'] }[step.id];
    const agent = agentFor && c[0] ? agentFor[c.findIndex((d, i) => i > 0 && !d)] || null : null;
    const last = (sel) => { const all = document.querySelectorAll(sel); return all[all.length - 1]; };
    const tick = () => {
      document.querySelectorAll('.tour-focus').forEach((n) => n.classList.remove('tour-focus'));
      let el = null;
      if (step.id === 'teach' && c[2] && !c[3]) el = last('.lb-open[data-tour=see-page]');
      else if (step.id === 'homework' && c[2] && !c[3]) el = tab === 'flagged' ? document.querySelector('.md-card .md-find') : last('#seg-' + (segments.find((x) => x.crew?.homework)?.id) + ' .doubt-btn');
      else if (step.id === 'ask' && c[0] && !c[1]) el = last('.consent .btn.primary');
      else if (step.id === 'coverage') el = !c[0] ? document.querySelector('.tab[data-tour=tab-syllabus]') : !c[1] ? document.querySelector('.cov-check') : null;
      else if (agent) el = document.querySelector('.ca-menu') ? last(`.ca-menu .ca-chip[data-agent=${agent}]`) : last('.crew-btn[data-tour=call-crew]');
      el?.classList.add('tour-focus');
    };
    tick();
    const tm = setInterval(tick, 400);
    return () => { clearInterval(tm); document.querySelectorAll('.tour-focus').forEach((n) => n.classList.remove('tour-focus')); };
  }, [step?.id, checks.map((c) => c.done).join(), segments.length, tab]);
  const nextStep = () => {
    setTyping(false);
    setTour((t) => {
      if (STAGES[t.i + 1]?.id === 'ask') setTab('doubts'); // the student step happens in the Crew tab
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
    if (phaseRef.current === 'live') { resumeAfterVoice.current = true; hold(); await sleep(450); } // free the microphone from the class first
    stopSpeaking();
  }
  function markLatest() {
    const last = [...segsRef.current].reverse().find(Boolean);
    if (last) patch(last.id, { marked: true });
    return last;
  }
  // ---- "crew flow": "Book Agent, run on message 3" / "Visual agent, do this" -> which message? ----
  function runOnMessage(agent, index) {
    const seg = segsRef.current[index - 1];
    if (!seg) return `There is no message ${index}.`;
    if (seg.status === 'pending' || (agent === 'language' && seg.status !== 'done')) return `Message ${index} is still being translated. Try again in a moment.`;
    if (String(seg.text || '').trim().length < 8) return `Message ${index} is too short for the ${agentName(agent)}.`;
    if (seg.crew === 'loading' && agent === 'book') return null; // already running
    runAgent(seg, agent);
    jump(seg.id);
    return null;
  }
  function finishVoice() { if (resumeAfterVoice.current && phaseRef.current === 'paused') resume(); resumeAfterVoice.current = false; }
  function crewCommand(cmd) {
    const r = resolveCrewCommand(cmd, segsRef.current.length);
    if (r.error) { showToast(r.error, 'warn'); finishVoice(); return; }
    if (r.popup) { setPopup({ agents: r.popup }); return; }
    const errs = r.runs.map((x) => runOnMessage(x.agent, x.index)).filter(Boolean);
    if (errs.length) showToast(errs[0], 'warn');
    else showToast(r.runs.map((x) => `${agentName(x.agent)} → #${x.index}`).join(' · '));
    finishVoice();
  }
  function popupPick(index) {
    const agents = popup?.agents || [];
    setPopup(null);
    const errs = agents.map((a) => runOnMessage(a, index)).filter(Boolean);
    if (errs.length) showToast(errs[0], 'warn'); else showToast(agents.map((a) => `${agentName(a)} → #${index}`).join(' · '));
    finishVoice();
  }
  async function ask(q) {
    // "Conductor, who wrote Julius Caesar?" shows the planner; otherwise the Conductor works silently
    const cm = String(q).match(/^\s*(?:the\s+)?(?:conductor|कंडक्टर|कण्डक्टर)\b[\s,:।-]*(?:run\s*)?/i);
    const showConductor = !!cm;
    if (cm) q = q.slice(cm[0].length).trim() || q;
    const vc = parseCrewCommand(q);
    if (vc) { crewCommand(vc); return; }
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
    setDoubts((d) => [...d, { id, q, phase: 'processing', crew: { guard: null, plan: null, agents: {}, showConductor } }]);
    // the crew: Conductor + Class / Book / Visual / Language agents, streamed live
    try {
      const fin = await streamCrew({ question: q, lang: mine, segments: compact(segsRef.current), scope }, (e) => {
        if (e.type !== 'final') setDoubts((d) => d.map((x) => (x.id === id ? { ...x, crew: reduceCrew(x.crew, e) } : x)));
      });
      setDoubts((d) => d.map((x) => (x.id === id ? { ...x, phase: 'done', answer: { found: !!fin.found, via: 'crew', text: fin.answer?.text || fin.message || '' }, crew: { ...x.crew, final: fin } } : x)));
      return;
    } catch { /* fall back to the single-agent answer below */ }
    let a;
    try { a = await post('/api/ask', { question: q, lang: mine, segments: compact(segsRef.current), lessonId: lessonId.current, general: true }); }
    catch { a = { found: false, text: 'Could not reach the server. Please try again.' }; }
    setDoubts((d) => d.map((x) => (x.id === id ? { ...x, phase: 'done', crew: undefined, answer: a } : x)));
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
  // Which sections of the book did the class cover? Every teacher line is matched to a section (embedding search only).
  async function checkCoverage(quiet) {
    const lines = segsRef.current.filter((x) => (x.status === 'done' || x.status === 'nokey') && String(x.text || '').length >= 15).map((x) => ({ id: x.id, t: x.t, text: x.text }));
    if (!lines.length) return null;
    if (!quiet) setChecking(true);
    try {
      const c = await post('/api/coverage', { lines, plan: plan ? { chapter: plan.chapter, sections: plan.sections } : null });
      setCoverage(c);
      if (normCode(classCode).length >= 3) post('/api/room/coverage', { room: normCode(classCode), coverage: { sections: c.sections, summary: c.summary } }).catch(() => {});
      return c;
    } catch { if (!quiet) showToast('Could not check coverage right now. Try again.', 'warn'); return null; }
    finally { if (!quiet) setChecking(false); }
  }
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
    const cov = plan ? await checkCoverage(true) : null;
    try { recap = await post('/api/recap', { segments: segs, to: targetsRef.current }); } catch {}
    const l = {
      id: lessonId.current, course: touring ? 'Guided class' : 'My classes', title: recap?.title || 'Class',
      date: new Date().toISOString().slice(0, 10), mode, from: speakerRef.current.code, to: targetsRef.current, segments: segs.map((x) => { const g = segsRef.current.find((y) => y.id === x.id)?.diagram; return g && g.type && g.type !== 'none' ? { ...x, diagram: g } : x; }).map((x) => { const fl = segsRef.current.find((y) => y.id === x.id)?.flag; return fl ? { ...x, flag: fl } : x; }), recap, quiz: null,
      doubts: doubts.filter((d) => d.phase === 'done' && d.answer?.via !== 'command').map((d) => ({ q: d.q, answer: { text: d.answer.text, found: d.answer.found, general: d.answer.general, citations: d.answer.citations || [] } })),
    };
    if (cov && plan) l.coverage = { plan: { chapter: plan.chapter, chapterTitle: plan.chapterTitle, sections: plan.sections }, ...cov };
    saveLesson(l);
    setLesson(l);
    setFinishing(false);
  }

  /* ---------------- render ---------------- */
  if (phase === 'ended') {
    if (finishing) return <div className="center-page"><div className="dots big" aria-hidden><i /><i /><i /></div><h2>{t("Saving your class and preparing your revision kit…")}</h2></div>;
    if (!lesson) return <div className="center-page"><h2>{t("Nothing was captured in this class.")}</h2><button className="btn primary" onClick={() => nav('/setup')}>{t("Start again")}</button></div>;
    return <LessonReview lesson={lesson} audio={audio} nav={nav} justEnded tour={!!tour} />;
  }

  const formulas = formulaBoard(segments);
  const terms = [...new Set(segments.flatMap((s) => s.terms || []))];
  const importantCount = segments.filter((s) => s.notice || s.marked).length;
  const held = phase === 'paused';
  const statusText = t(phase === 'ready' ? 'Not started' : held ? 'Mic off' : engine === 'whisper' && busy ? 'Mic on · transcribing' : 'Mic on · listening');
  const tabs = [
    ['doubts', 'Crew', 'users', doubts.length],
    ['book', 'Book', 'book', segments.filter((x) => x.book?.match).length + bookAsked],
    ['formulas', 'Formulas', 'sparkle', formulas.length],
    ['flagged', 'Doubts', 'hand', segments.filter((x) => x.flag).length],
    ['important', 'Notes', 'check', importantCount],
    ['syllabus', 'Syllabus', 'columns', coverage?.summary ? coverage.summary.covered : 0],
  ];
  const explore = [
    { label: 'Tap “Ask crew” on any line', done: segments.some((s) => s.crew && s.crew !== 'loading') },
    { label: 'Tap “I’m lost” for a simpler explanation', done: segments.some((s) => s.simpler) },
    { label: 'Open the Book tab and ask your textbook', done: bookAsked > 0 },
    { label: 'Star a line with ☆ Mark', done: segments.some((s) => s.marked && !s.autoMarked) },
  ];

  return (
    <div className="room">
      <header className="room-head">
        <button className="icon-btn" onClick={() => nav('/')} aria-label={t("Back")}><Icon name="back" size={18} /></button>
        <div className="rh-title">
          <b>{touring ? t('Guided class') : t('Class')}</b>
          <span>{speaker.label} <Icon name="arrow" size={12} /> {targets.map((l) => targetOf(l).label).join(' · ')}</span>
        </div>
        <BookMenu />
        {plan && <button className={'plan-chip' + (tab === 'syllabus' ? ' on' : '')} onClick={() => setTab('syllabus')} title={t('Today’s topics: open the syllabus')}><small>{t('Today')}</small><b>{t('Ch {n}', { n: plan.chapter })}{plan.sections.length ? ' · ' + plan.sections.map((s) => s.num).join(', ') : ''}</b></button>}
        <div className="langpick">
          <button className={'btn sm' + (langOpen ? ' on' : '')} onClick={() => setLangOpen((v) => !v)} aria-expanded={langOpen}><Icon name="globe" size={15} /> {t("Languages")}</button>
          {langOpen && (
            <div className="lp-pop" role="dialog" aria-label={t("Change languages")}>
              <label>Teacher speaks
                <select value={speakerCode} onChange={(e) => changeSpeaker(e.target.value)}>{SPEAKERS.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select>
              </label>
              <label>I want it in
                <select value={mine} onChange={(e) => changeTarget(e.target.value)}>{TARGETS.filter((t) => t.status === 'ready' || ai !== false).map((t) => <option key={t.code} value={t.code}>{t.label} · {t.name}{t.status === 'beta' ? ' (beta)' : ''}</option>)}</select>
              </label>
              <p className="hint">{t("Changes apply right away. Recent sentences are translated again into your new language.")}</p>
              <button className="btn primary sm" onClick={() => setLangOpen(false)}>{t("Done")}</button>
            </div>
          )}
        </div>
        {(error || phase === 'live') && <div className={'pill st-' + (error ? 'error' : phase)} role="status" aria-live="polite">
          <span className="dot" />
          {phase === 'live' && <span className="lvl" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 4 + Math.min(14, level * 120 * (1 + i * 0.4)) }} />)}</span>}
          {error ? t('Microphone unavailable') : statusText}
        </div>}
      </header>

      {error && (
        <div className="banner error" role="alert">
          {t(ERR[error] || 'Something went wrong with the audio.')}{touring ? ' ' + t('You can still follow the guide by typing each sentence.') : ''}
          <div className="row">
            {!['KEY_NOT_SET', 'NO_SR', 'SR_SILENT'].includes(error) && <button className="btn sm" onClick={start}>{t("Try again")}</button>}
            {mode === 'online' && source === 'tab' && srSupported() && <button className="btn sm" onClick={() => { setSource('mic'); setError(null); }}>{t("Use microphone instead")}</button>}
          </div>
        </div>
      )}
      {soft && <div className="banner soft">{t(soft)}</div>}
      {ai === false && <div className="banner soft">{t("The AI key is not set on this server, so you will see live text but not translations, formulas or AI answers.")}</div>}

      <div className="room-body">
        <section className={'stage-col' + (tour ? ' tour-on' : '')} data-tour="transcript">
          {tour && phase !== 'ready' && step && (
            <aside className={'guide mini' + (tour.ok ? ' ok' : '')} aria-label={t('Guided demo')} style={gpos ? { left: gpos.x, top: gpos.y, right: 'auto', bottom: 'auto' } : undefined}>
              <div className="gm-top" title={t('Drag to move')}
                onPointerDown={(e) => { const r = e.currentTarget.parentElement.getBoundingClientRect(); drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height }; e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const d = drag.current; if (!d) return; setGpos({ x: Math.max(4, Math.min(window.innerWidth - d.w - 4, e.clientX - d.dx)), y: Math.max(4, Math.min(window.innerHeight - d.h - 4, e.clientY - d.dy)) }); }}
                onPointerUp={() => { drag.current = null; try { localStorage.setItem('eduflow.guide.pos', JSON.stringify(gpos)); } catch {} }}>
                <span className="gm-grip" aria-hidden>⋮⋮</span><b>{t('Stage {i}/{n}', { i: tour.i + 1, n: STAGES.length })} · {t(step.title)}</b>
              </div>
              {step.id === 'revise' ? (
                <button className="btn primary sm" onClick={endClass}><Icon name="check" size={14} /> {t('End class')}</button>
              ) : (
                <>
                  {!tour.ok && (step.id === 'coverage' ? <p className="gm-say">{t(step.hint)}</p> : <p className="gm-say" lang="hi">“{step.say ? phrases[step.say] : phrases.ask}”</p>)}
                  {!tour.ok && step.say && !checks[0].done && (
                    typing ? (
                      <form className="g-type" onSubmit={(e) => { e.preventDefault(); sayTyped(typed); setTyped(''); }}>
                        <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t('Type the sentence')} autoFocus />
                        <button className="btn primary sm" type="submit">{t('Send')}</button>
                      </form>
                    ) : (
                      <div className="gm-act">
                        {held ? <button className="btn g-mic" onClick={resume}><Icon name="mic" size={14} /> {t('Speak')}</button> : <span className="gm-hear"><span className="live-dot" /> {interim ? `“${interim}”` : t('Listening…')}</span>}
                        <button className="link" onClick={() => { setTyping(true); setTyped(phrases[step.say]); }}>{t('Type it')}</button>
                      </div>
                    )
                  )}
                  {!tour.ok && step.id === 'ask' && !checks[0].done && null}
                  <div className="gm-checks">{checks.map((x) => <span key={x.label} className={'gm-chk' + (x.done ? ' done' : '')}>{x.done ? <Icon name="check" size={11} /> : <i />}{t(x.label)}</span>)}</div>
                  {tour.ok && <div className="gm-next"><span>{successText(step.id, { segments, formulas, doubts, coverage, t })}</span><button className="btn primary sm" onClick={nextStep}>{t('Next')} <Icon name="arrow" size={13} /></button></div>}
                </>
              )}
              <div className="gm-foot">{step.id !== 'revise' && <button className="link" onClick={nextStep}>{t('Skip stage')}</button>}<button className="link" onClick={endTour}>{t('End guide')}</button></div>
            </aside>
          )}

          {phase === 'ready' && segments.length === 0 ? (
            <div className="ready">
              {touring ? (
                <>
                  <span className="eyebrow"><Icon name="sparkle" size={13} /> {t("Guided demo · about 3 minutes")}</span>
                  <h1>{t("You are the teacher.")}<br />{t("This is your student’s screen.")}</h1>
                  <p className="wiz-sub">Five short stages. Speak like a teacher and watch the crew follow along: it finds each line in the textbook, checks the formula, catches homework with its page number, then answers your doubt, in {myLang.name}.</p>
                  <p className="hint">{t("The mic is only on when you want it: tap the mic button, double-press")} <kbd>I</kbd> {t("to switch it on or off, or hold")} <kbd>I</kbd> {t("while you talk.")}</p>
                  {mode === 'online' && <p className="hint">{t("For this guide you speak into your microphone. In a real online class, choose “Share the class tab” in setup.")}</p>}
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
                <div className="seg-ctl" role="group" aria-label={t("Audio source")}>
                  <button className={source === 'tab' ? 'on' : ''} onClick={() => setSource('tab')}><Icon name="laptop" size={14} /> {t("Tab audio")}</button>
                  <button className={source === 'mic' ? 'on' : ''} onClick={() => setSource('mic')}><Icon name="mic" size={14} /> {t("Microphone")}</button>
                </div>
              )}
              {source === 'mic' && !srSupported() && <p className="hint">{t("This browser has no live recognition, so text will appear every few seconds via the AI. Chrome or Edge give instant text.")}</p>}
            </div>
          ) : (
            <>
              <div className="cols-head" style={{ '--n': targets.length }}>
                <span />
                <span>{t('Teacher said')} · {speaker.label}</span>
                {targets.map((l) => <span key={l}>{targetOf(l).label}{targetOf(l).status === 'beta' ? <em className="beta">{t("beta")}</em> : null}</span>)}
              </div>
              <div className="list" ref={listRef} onScroll={(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
                {segments.map((s, i) => <Row key={s.id} index={i + 1} seg={s} targets={targets} audio={audio[s.id]} onLost={lost} onRetry={retry} onMark={toggleMark} flash={flash === s.id} onFlag={toggleFlag} onDelete={deleteSeg} onJump={jump} onAgent={runAgent} onOpenBook={() => setBookOpened(true)} armed={armed ? LINE_AGENTS.find((a) => a.id === armed)?.name : null} onPick={pickAgent} bookReady={bookReady} onDraw={drawFor} aiReady={ai !== false} />)}
                {!segments.length && <p className="empty-note">{t("Start talking. Finished sentences appear here with their translation.")}</p>}
              </div>
              <div className={'interim' + (held ? ' paused' : '')} aria-live="off">
                <span className="live-dot" />
                {held ? <span>{t("Mic off: nothing is being recorded. Tap")} <b>{t("Mic")}</b>{t(", double-press")} <kbd>I</kbd>{t(", or hold")} <kbd>I</kbd> {t("to talk.")}</span>
                  : interim ? <span lang="hi">{interim}<i className="caret" /></span>
                  : <span className="muted">{engine === 'whisper' ? (busy ? 'Transcribing the last few seconds…' : 'Listening. Text appears every few seconds.') : 'Listening… start speaking.'}</span>}
              </div>
            </>
          )}
        </section>

        <aside className={'side' + (tour ? ' tour-on' : '')}>
          <div className="tabs" role="tablist">
            {tabs.map(([id, label, icon, n]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={'tab' + (tab === id ? ' on' : '')} data-tour={'tab-' + id} onClick={() => setTab(id)}>
                <Icon name={icon} size={14} /> {t(label)}{n ? <span className="count">{n}</span> : null}
              </button>
            ))}
          </div>
          {tab === 'doubts' && <DoubtPanel live={phase === 'live'} held={held} onHold={hold} onResume={resume} doubts={doubts} onAsk={ask} rec={doubtRec} whisperLang={doubtWhisper} beforeVoice={beforeVoice} onJump={jump} lang={mine} canHold={phase !== 'ready'} guidedChip={step?.id === 'explore'} armed={armed} onArm={(a) => setArmed((x) => (x === a ? null : a))} />}
          {tab === 'formulas' && <FormulaBoard formulas={formulas} segments={segments} lang={mine} onJump={jump} onAsk={(q) => ask(q)} />}
          {tab === 'syllabus' && <SyllabusTab plan={plan} coverage={coverage} onCheck={checkCoverage} checking={checking} hasLines={segments.some((x) => (x.status === 'done' || x.status === 'nokey') && String(x.text || '').length >= 15)} planHref={'#/plan?next=' + encodeURIComponent(window.location.hash.replace(/^#/, ''))} onJump={jump} />}
          {tab === 'flagged' && <MyDoubts segments={segments} lang={mine} onJump={jump} onNote={(id, note) => { patch(id, (x) => ({ flag: { ...x.flag, note } })); resync(id); }} onPage={(id, page) => { patch(id, (x) => ({ flag: { ...x.flag, page } })); resync(id); }} onFindPage={(sg) => crewLine(sg)} onRemove={(id) => { const sg = segsRef.current.find((x) => x.id === id); if (sg?.flag?.sent) retractDoubt(classCode, lessonId.current, sg).catch(() => {}); patch(id, { flag: null }); }} onOpenBook={(b) => pv.open(b)} code={classCode} onCode={(c) => { const n = normCode(c); setCode(n); setClassCode(n); }} onSend={sendToTeacher} link={roomLink} />}
          {tab === 'important' && <ImportantPanel segments={segments} lang={mine} onJump={jump} onUnmark={toggleMark} />}
          {tab === 'book' && <><BookShelf compact /><LookupList segments={segments} onJump={jump} /><BookPanel compact scope={scope} lang={mine} rec={doubtRec} whisperLang={doubtWhisper} beforeVoice={beforeVoice} onAsked={() => { if (phaseRef.current === 'live') hold(); setBookAsked((n) => n + 1); }} /></>}
        </aside>
      </div>

      {phase !== 'ready' && (
        <footer className="classbar">
          <button className={'btn mic-toggle' + (phase === 'live' ? ' on' : '')} onClick={phase === 'live' ? hold : resume} aria-pressed={phase === 'live'}>
            <span className="mt-dot" /><Icon name={phase === 'live' ? 'mic' : 'mute'} size={16} /> {phase === 'live' ? 'Mic on' : 'Mic off'}
          </button>
          <span className="kbd-hint">{t("Double-press")} <kbd>I</kbd> {t("· hold")} <kbd>I</kbd> {t("to talk")}</span>
          <button className="btn" onClick={() => { const s = markLatest(); if (s) { setFlash(s.id); setTimeout(() => setFlash(null), 1500); } }} disabled={!segments.length}><span className="star">☆</span> {t("Mark moment")}</button>
          <button className="btn book-btn" onClick={() => { setTab('book'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="book" size={15} /> {t("Ask the book")}</button>
          <button className="btn ask-btn" onClick={() => { setTab('doubts'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="mic" size={15} /> {t("Ask a doubt")}</button>
          <button className={'btn end' + (step?.id === 'explore' ? ' attention' : '')} onClick={endClass}><Icon name="check" size={15} /> {t("End class")}</button>
        </footer>
      )}
      {pv.modal}
      {popup && <AgentPopup agents={popup.agents} messages={segments.map((s, i) => ({ index: i + 1, t: s.t, text: s.text, status: s.status }))} onPick={popupPick} onClose={() => { setPopup(null); finishVoice(); }} />}
      {toast && <div className={'crew-toast ' + toast.kind} role="status">{toast.msg}{toast.undo && <button className="toast-undo" onClick={toast.undo}>{t('Undo')}</button>}</div>}
    </div>
  );
}

function successText(id, { segments, formulas, doubts, coverage, t }) {
  if (id === 'teach') { const b = segments.find((x) => x.crew?.book)?.crew.book; return b ? t('One message: translated, formula pinned, found in the book on p. {p}.', { p: b.printedPage || b.page }) : t('Done'); }
  if (id === 'problem') return t('The same question was found in the book, drawn, and explained simply.');
  if (id === 'homework') { const h = segments.find((x) => x.crew?.homework)?.crew.homework; return h ? t('Homework saved in Notes with its book page ({p}), and kept as a doubt.', { p: h.questionPage || h.exercisePage }) : t('Done'); }
  if (id === 'ask') return t('Not in the class or the book: you chose the web.');
  if (id === 'coverage') return coverage?.summary ? t('{c} covered · {m} not covered yet', { c: coverage.summary.covered, m: coverage.summary.missed }) : t('Done');
  return '';
}
