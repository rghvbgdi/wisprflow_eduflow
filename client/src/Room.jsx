import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { LiveCapture, Clock, srSupported, listenOnce, abortListening, speak, stopSpeaking } from './engine.js';
import { speakerOf, targetOf, TARGETS } from './langs.js';
import { Row, AnswerCard, AskBar } from './ui.jsx';
import { saveLesson } from './lessons.js';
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
  if (/^(please )?(pause|stop listening|रुको|रोको)/.test(s)) return 'pause';
  if (/^(please )?(resume|continue|start again|चालू|जारी|फिर से शुरू)/.test(s)) return 'resume';
  if (/^(please )?(unmute)/.test(s)) return 'unmute';
  if (/^(please )?(mute|चुप)/.test(s)) return 'mute';
  return null;
};
const compact = (segs) => segs.map(({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo }) => ({ id, t, text, unclear, notes, terms, kind, exampleNo, stepNo }));

export default function Room({ query, nav }) {
  const mode = query.mode === 'online' ? 'online' : 'offline';
  const speaker = speakerOf(query.from);
  const targets = useMemo(() => {
    const t = [...new Set(String(query.to || 'hi').split(',').filter((c) => TARGETS.some((x) => x.code === c)))].slice(0, 3);
    return t.length ? t : ['hi'];
  }, [query.to]);
  const mine = targets[0];
  const pace = query.fast ? 0.12 : 1; // test-only: speeds up the sample class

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
  const [ask, setAsk] = useState({ phase: 'idle' });
  const [lesson, setLesson] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [audio, setAudio] = useState({});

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
  const sampleData = useRef(null);
  const sampleState = useRef(null);
  const listRef = useRef(null);
  const nearBottom = useRef(true);
  const lessonId = useRef('l' + Date.now().toString(36));

  useEffect(() => {
    get('/api/status').then((d) => { aiRef.current = d.ai.configured; setAi(d.ai.configured); }).catch(() => setAi(false));
    return () => { cap.current?.stop(); if (sampleState.current) sampleState.current.cancelled = true; stopSpeaking(); abortListening(); };
  }, []);

  // keep the newest line in view unless the learner scrolled up to read
  useEffect(() => {
    const el = listRef.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [segments.length, interim]);

  /* ---------------- translation pipeline: one request in flight, sentences batched ---------------- */
  const patch = (id, p) => setSegments((ss) => ss.map((s) => (s.id === id ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)));

  function addFinal({ id, text, conf, t, unclear, preset }) {
    const low = !preset && conf > 0 && conf < 0.45; // the recogniser itself was unsure
    const isUnclear = !!unclear || low;
    // The sample class ships with checked English and Hindi; any other language goes to the AI.
    const notes = preset ? Object.fromEntries(targets.filter((l) => preset.notes?.[l]).map((l) => [l, preset.notes[l]])) : {};
    const need = isUnclear ? [] : targets.filter((l) => !notes[l]);
    const status = isUnclear ? 'unclear' : need.length ? 'pending' : 'done';
    const seg = { id, t, text, conf, unclear: isUnclear, notes, terms: preset?.terms || [], status, preset: !!preset, simple: preset?.simple, kind: preset?.kind, exampleNo: preset?.exampleNo, stepNo: preset?.stepNo };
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
          terms: s.preset ? s.terms : [...new Set([...(s.terms || []), ...x.terms])], // sample lines keep their checked terms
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
  // A later audio window continued this sentence: extend it and translate the whole sentence again.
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
  function pause() {
    if (sampleState.current && sample) { sampleState.current.paused = true; clearTimeout(sampleState.current.timer); stopSpeaking(); setInterim(''); }
    cap.current?.pause();
    clock.current.pause();
    setPhase('paused');
  }
  async function resume() {
    setAsk((a) => (a.phase === 'answered' ? { ...a, resumeAfter: false } : a));
    if (sample) {
      if (sampleDone) return;
      sampleState.current.paused = false;
      clock.current.start();
      setPhase('live');
      nextLine();
      return;
    }
    if (cap.current?.active) { setError(null); cap.current.resume(); clock.current.start(); setPhase('live'); } else await start();
  }

  /* ---------------- sample class (simulated teacher, for people without a microphone) ---------------- */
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
    const line = sampleData.current.lines[st.i];
    if (!line) { setSampleDone(true); pause(); return; }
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
        addFinal({ id: `sample-${line.id}-${Date.now().toString(36)}`, text: line.text, conf: line.conf, t: line.t, unclear: line.unclear, preset: line });
        st.i += 1;
        st.timer = setTimeout(nextLine, 900 * pace);
      }, 300 * pace);
    };
    st.timer = setTimeout(step, 250 * pace);
  }

  /* ---------------- asking ---------------- */
  async function askVoice() {
    if (ask.phase === 'hearing') { abortListening(); return; }
    stopSpeaking();
    const wasLive = phaseRef.current === 'live';
    if (wasLive) { pause(); await sleep(250); }
    setAsk({ phase: 'hearing', interim: '', resumeAfter: wasLive });
    try {
      const r = await listenOnce({ rec: targetOf(mine).rec, onInterim: (x) => setAsk((a) => ({ ...a, interim: x })) });
      submit(r.text, wasLive);
    } catch (e) {
      setAsk({ phase: 'idle', err: e.code, resumeAfter: wasLive });
    }
  }
  async function submit(q, resumeAfter = false) {
    const c = command(q);
    if (c) {
      if (c === 'pause') pause();
      if (c === 'resume') resume();
      if (c === 'mute') setMuted(true);
      if (c === 'unmute') setMuted(false);
      setAsk({ phase: 'answered', question: q, answer: { found: true, text: { pause: 'Paused.', resume: 'Listening again.', mute: 'Spoken answers muted.', unmute: 'Spoken answers on.' }[c], via: 'command' } });
      return;
    }
    setAsk({ phase: 'processing', question: q, resumeAfter });
    try {
      const a = await post('/api/ask', { question: q, lang: mine, segments: compact(segsRef.current), lessonId: lessonId.current });
      setAsk({ phase: 'answered', question: q, answer: a, resumeAfter });
      if (!mutedRef.current) speak(a.speak, a.speakLang || mine);
    } catch {
      setAsk({ phase: 'answered', question: q, answer: { found: false, text: 'Could not reach the server. Please try again.' }, resumeAfter });
    }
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

  /* ---------------- end of class: recap + save ---------------- */
  async function endClass() {
    cap.current?.stop();
    cap.current = null;
    if (sampleState.current) { sampleState.current.cancelled = true; clearTimeout(sampleState.current.timer); }
    stopSpeaking();
    abortListening();
    clock.current.pause();
    setInterim('');
    setAsk({ phase: 'idle' });
    setPhase('ended');
    setFinishing(true);
    for (let i = 0; i < 30 && (inflight.current || queue.current.length); i++) await sleep(200); // let last translations land
    const segs = compact(segsRef.current);
    if (!segs.length) { setFinishing(false); return; }
    let recap = null;
    try { recap = await post('/api/recap', { segments: segs, to: targets }); } catch {}
    const l = {
      id: lessonId.current, course: sample ? 'Sample classes' : 'My classes', title: recap?.title || (sample ? sampleData.current?.title : 'Class'),
      date: new Date().toISOString().slice(0, 10), mode, from: speaker.code, to: targets, simulated: sample, segments: segs, recap,
    };
    saveLesson(l);
    setLesson(l);
    setFinishing(false);
  }

  /* ---------------- render ---------------- */
  if (phase === 'ended') {
    if (finishing) return <div className="center-page"><div className="dots big" aria-hidden><i /><i /><i /></div><h2>Saving your class and writing the recap…</h2></div>;
    if (!lesson) return <div className="center-page"><h2>Nothing was captured in this class.</h2><button className="btn primary" onClick={() => nav('/')}>Start again</button></div>;
    return <LessonReview lesson={lesson} audio={audio} nav={nav} justEnded />;
  }

  const terms = [...new Set(segments.filter((s) => !s.unclear).flatMap((s) => s.terms || []))];
  const statusText = phase === 'ready' ? 'Not listening' : phase === 'paused' ? (sampleDone ? 'Sample finished' : 'Paused') : sample ? 'Sample class playing' : engine === 'whisper' && busy ? 'Listening · transcribing' : 'Listening';

  return (
    <div className="room">
      <header className="room-head">
        <button className="icon-btn" onClick={() => nav('/')} aria-label="Back"><Icon name="back" size={18} /></button>
        <div className="rh-title">
          <b>{mode === 'online' ? 'Online class' : 'Offline class'}</b>
          <span>{speaker.label} <Icon name="arrow" size={12} /> {targets.map((l) => targetOf(l).label).join(' · ')}</span>
        </div>
        <div className={'pill st-' + (error ? 'error' : phase)} role="status" aria-live="polite">
          <span className="dot" />
          {phase === 'live' && !sample && <span className="lvl" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 4 + Math.min(14, level * 120 * (1 + i * 0.4)) }} />)}</span>}
          {error ? 'Microphone unavailable' : statusText}
        </div>
      </header>

      {sample && <div className="note-bar"><Icon name="film" size={14} /> Sample class: simulated teacher audio, no microphone in use. Translations for English and Hindi are pre-written; other languages use the AI.</div>}
      {error && (
        <div className="banner error" role="alert">
          {ERR[error] || 'Something went wrong with the audio.'}
          <div className="row">
            {!['KEY_NOT_SET', 'NO_SR'].includes(error) && <button className="btn sm" onClick={start}>Try again</button>}
            {mode === 'online' && source === 'tab' && srSupported() && <button className="btn sm" onClick={() => { setSource('mic'); setError(null); }}>Use microphone instead</button>}
            <button className="btn sm" onClick={playSample}>Play the sample class</button>
          </div>
        </div>
      )}
      {soft && <div className="banner soft">{soft}</div>}
      {ai === false && !sample && <div className="banner soft">The AI key is not set on this server, so you will see live text but not translations. The sample class includes translations.</div>}

      {phase === 'ready' && segments.length === 0 ? (
        <main className="ready">
          <button className="orb xl" onClick={start} aria-label={source === 'tab' ? 'Share the class tab' : 'Start listening'}>
            <span className="ring" /><span className="ring r2" /><Icon name={source === 'tab' ? 'laptop' : 'mic'} size={40} />
          </button>
          <h1>{source === 'tab' ? 'Share the tab your class is in' : 'Start listening'}</h1>
          <p className="sub">
            {source === 'tab'
              ? 'Pick the Meet, Zoom or YouTube tab and switch on “Share tab audio”. Text appears every few seconds.'
              : `Speak, or hold your phone towards the teacher. Words appear as they are said, then each sentence appears in ${targets.map((l) => targetOf(l).name).join(' and ')}.`}
          </p>
          {mode === 'online' && (
            <div className="seg-ctl" role="group" aria-label="Audio source">
              <button className={source === 'tab' ? 'on' : ''} onClick={() => setSource('tab')}><Icon name="laptop" size={14} /> Tab audio</button>
              <button className={source === 'mic' ? 'on' : ''} onClick={() => setSource('mic')}><Icon name="mic" size={14} /> Microphone</button>
            </div>
          )}
          {source === 'mic' && !srSupported() && <p className="hint">This browser has no live recognition, so text will appear every few seconds via the AI. Chrome or Edge give instant text.</p>}
          <button className="link big" onClick={playSample}><Icon name="film" size={16} /> No microphone? Play a sample class</button>
        </main>
      ) : (
        <main className="live">
          {terms.length > 0 && <TermStrip terms={terms} lang={mine} />}
          <div className="cols-head" style={{ '--n': targets.length }}>
            <span />
            <span>Spoken · {speaker.label}</span>
            {targets.map((l, i) => <span key={l}>{targetOf(l).label}{targetOf(l).status === 'beta' ? <em className="beta">beta</em> : null}{targets.length > 1 ? <small>{i === 0 ? ' · you' : ' · classmate'}</small> : null}</span>)}
          </div>
          <div className="list" ref={listRef} onScroll={(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
            {segments.map((s) => <Row key={s.id} seg={s} targets={targets} audio={audio[s.id]} onLost={lost} onRetry={retry} flash={flash === s.id} />)}
            {phase === 'live' && (
              <div className="interim" aria-live="off">
                <span className="live-dot" />
                {interim ? <span lang="hi">{interim}<i className="caret" /></span> : <span className="muted">{sample ? '…' : engine === 'whisper' ? (busy ? 'Transcribing the last few seconds…' : 'Listening. Text appears every few seconds.') : 'Listening… start speaking.'}</span>}
              </div>
            )}
            {phase === 'paused' && <div className="interim paused">{sampleDone ? 'The sample class has finished. Ask a question below, or end the class to see the recap.' : 'Paused. Nothing is being captured.'}</div>}
          </div>
        </main>
      )}

      {phase !== 'ready' && (
        <footer className="dock">
          <AnswerCard ask={ask} lang={mine} onJump={jump} onAsk={(q) => submit(q)} onClose={() => setAsk({ phase: 'idle' })} onResume={resume} />
          <div className="dock-row">
            {phase === 'live'
              ? <button className="btn" onClick={pause}><Icon name="pause" size={14} /> <span className="hide-sm">Pause</span></button>
              : <button className="btn" onClick={resume} disabled={sampleDone}><Icon name="play" size={14} /> <span className="hide-sm">Resume</span></button>}
            <AskBar ask={ask} onVoice={askVoice} onText={(q) => submit(q)} muted={muted} setMuted={setMuted} disabled={!segments.length} hint={segments.length ? 'Ask: “What did I miss in the last two minutes?”' : 'You can ask questions once the class has started.'} />
            <button className="btn end" onClick={endClass}><Icon name="check" size={14} /> <span className="hide-sm">End class</span></button>
          </div>
          {sample && <label className="switch tiny"><input type="checkbox" checked={hearTeacher} onChange={(e) => { setHearTeacher(e.target.checked); if (!e.target.checked) stopSpeaking(); }} /><span className="track" /> Hear the sample teacher</label>}
        </footer>
      )}
    </div>
  );
}

function TermStrip({ terms, lang }) {
  const [open, setOpen] = useState(null);
  const [defs, setDefs] = useState({});
  async function pick(t) {
    setOpen((o) => (o === t ? null : t));
    if (defs[t] !== undefined) return;
    setDefs((d) => ({ ...d, [t]: '…' }));
    try {
      const r = await post('/api/define', { term: t, lang });
      setDefs((d) => ({ ...d, [t]: r.meaning || 'The meaning needs the AI key.' }));
    } catch { setDefs((d) => ({ ...d, [t]: 'Could not load the meaning.' })); }
  }
  return (
    <div className="termstrip">
      <span className="lbl">Key terms</span>
      <div className="chips scroll">{terms.map((t) => <button key={t} className={'chip term' + (open === t ? ' on' : '')} onClick={() => pick(t)}>{t}</button>)}</div>
      {open && <p className="def"><b>{open}</b> {defs[open]}</p>}
    </div>
  );
}
