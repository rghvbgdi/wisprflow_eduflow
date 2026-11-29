import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { LiveCapture, Clock, srSupported, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf, TARGETS } from './langs.js';
import { Row } from './ui.jsx';
import { DoubtPanel, FormulaBoard, TermsPanel, MarksPanel } from './panels.jsx';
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
  if (/^(please )?(mark this|mark it|important|ये important|यह important)/.test(s)) return 'mark';
  if (/^(please )?(resume|continue|start again|चालू|जारी|फिर से शुरू)/.test(s)) return 'resume';
  if (/^(please )?(unmute)/.test(s)) return 'unmute';
  if (/^(please )?(mute|चुप)/.test(s)) return 'mute';
  return null;
};
const compact = (segs) => segs.map(({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo, formula, marked }) => ({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo, formula, marked }));

/* ---------- quick tips: short, advance by themselves as the user does each thing ---------- */
const TIPS = [
  { id: 'speak', target: '[data-tour=transcript]', title: 'Talk, or let the teacher talk', body: 'Words appear live at the bottom. Each finished sentence moves up with its translation beside it.' },
  { id: 'formula', target: '[data-tour=tab-formulas]', title: 'Formulas get pinned', body: 'Say a formula, like “F equals m into a”. It lands on the Formula board with what each symbol means and its unit.' },
  { id: 'doubt', target: '.classbar .btn.hold', title: 'Got a doubt? Hold the class', body: 'Tap Hold class, then press and hold the mic under “Ask a doubt” and speak, or type. Answers come from your class.' },
  { id: 'end', target: '.classbar .btn.end', title: 'Finish with a revision kit', body: 'Tap End class for a recap, formula sheet, practice quiz and notes you can download.' },
];

export default function Room({ query, nav }) {
  const mode = query.mode === 'online' ? 'online' : 'offline';
  const speaker = speakerOf(query.from);
  const targets = useMemo(() => {
    const t = [...new Set(String(query.to || 'hi').split(',').filter((c) => TARGETS.some((x) => x.code === c)))].slice(0, 3);
    return t.length ? t : ['hi'];
  }, [query.to]);
  const mine = targets[0];
  const doubtRec = mine === 'en' ? (speaker.code === 'en' ? 'en-IN' : 'hi-IN') : mine === 'hi' ? 'hi-IN' : targetOf(mine).rec; // Hinglish doubts are recognised best as hi-IN
  const doubtWhisper = doubtRec === 'en-IN' ? 'en' : doubtRec === 'hi-IN' ? 'hi' : '';

  const [ai, setAi] = useState(null);
  const [phase, setPhase] = useState('ready'); // ready | live | paused | ended
  const [source, setSource] = useState(query.src === 'mic' || query.src === 'tab' ? query.src : mode === 'online' ? 'tab' : 'mic');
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
  const [tip, setTip] = useState(query.tips ? 0 : null);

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
  // quick tips move on by themselves once the user has done the thing
  useEffect(() => {
    if (tip === null || tip >= TIPS.length) return undefined;
    const done = [segments.some((x) => x.status === 'done'), segments.some((x) => x.formula && !x.unclear), doubts.some((d) => d.phase === 'done' && d.answer?.via !== 'command'), false][tip];
    if (!done) return undefined;
    const t = setTimeout(() => setTip((x) => (x === tip ? x + 1 : x)), 1500);
    return () => clearTimeout(t);
  }, [tip, segments, doubts]);

  // scroll only when a sentence is finished (the live line sits below the list, so words never move the list)
  useEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [segments.length]);

  /* ---------------- translation pipeline: one request in flight, sentences batched ---------------- */
  const patch = (id, p) => setSegments((ss) => ss.map((s) => (s.id === id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)));

  function addFinal({ id, text, conf, t, unclear, preset }) {
    const low = !preset && conf > 0 && conf < 0.45; // the recogniser itself was unsure
    const isUnclear = !!unclear || low;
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
  function hold() {
    cap.current?.pause();
    clock.current.pause();
    setPhase('paused');
  }
  async function resume() {
    if (cap.current?.active) { setError(null); cap.current.resume(); clock.current.start(); setPhase('live'); } else await start();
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
    stopSpeaking();
    abortListening();
    clock.current.pause();
    setInterim('');
    setTip(null);
    setPhase('ended');
    setFinishing(true);
    for (let i = 0; i < 30 && (inflight.current || queue.current.length); i++) await sleep(200);
    const segs = compact(segsRef.current);
    if (!segs.length) { setFinishing(false); return; }
    let recap = null;
    try { recap = await post('/api/recap', { segments: segs, to: targets }); } catch {}
    const l = {
      id: lessonId.current, course: 'My classes', title: recap?.title || 'Class',
      date: new Date().toISOString().slice(0, 10), mode, from: speaker.code, to: targets, segments: segs, recap, quiz: null,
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
    return <LessonReview lesson={lesson} audio={audio} nav={nav} justEnded />;
  }

  const formulas = formulaBoard(segments);
  const terms = [...new Set(segments.filter((s) => !s.unclear).flatMap((s) => s.terms || []))];
  const marked = segments.filter((s) => s.marked);
  const recent = segments.slice(-6);
  const unclearRate = recent.length ? recent.filter((s) => s.unclear).length / recent.length : 0;
  const hearing = !recent.length ? null : unclearRate > 0.34 ? 'poor' : unclearRate > 0 ? 'fair' : 'good';
  const held = phase === 'paused';
  const statusText = phase === 'ready' ? 'Not listening' : held ? 'Class on hold' : engine === 'whisper' && busy ? 'Listening · transcribing' : 'Listening';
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
          <b>{mode === 'online' ? 'Online class' : 'Offline class'}</b>
          <span>{speaker.label} <Icon name="arrow" size={12} /> {targets.map((l) => targetOf(l).label).join(' · ')}</span>
        </div>
        {hearing && <span className={'hear ' + hearing} title="How clearly the class is being heard. Poor? Move closer to the teacher or away from fans and chatter.">Hearing: {hearing === 'good' ? 'Good' : hearing === 'fair' ? 'Fair' : 'Poor'}</span>}
        <div className={'pill st-' + (error ? 'error' : phase)} role="status" aria-live="polite">
          <span className="dot" />
          {phase === 'live' && <span className="lvl" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 4 + Math.min(14, level * 120 * (1 + i * 0.4)) }} />)}</span>}
          {error ? 'Microphone unavailable' : statusText}
        </div>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {ERR[error] || 'Something went wrong with the audio.'}
          <div className="row">
            {!['KEY_NOT_SET', 'NO_SR', 'SR_SILENT'].includes(error) && <button className="btn sm" onClick={start}>Try again</button>}
            {mode === 'online' && source === 'tab' && srSupported() && <button className="btn sm" onClick={() => { setSource('mic'); setError(null); }}>Use microphone instead</button>}
            <button className="btn sm" onClick={() => nav('/demo')}>Watch the demo instead</button>
          </div>
        </div>
      )}
      {soft && <div className="banner soft">{soft}</div>}
      {ai === false && <div className="banner soft">The AI key is not set on this server, so you will see live text but not translations, formulas or AI answers. The demo shows the full experience.</div>}

      <div className="room-body">
        <section className="stage-col" data-tour="transcript">
          {phase === 'ready' && segments.length === 0 ? (
            <div className="ready">
              <h1>{source === 'tab' ? 'Share the tab your class is in' : 'Ready when your class is'}</h1>
              <p className="wiz-sub">{source === 'tab' ? 'Press Start, pick the Meet, Zoom or YouTube tab, and switch on “Share tab audio”.' : `Press Start and talk, or keep this device near the teacher. Every sentence appears in ${targets.map((l) => targetOf(l).name).join(' and ')}.`}</p>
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
                {!segments.length && phase === 'live' && <p className="empty-note">Start talking. Finished sentences appear here with their translation.</p>}
              </div>
              <div className={'interim' + (held ? ' paused' : '')} aria-live="off">
                <span className="live-dot" />
                {held ? <span>Class on hold: nothing is being captured. Ask your doubt, then Resume class.</span>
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
          {tab === 'doubts' && <DoubtPanel live={phase === 'live'} held={held} onHold={hold} onResume={resume} doubts={doubts} onAsk={ask} rec={doubtRec} whisperLang={doubtWhisper} beforeVoice={beforeVoice} onJump={jump} lang={mine} canHold={phase !== 'ready'} />}
          {tab === 'formulas' && <FormulaBoard formulas={formulas} lang={mine} onJump={jump} onAsk={(q) => ask(q)} />}
          {tab === 'terms' && <TermsPanel terms={terms} lang={mine} />}
          {tab === 'marked' && <MarksPanel marked={marked} lang={mine} onJump={jump} onUnmark={toggleMark} />}
        </aside>
      </div>

      {phase !== 'ready' && (
        <footer className="classbar">
          {phase === 'live'
            ? <button className="btn hold" onClick={hold}><Icon name="hand" size={16} /> Hold class</button>
            : <button className="btn" onClick={resume}><Icon name="play" size={14} /> Resume class</button>}
          <button className="btn" onClick={() => { const s = markLatest(); if (s) { setFlash(s.id); setTimeout(() => setFlash(null), 1500); } }} disabled={!segments.length}><span className="star">☆</span> Mark moment</button>
          <button className="btn ask-btn" onClick={() => { setTab('doubts'); document.querySelector('.side')?.scrollIntoView({ behavior: 'smooth' }); }}><Icon name="mic" size={15} /> Ask a doubt</button>
          <button className={'icon-btn' + (muted ? ' on' : '')} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn spoken answers on' : 'Mute spoken answers'} title={muted ? 'Spoken answers off' : 'Spoken answers on'}><Icon name={muted ? 'mute' : 'volume'} size={17} /></button>
          <button className="btn end" onClick={endClass}><Icon name="check" size={15} /> End class</button>
        </footer>
      )}

      {tip !== null && phase !== 'ready' && tip < TIPS.length && (
        <Coach step={{ ...TIPS[tip], action: tip === TIPS.length - 1 ? 'Got it, let me use it' : 'Got it' }} index={tip} total={TIPS.length} label="Quick tips" skipLabel="Hide tips" side="right" onNext={() => setTip(tip + 1)} onSkip={() => setTip(null)} />
      )}
    </div>
  );
}
