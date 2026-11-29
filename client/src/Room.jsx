import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { LiveCapture, Clock, srSupported, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf, TARGETS } from './langs.js';
import { Row } from './ui.jsx';
import { DoubtPanel, FormulaBoard, TermsPanel, MarksPanel, Checklist } from './panels.jsx';
import { formulaBoard, detectFormula } from './formula.js';
import { saveLesson } from './lessons.js';
import Coach from './Coach.jsx';
import LessonReview from './LessonReview.jsx';

const ERR = {
  MIC_DENIED: 'Microphone access is blocked. Allow the microphone for this site (the icon at the left of the address bar), then press Try again.',
  NO_MIC: 'No microphone was found on this device.',
  CAPTURE_FAILED: 'Could not start capturing audio.',
  NO_TAB_AUDIO: 'No audio was shared. Choose the tab your class is playing in and switch on “Share tab audio”.',
  TAB_ENDED: 'The shared tab stopped sharing audio.',
  KEY_NOT_SET: 'Listening to a browser tab needs the AI key, which is not set on this server. Use the microphone instead, or play the sample class.',
  LANG_UNSUPPORTED: 'This browser cannot recognise that language. Please use Chrome.',
  NO_SR: 'This browser has no live speech recognition and the AI key is not set. Please open this page in Chrome or Edge, or play the sample class.',
  SR_SILENT: 'This browser’s speech recognition is not responding (this happens in Brave and some Chromium browsers). Please open this page in Chrome or Edge, or play the sample class.',
};
const SOFT = {
  SR_NETWORK: 'Speech recognition lost its connection for a moment. Still listening…',
  STT_FAILED: 'The speech service had a hiccup. Still listening…',
  SR_FALLBACK: 'This browser’s live recognition wasn’t responding, so we switched to AI transcription. Text now appears every few seconds.',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const command = (q) => {
  const s = q.toLowerCase().trim();
  if (/^(please )?(mark this|mark it|important|ये important|यह important)/.test(s)) return 'mark';
  if (/^(please )?(resume|continue|start again|चालू|जारी|फिर से शुरू)/.test(s)) return 'resume';
  if (/^(please )?(unmute)/.test(s)) return 'unmute';
  if (/^(please )?(mute|चुप)/.test(s)) return 'mute';
  return null;
};
const compact = (segs) => segs.map(({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo, formula, marked }) => ({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo, formula, marked }));

/* ---------- guided demo ---------- */
const TOUR = [
  { id: 'welcome', center: true, title: 'Welcome! A 60-second guided demo', body: 'You will follow a Hindi + English physics class (simulated audio, no microphone needed) and see how EduFlow helps a student follow it live, understand every formula, ask doubts and revise.', action: 'Start the class' },
  { id: 'live', target: '[data-tour=transcript]', title: 'Live class, in your language', body: 'Words appear while the teacher speaks: Hindi words in orange, English words in blue. A moment later each sentence appears in Hindi and in English, side by side for classmates who prefer different languages.', action: 'Continue the class' },
  { id: 'formula', target: '[data-tour=formulas]', tab: 'formulas', title: 'Formula spotted!', body: 'The teacher said “force equals mass into acceleration”. EduFlow pinned F = m × a to the Formula board, with what F, m and a mean and their units.', action: 'Continue the class' },
  { id: 'example', target: '[data-tour=formulas] .fcard', tab: 'formulas', title: 'Worked example, linked to its formula', body: 'The teacher just put numbers in: F = 5 × 2 = 10 N. It is listed under the same formula with its time. Tap any time to jump back to that moment of the class.', action: 'Continue the class' },
  { id: 'unclear', target: '.seg-row.unclear', title: 'Noisy moment: not guessed', body: 'Students at the back made noise. EduFlow marks this sentence as unclear and does not invent a translation. In a real class you can replay the audio of that moment.', action: 'Next' },
  { id: 'doubt', target: '[data-tour=doubts]', tab: 'doubts', title: 'Got a doubt? Hold the class', body: 'The class is on hold now. Tap the glowing question, or press and hold the mic and speak, or type your own doubt (formulas welcome).', wait: 'Waiting for your doubt…' },
  { id: 'answer', target: '.thread .doubt', tab: 'doubts', title: 'Answered from the class', body: 'The answer uses only what the teacher said, with times you can tap to check. If something was not taught, you get a clearly labelled general explanation instead.', action: 'Resume the class' },
  { id: 'end', target: '.classbar .btn.end', title: 'Class over: get your revision kit', body: 'Tap End class to get a recap, a formula sheet, practice questions made from this class, and notes you can download.', wait: 'Tap “End class” below' },
];
const CHECKPOINT = { s1: 'live', s4: 'formula', s8: 'example', s9: 'unclear' };

export default function Room({ query, nav }) {
  const mode = query.mode === 'online' ? 'online' : 'offline';
  const speaker = speakerOf(query.from);
  const targets = useMemo(() => {
    const t = [...new Set(String(query.to || 'hi').split(',').filter((c) => TARGETS.some((x) => x.code === c)))].slice(0, 3);
    return t.length ? t : ['hi'];
  }, [query.to]);
  const mine = targets[0];
  const guidedQuery = !!query.guided;
  const pace = query.fast ? 0.12 : guidedQuery ? 0.75 : 1;

  const [ai, setAi] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready | live | paused | ended
  const [source, setSource] = useState(mode === 'online' ? 'tab' : 'mic');
  const [sample, setSample] = useState(false);
  const [sampleDone, setSampleDone] = useState(false);
  const [segments, setSegments] = useState([]);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState(null);
  const [soft, setSoft] = useState(null);
  const [busy, setBusy] = useState(0);
  const [engine, setEngine] = useState(null);
  const [muted, setMuted] = useState(false);
  const [hearTeacher, setHearTeacher] = useState(true);
  const [flash, setFlash] = useState(null);
  const [doubts, setDoubts] = useState([]);
  const [tab, setTab] = useState('doubts');
  const [showList, setShowList] = useState(!guidedQuery);
  const [lesson, setLesson] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [audio, setAudio] = useState({});
  const [guided, setGuided] = useState(guidedQuery);
  const [tour, setTour] = useState(guidedQuery ? 'welcome' : null);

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
  const hearRef = useRef(hearTeacher);
  hearRef.current = hearTeacher;
  const guidedRef = useRef(guided);
  guidedRef.current = guided;
  const tourRef = useRef(tour);
  tourRef.current = tour;
  const sampleData = useRef(null);
  const sampleState = useRef(null);
  const listRef = useRef(null);
  const nearBottom = useRef(true);
  const lessonId = useRef('l' + Date.now().toString(36));

  useEffect(() => {
    get('/api/status').then((d) => { aiRef.current = d.ai.configured; setAi(d.ai.configured); }).catch(() => setAi(false));
    return () => { cap.current?.stop(); if (sampleState.current) sampleState.current.cancelled = true; stopSpeaking(); abortListening(); };
  }, []);
  useEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [segments.length, interim]);

  const goTour = (id) => { const s = TOUR.find((x) => x.id === id); if (s?.tab) setTab(s.tab); setTour(id); };

  /* ---------------- translation pipeline: one request in flight, sentences batched ---------------- */
  const patch = (id, p) => setSegments((ss) => ss.map((s) => (s.id === id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)));

  function addFinal({ id, text, conf, t, unclear, preset }) {
    const low = !preset && conf > 0 && conf < 0.45; // the recogniser itself was unsure
    const isUnclear = !!unclear || low;
    // The sample class ships with checked English and Hindi; any other language goes to the AI.
    const notes = preset ? Object.fromEntries(targets.filter((l) => preset.notes?.[l]).map((l) => [l, preset.notes[l]])) : {};
    const need = isUnclear ? [] : targets.filter((l) => !notes[l]);
    const status = isUnclear ? 'unclear' : need.length ? 'pending' : 'done';
    const formula = isUnclear ? null : preset ? preset.formula || null : detectFormula(text);
    const seg = { id, t, text, conf, unclear: isUnclear, notes, terms: preset?.terms || [], status, preset: !!preset, simple: preset?.simple, kind: preset?.kind, exampleNo: preset?.exampleNo, stepNo: preset?.stepNo, formula, marked: false };
    setSegments((ss) => [...ss, seg].sort((x, y) => x.t - y.t));
    if (!need.length) return;
    queue.current.push({ id, text, to: need });
    flush();
  }

  async function flush() {
    if (inflight.current || !queue.current.length) return;
    if (aiRef.current === false) {
      queue.current.splice(0).forEach((i) => patch(i.id, (s) => ({ status: Object.keys(s.notes || {}).length ? 'done' : 'nokey' })));
      return;
    }
    const key = queue.current[0].to.join(',');
    const items = queue.current.filter((i) => i.to.join(',') === key).slice(0, 6);
    queue.current = queue.current.filter((i) => !items.includes(i));
    inflight.current = true;
    const context = segsRef.current.filter((s) => s.status === 'done').slice(-3).map((s) => s.text);
    try {
      const r = await post('/api/translate', { items: items.map(({ id, text }) => ({ id, text })), from: speaker.code, to: items[0].to, context });
      for (const x of r.items) {
        patch(x.id, (s) => ({
          text: s.preset ? s.text : x.clean,
          notes: { ...s.notes, ...x.tr },
          terms: s.preset ? s.terms : [...new Set([...(s.terms || []), ...x.terms])],
          formula: s.preset ? s.formula : x.formula || s.formula,
          unclear: x.unclear,
          verify: x.verify,
          status: x.unclear ? 'unclear' : 'done',
        }));
      }
    } catch (e) {
      if (e.status === 503) { aiRef.current = false; setAi(false); }
      items.forEach((i) => patch(i.id, (s) => ({ status: Object.keys(s.notes || {}).length ? 'done' : e.status === 503 ? 'nokey' : 'error' })));
    } finally {
      inflight.current = false;
      if (queue.current.length) setTimeout(flush, 150);
    }
  }
  const retry = (seg) => { patch(seg.id, { status: 'pending' }); queue.current.push({ id: seg.id, text: seg.text, to: targets }); flush(); };
  function appendTo(id, more) {
    const cur = segsRef.current.find((x) => x.id === id);
    if (!cur) return;
    const text = `${cur.text} ${more}`.trim();
    patch(id, { text, status: 'pending', notes: {} });
    queue.current = queue.current.filter((q) => q.id !== id);
    queue.current.push({ id, text, to: targets });
    flush();
  }
  const addAudio = (id, blob) => setAudio((m) => ({ ...m, [id]: URL.createObjectURL(blob) }));

  /* ---------------- listening ---------------- */
  async function start() {
    setError(null);
    setSoft(null);
    if (sampleState.current) { sampleState.current.cancelled = true; clearTimeout(sampleState.current.timer); stopSpeaking(); setSample(false); setSampleDone(false); }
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
    try { await c.start(); } catch (e) { setError(e.code || 'CAPTURE_FAILED'); return; }
    cap.current?.stop();
    cap.current = c;
    setEngine(useBrowser ? 'browser' : 'whisper');
    clock.current.start();
    setPhase('live');
  }
  const sampleOn = () => !!sampleState.current && !sampleState.current.cancelled;
  function hold() {
    if (sampleOn()) { sampleState.current.paused = true; clearTimeout(sampleState.current.timer); stopSpeaking(); setInterim(''); }
    cap.current?.pause();
    clock.current.pause();
    setPhase('paused');
  }
  async function resume() {
    if (sampleOn()) {
      if (sampleState.current.done) return;
      sampleState.current.paused = false;
      clock.current.start();
      setPhase('live');
      nextLine();
      return;
    }
    if (cap.current?.active) { setError(null); cap.current.resume(); clock.current.start(); setPhase('live'); } else await start();
  }

  /* ---------------- sample class (simulated teacher) ---------------- */
  async function playSample() {
    setError(null);
    cap.current?.stop();
    cap.current = null;
    try { sampleData.current = sampleData.current || (await get('/api/sample')).live; } catch { setError('CAPTURE_FAILED'); return; }
    queue.current = [];
    setSegments([]);
    setSample(true);
    setSampleDone(false);
    setEngine('sample');
    clock.current.reset();
    clock.current.start();
    sampleState.current = { i: 0, paused: false, cancelled: false };
    setPhase('live');
    nextLine();
  }
  function nextLine() {
    const st = sampleState.current;
    if (!st || st.paused || st.cancelled) return;
    if (st.checkpoint) { const id = st.checkpoint; st.checkpoint = null; hold(); goTour(id); return; }
    const line = sampleData.current.lines[st.i];
    if (!line) { st.done = true; setSampleDone(true); hold(); if (guidedRef.current) goTour('end'); return; }
    const words = line.text.split(/\s+/);
    let k = 0;
    if (hearRef.current && !mutedRef.current) speak(line.text, 'hi', { rate: 1.08 });
    const step = () => {
      if (st.paused || st.cancelled) return;
      k += 1;
      setInterim(words.slice(0, k).join(' '));
      if (k < words.length) { st.timer = setTimeout(step, 210 * pace); return; }
      st.timer = setTimeout(() => {
        setInterim('');
        addFinal({ id: `sample-${line.id}`, text: line.text, conf: line.conf, t: line.t, unclear: line.unclear, preset: line });
        if (guidedRef.current && CHECKPOINT[line.id]) st.checkpoint = CHECKPOINT[line.id];
        st.i += 1;
        st.timer = setTimeout(nextLine, 900 * pace);
      }, 300 * pace);
    };
    st.timer = setTimeout(step, 250 * pace);
  }

  /* ---------------- doubts ---------------- */
  async function beforeVoice() {
    if (phaseRef.current === 'live') { hold(); await sleep(450); } // free the microphone from the class first
    stopSpeaking();
  }
  function markLatest() {
    const last = [...segsRef.current].reverse().find((s) => !s.unclear);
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
      setDoubts((d) => [...d, { id, q, phase: 'done', answer: { found: true, via: 'command', text: { mark: 'Marked the last sentence as important ★', resume: 'Class resumed.', mute: 'Spoken answers muted.', unmute: 'Spoken answers on.' }[c] } }]);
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
    if (!mutedRef.current && a.speak) speak(a.speak, a.speakLang || mine);
    if (tourRef.current === 'doubt') setTimeout(() => goTour('answer'), 400);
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
      if (!mutedRef.current) speak(r.text, mine);
    } catch {
      patch(seg.id, { simpler: seg.simple?.[mine] || 'Simpler explanations need the AI key.' });
    }
  }
  const toggleMark = (id) => patch(id, (s) => ({ marked: !s.marked }));

  /* ---------------- end of class: recap + save ---------------- */
  async function endClass() {
    cap.current?.stop();
    cap.current = null;
    if (sampleState.current) { sampleState.current.cancelled = true; clearTimeout(sampleState.current.timer); }
    stopSpeaking();
    abortListening();
    clock.current.pause();
    setInterim('');
    setTour(null);
    setPhase('ended');
    setFinishing(true);
    for (let i = 0; i < 30 && (inflight.current || queue.current.length); i++) await sleep(200);
    const segs = compact(segsRef.current);
    if (!segs.length) { setFinishing(false); return; }
    let recap = null;
    try { recap = await post('/api/recap', { segments: segs, to: targets }); } catch {}
    const qlang = ['en', 'hi'].includes(mine) ? mine : 'en';
    const quiz = sample && sampleData.current?.quiz
      ? { lang: qlang, questions: sampleData.current.quiz.map((q) => ({ q: q.q[qlang], options: q.options[qlang], answer: q.answer, explain: q.explain[qlang], segId: 'sample-' + q.segId })) }
      : null;
    const l = {
      id: lessonId.current, course: sample ? 'Sample classes' : 'My classes', title: recap?.title || (sample ? sampleData.current?.title : 'Class'),
      date: new Date().toISOString().slice(0, 10), mode, from: speaker.code, to: targets, simulated: sample, segments: segs, recap, quiz,
      doubts: doubts.filter((d) => d.phase === 'done' && d.answer?.via !== 'command').map((d) => ({ q: d.q, answer: { text: d.answer.text, found: d.answer.found, general: d.answer.general, citations: d.answer.citations || [] } })),
    };
    saveLesson(l);
    setLesson(l);
    setFinishing(false);
  }

  /* ---------------- render ---------------- */
  if (phase === 'ended') {
    if (finishing) return <div className="center-page"><div className="dots big" aria-hidden><i /><i /><i /></div><h2>Saving your class and preparing your revision kit…</h2></div>;
    if (!lesson) return <div className="center-page"><h2>Nothing was captured in this class.</h2><button className="btn primary" onClick={() => nav('/')}>Start again</button></div>;
    return <LessonReview lesson={lesson} audio={audio} nav={nav} justEnded guided={guided} />;
  }

  const formulas = formulaBoard(segments);
  const terms = [...new Set(segments.filter((s) => !s.unclear).flatMap((s) => s.terms || []))];
  const marked = segments.filter((s) => s.marked);
  const recent = segments.slice(-6);
  const unclearRate = recent.length ? recent.filter((s) => s.unclear).length / recent.length : 0;
  const hearing = !recent.length ? null : unclearRate > 0.34 ? 'poor' : unclearRate > 0 ? 'fair' : 'good';
  const held = phase === 'paused';
  const statusText = phase === 'ready' ? 'Not listening' : held ? (sampleDone ? 'Class finished' : 'Class on hold') : sample ? 'Sample class playing' : engine === 'whisper' && busy ? 'Listening · transcribing' : 'Listening';
  const checklist = [
    { label: sample ? 'Watch the sample class (or start a real one)' : 'Start, and speak a sentence (mix Hindi and English)', done: segments.length > 0 },
    { label: 'Say a formula, e.g. “F equals m into a”', done: formulas.length > 0 },
    { label: 'Hold the class and ask a doubt', done: doubts.some((d) => d.phase === 'done' && d.answer?.via !== 'command') },
    { label: 'Mark an important moment ☆', done: marked.length > 0 },
    { label: 'End class: recap, formula sheet, practice quiz', done: false },
  ];
  const tourIdx = TOUR.findIndex((s) => s.id === tour);
  const tourNext = () => {
    if (tour === 'welcome') { setTour(null); playSample(); }
    else if (tour === 'unclear') goTour('doubt');
    else { setTour(null); resume(); }
  };
  const skipTour = () => { setGuided(false); setTour(null); setShowList(true); if (sample && phaseRef.current === 'paused' && !sampleDone) resume(); };
  const tabs = [
    ['doubts', 'Ask a doubt', 'hand', doubts.length],
    ['formulas', 'Formulas', 'sparkle', formulas.length],
    ['terms', 'Key terms', 'book', terms.length],
    ['marked', 'Marked', 'check', marked.length],
  ];

  return (
    <div className="room">
      <header className="room-head">
        <button className="icon-btn" onClick={() => nav('/')} aria-label="Back"><Icon name="back" size={18} /></button>
        <div className="rh-title">
          <b>{sample ? 'Sample class · Class 10 Physics' : mode === 'online' ? 'Online class' : 'Offline class'}</b>
          <span>{speaker.label} <Icon name="arrow" size={12} /> {targets.map((l) => targetOf(l).label).join(' · ')}</span>
        </div>
        {hearing && <span className={'hear ' + hearing} title="How clearly the class is being heard. Poor? Move closer to the teacher or away from fans and chatter.">Hearing: {hearing === 'good' ? 'Good' : hearing === 'fair' ? 'Fair' : 'Poor'}</span>}
        <div className={'pill st-' + (error ? 'error' : phase)} role="status" aria-live="polite">
          <span className="dot" />
          {phase === 'live' && !sample && <span className="lvl" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 4 + Math.min(14, level * 120 * (1 + i * 0.4)) }} />)}</span>}
          {error ? 'Microphone unavailable' : statusText}
        </div>
      </header>

      {sample && <div className="note-bar"><Icon name="film" size={14} /> Sample class with simulated teacher audio. No microphone in use.</div>}
      {error && (
        <div className="banner error" role="alert">
          {ERR[error] || 'Something went wrong with the audio.'}
          <div className="row">
            {!['KEY_NOT_SET', 'NO_SR', 'SR_SILENT'].includes(error) && <button className="btn sm" onClick={start}>Try again</button>}
            {mode === 'online' && source === 'tab' && srSupported() && <button className="btn sm" onClick={() => { setSource('mic'); setError(null); }}>Use microphone instead</button>}
            <button className="btn sm" onClick={playSample}>Play the sample class</button>
          </div>
        </div>
      )}
      {soft && <div className="banner soft">{soft}</div>}
      {ai === false && !sample && <div className="banner soft">The AI key is not set on this server, so you will see live text but not translations. The sample class includes translations.</div>}

      <div className="room-body">
        <section className="stage-col" data-tour="transcript">
          {phase === 'ready' && segments.length === 0 ? (
            <div className="ready">
              <h1>{source === 'tab' ? 'Share the tab your class is in' : 'Ready when your class is'}</h1>
              <ol className="howto">
                <li><span className="n">1</span><div><b>{source === 'tab' ? 'Press Start and pick the class tab' : 'Press Start and keep your phone near the teacher'}</b><span>{source === 'tab' ? 'Choose the Meet, Zoom or YouTube tab and switch on “Share tab audio”.' : 'Or just speak yourself to try it. Hindi, English or both in one sentence.'}</span></div></li>
                <li><span className="n">2</span><div><b>Read every sentence in {targets.map((l) => targetOf(l).name).join(' + ')}</b><span>Formulas go to the <b>Formula board</b> with their meaning and worked examples →</span></div></li>
                <li><span className="n">3</span><div><b>Hold the class anytime to ask a doubt</b><span>Speak or type. Answers come from the class with the time it was said →</span></div></li>
              </ol>
              <button className="startbtn" onClick={start}>
                <span className="orb"><span className="ring" /><span className="ring r2" /><Icon name={source === 'tab' ? 'laptop' : 'mic'} size={28} /></span>
                <span><b>{source === 'tab' ? 'Share class tab' : 'Start listening'}</b><small>{source === 'tab' ? 'Text appears every few seconds' : 'Words appear as they are spoken'}</small></span>
              </button>
              {mode === 'online' && (
                <div className="seg-ctl" role="group" aria-label="Audio source">
                  <button className={source === 'tab' ? 'on' : ''} onClick={() => setSource('tab')}><Icon name="laptop" size={14} /> Tab audio</button>
                  <button className={source === 'mic' ? 'on' : ''} onClick={() => setSource('mic')}><Icon name="mic" size={14} /> Microphone</button>
                </div>
              )}
              {source === 'mic' && !srSupported() && <p className="hint">This browser has no live recognition, so text will appear every few seconds via the AI. Chrome or Edge give instant text.</p>}
              <div className="alt-row">
                <button className="link" onClick={playSample}><Icon name="film" size={15} /> No microphone? Play a sample class</button>
                <button className="link" onClick={() => nav(`/room?mode=offline&from=hinglish&to=${targets.join(',')}&guided=1`)}><Icon name="sparkle" size={15} /> Take the 60-second guided demo</button>
              </div>
            </div>
          ) : (
            <>
              <div className="cols-head" style={{ '--n': targets.length }}>
                <span />
                <span>Teacher said · {speaker.label}</span>
                {targets.map((l, i) => <span key={l}>{targetOf(l).label}{targetOf(l).status === 'beta' ? <em className="beta">beta</em> : null}{targets.length > 1 ? <small>{i === 0 ? ' · you' : ' · classmate'}</small> : null}</span>)}
              </div>
              <div className="list" ref={listRef} onScroll={(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
                {segments.map((s) => <Row key={s.id} seg={s} targets={targets} audio={audio[s.id]} onLost={lost} onRetry={retry} onMark={toggleMark} flash={flash === s.id} />)}
                {phase === 'live' && (
                  <div className="interim" aria-live="off">
                    <span className="live-dot" />
                    {interim ? <span lang="hi">{interim}<i className="caret" /></span> : <span className="muted">{sample ? '…' : engine === 'whisper' ? (busy ? 'Transcribing the last few seconds…' : 'Listening. Text appears every few seconds.') : 'Listening… start speaking.'}</span>}
                  </div>
                )}
                {held && <div className="interim paused">{sampleDone ? 'The sample class has finished. Ask a doubt on the right, or tap End class for your revision kit.' : 'Class on hold: nothing is being captured. Ask your doubt, then Resume class.'}</div>}
              </div>
            </>
          )}
        </section>

        <aside className="side">
          {showList && !guided && <Checklist items={checklist} onClose={() => setShowList(false)} />}
          <div className="tabs" role="tablist">
            {tabs.map(([id, label, icon, n]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={'tab' + (tab === id ? ' on' : '')} data-tour={'tab-' + id} onClick={() => setTab(id)}>
                <Icon name={icon} size={14} /> {label}{n ? <span className="count">{n}</span> : null}
              </button>
            ))}
          </div>
          {tab === 'doubts' && <DoubtPanel live={phase === 'live'} held={held && !sampleDone} onHold={hold} onResume={resume} doubts={doubts} onAsk={ask} rec={targetOf(mine).rec} whisperLang={['hi', 'en'].includes(mine) ? mine : ''} beforeVoice={beforeVoice} onJump={jump} lang={mine} canHold={phase !== 'ready'} guidedChip={tour === 'doubt'} />}
          {tab === 'formulas' && <FormulaBoard formulas={formulas} lang={mine} onJump={jump} onAsk={(q) => ask(q)} />}
          {tab === 'terms' && <TermsPanel terms={terms} lang={mine} />}
          {tab === 'marked' && <MarksPanel marked={marked} lang={mine} onJump={jump} onUnmark={toggleMark} />}
        </aside>
      </div>

      {phase !== 'ready' && (
        <footer className="classbar">
          {phase === 'live'
            ? <button className="btn hold" onClick={hold}><Icon name="hand" size={16} /> Hold class</button>
            : <button className="btn" onClick={resume} disabled={sampleDone}><Icon name="play" size={14} /> Resume class</button>}
          <button className="btn" onClick={() => { const s = markLatest(); if (s) { setFlash(s.id); setTimeout(() => setFlash(null), 1500); } }} disabled={!segments.length}><span className="star">☆</span> Mark moment</button>
          <button className="btn ask-btn" onClick={() => { setTab('doubts'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="mic" size={15} /> Ask a doubt</button>
          {sample && <label className="switch tiny"><input type="checkbox" checked={hearTeacher} onChange={(e) => { setHearTeacher(e.target.checked); if (!e.target.checked) stopSpeaking(); }} /><span className="track" /> Teacher voice</label>}
          <button className={'icon-btn' + (muted ? ' on' : '')} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn spoken answers on' : 'Mute spoken answers'} title={muted ? 'Spoken answers off' : 'Spoken answers on'}><Icon name={muted ? 'mute' : 'volume'} size={17} /></button>
          <button className="btn end" onClick={endClass}><Icon name="check" size={15} /> End class</button>
        </footer>
      )}

      {tour && <Coach step={TOUR[tourIdx]} index={tourIdx} total={TOUR.length + 4} onNext={tourNext} onSkip={skipTour} />}
    </div>
  );
}
