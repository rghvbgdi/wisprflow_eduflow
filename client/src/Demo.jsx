import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get } from './api.js';
import { stopSpeaking } from './engine.js';
import { Row } from './ui.jsx';
import { DoubtCard, FormulaBoard, TermsPanel, MarksPanel } from './panels.jsx';
import { formulaBoard } from './formula.js';
import { NARRATION, CHAPTERS, DEMO_DOUBTS } from './demoScript.js';
import LessonReview from './LessonReview.jsx';

const CANCEL = Symbol('cancel');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readTime = (t) => Math.max(2600, t.split(/\s+/).length * 330); // about 3 words a second
const sid = (lineId) => 'sample-' + lineId;

/**
 * Automated, narrated walkthrough of a scripted Hindi + English physics class.
 * Simulated teacher audio: everything shown is driven by a script, not a microphone.
 */
export default function Demo({ nav }) {
  const [data, setData] = useState(null);
  const [segments, setSegments] = useState([]);
  const [interim, setInterim] = useState('');
  const [tab, setTab] = useState('doubts');
  const [held, setHeld] = useState(false);
  const [mic, setMic] = useState({ state: 'idle', text: '' });
  const [typed, setTyped] = useState('');
  const [doubts, setDoubts] = useState([]);
  const [tap, setTap] = useState(null);
  const [flash, setFlash] = useState(null);
  const [caption, setCaption] = useState({ ch: 0, text: '' });
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [view, setView] = useState('class');
  const [lesson, setLesson] = useState(null);
  const [voice, setVoice] = useState(null); // manifest of pre-generated narration audio, if present
  const [voiceOn, setVoiceOn] = useState(true);

  const ctl = useRef({ token: 0, paused: false, instant: false });
  const audioRef = useRef(null);
  const listRef = useRef(null);
  const segsRef = useRef([]);
  segsRef.current = segments;
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => {
    get('/api/sample').then((d) => setData(d.live)).catch(() => setData(false));
    fetch('demo/manifest.json').then((r) => (r.ok ? r.json() : null)).then(setVoice).catch(() => setVoice(null));
    return () => { ctl.current.token++; audioRef.current?.pause(); stopSpeaking(); };
  }, []);
  useEffect(() => { if (data) play(0); }, [data]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: ctl.current.instant ? 'auto' : 'smooth' }); }, [segments.length]);

  /* ---------- timeline primitives (pause-aware, cancellable) ---------- */
  async function wait(ms) {
    const my = ctl.current.token;
    if (ctl.current.instant) { if (my !== ctl.current.token) throw CANCEL; return; }
    let left = ms;
    while (left > 0) {
      if (my !== ctl.current.token) throw CANCEL;
      await sleep(50);
      if (!ctl.current.paused) left -= 50;
    }
    if (my !== ctl.current.token) throw CANCEL;
  }
  async function narrate(key, ch) {
    setCaption({ ch, text: NARRATION[key] });
    if (ctl.current.instant) return;
    const file = voiceRef.current?.[key];
    if (file && voiceOnRef.current) {
      const my = ctl.current.token;
      const a = new Audio('demo/' + file);
      audioRef.current = a;
      try {
        await a.play();
        while (!a.ended) {
          if (my !== ctl.current.token) { a.pause(); throw CANCEL; }
          if (ctl.current.paused && !a.paused) a.pause();
          if (!ctl.current.paused && a.paused && !a.ended) await a.play().catch(() => {});
          await sleep(80);
        }
        return;
      } catch (e) { if (e === CANCEL) throw e; } // audio blocked: fall back to reading time
    }
    await wait(readTime(NARRATION[key]));
  }
  const line = (id) => data.lines.find((l) => l.id === id);
  const patch = (id, p) => setSegments((ss) => ss.map((s) => (s.id === id ? { ...s, ...p } : s)));
  async function teacher(id) {
    const l = line(id);
    const words = l.text.split(/\s+/);
    if (!ctl.current.instant) for (let k = 1; k <= words.length; k++) { setInterim(words.slice(0, k).join(' ')); await wait(140); }
    setInterim('');
    setSegments((ss) => [...ss, { id: sid(id), t: l.t, text: l.text, conf: l.conf, unclear: l.unclear, notes: {}, terms: l.terms, status: l.unclear ? 'unclear' : 'pending', formula: l.formula || null, simple: l.simple, kind: l.kind, exampleNo: l.exampleNo, stepNo: l.stepNo }]);
    if (!l.unclear) { await wait(650); patch(sid(id), { notes: { hi: l.notes.hi, en: l.notes.en }, status: 'done' }); }
    await wait(500);
  }
  const teach = async (ids) => { for (const id of ids) await teacher(id); };
  async function tapOn(selector, action) {
    if (!ctl.current.instant) {
      const el = document.querySelector(selector);
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        await wait(250);
        const r = el.getBoundingClientRect();
        setTap({ x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2, k: Math.random() });
        await wait(700);
        setTap(null);
      }
    }
    action ? action() : document.querySelector(selector)?.click();
    await wait(200);
  }
  async function spot(selector, ms = 1800) {
    if (ctl.current.instant) return;
    const el = document.querySelector(selector);
    el?.classList.add('tour-focus');
    try { await wait(ms); } finally { el?.classList.remove('tour-focus'); }
  }
  async function typeText(text) {
    if (ctl.current.instant) { setTyped(text); return; }
    for (let i = 1; i <= text.length; i++) { setTyped(text.slice(0, i)); await wait(45); }
  }
  async function answer(key) {
    const d = DEMO_DOUBTS[key];
    const id = 'dd-' + key;
    setDoubts((x) => [...x, { id, q: d.q, phase: 'processing' }]);
    await wait(900);
    const segs = segsRef.current;
    const citations = d.answer.cite.map((c) => segs.find((s) => s.id === sid(c))).filter(Boolean).map((s) => ({ segId: s.id, t: s.t, time: `${String(Math.floor(s.t / 60)).padStart(2, '0')}:${String(Math.floor(s.t) % 60).padStart(2, '0')}`, snippet: s.text.slice(0, 80), unclear: s.unclear }));
    setDoubts((x) => x.map((y) => (y.id === id ? { ...y, phase: 'done', answer: { ...d.answer, citations } } : y)));
  }
  function jump(id) {
    const el = document.getElementById('seg-' + id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(id);
    setTimeout(() => setFlash(null), 2200);
  }

  /* ---------- the script, chapter by chapter ---------- */
  const SCRIPT = [
    async () => { // Live class
      await narrate('n1', 0);
      await Promise.all([narrate('n2', 0), teach(['s1', 's2', 's3'])]);
    },
    async () => { // Formula board
      await teacher('s4');
      await tapOn('[data-tour=tab-formulas]', () => setTab('formulas'));
      await Promise.all([narrate('n3', 1), spot('[data-tour=formulas] .fcard', 5200)]);
      await teach(['s5', 's6', 's7']);
      await Promise.all([narrate('n4', 1), (async () => { await teacher('s8'); await spot('.f-use.example', 2600); })()]);
    },
    async () => { // Noisy room
      await teacher('s9');
      await Promise.all([narrate('n5', 2), (async () => { await spot('.seg-row.unclear', 2200); await spot('.hear', 1800); })()]);
    },
    async () => { // Ask a doubt
      await tapOn('[data-tour=tab-doubts]', () => setTab('doubts'));
      await Promise.all([narrate('n6', 3), (async () => {
        await tapOn('.demo-hold', () => setHeld(true));
        await wait(300);
        setMic({ state: 'listening', text: '' });
        const q = DEMO_DOUBTS.missed.q.split(' ');
        for (let k = 1; k <= q.length; k++) { setMic({ state: 'listening', text: q.slice(0, k).join(' ') }); await wait(260); }
        setMic({ state: 'transcribing', text: '' });
        await wait(500);
        setMic({ state: 'idle', text: '' });
        await answer('missed');
      })()]);
      await Promise.all([narrate('n7', 3), (async () => { await wait(600); await tapOn('.thread .doubt .d-src .ts:nth-of-type(3)', () => jump(sid('s8'))); })()]);
      await Promise.all([narrate('n8', 3), (async () => { await typeText(DEMO_DOUBTS.formula.q); await tapOn('.demo-ask', () => setTyped('')); await answer('formula'); })()]);
      await Promise.all([narrate('n9', 3), (async () => { await typeText(DEMO_DOUBTS.calc.q); await tapOn('.demo-ask', () => setTyped('')); await answer('calc'); await spot('.thread .doubt.gen', 2400); })()]);
    },
    async () => { // Stay on track
      await tapOn('.demo-resume', () => setHeld(false));
      await tapOn('[data-tour=tab-formulas]', () => setTab('formulas'));
      await Promise.all([narrate('n10', 4), teach(['s10', 's11'])]);
      await spot('.f-use.rearranged', 1600);
      await Promise.all([narrate('n11', 4), (async () => {
        await tapOn(`#seg-${sid('s11')} .r-actions .mini:last-child`, () => patch(sid('s11'), { simpler: line('s11').simple.hi }));
        await teacher('s12');
        await tapOn(`#seg-${sid('s12')} .r-actions .mini:first-child`, () => patch(sid('s12'), { marked: true }));
      })()]);
      await teach(['s13', 's14']);
    },
    async () => { // Revision kit
      await tapOn('.classbar .btn.end', () => {
        const segs = segsRef.current.map(({ id, t, text, unclear, notes, terms, formula, marked, kind, exampleNo, stepNo }) => ({ id, t, text, unclear, notes, terms, formula, marked, kind, exampleNo, stepNo }));
        setLesson({
          id: 'demo', course: 'Sample classes', title: data.title, date: new Date().toISOString().slice(0, 10), mode: 'offline', from: 'hinglish', to: ['hi', 'en'], simulated: true, segments: segs, recap: data.recap,
          quiz: { lang: 'hi', questions: data.quiz.map((q) => ({ q: q.q.hi, options: q.options.hi, answer: q.answer, explain: q.explain.hi, segId: sid(q.segId) })) },
          doubts: Object.values(DEMO_DOUBTS).map((d) => ({ q: d.q, answer: { text: d.answer.text, found: d.answer.found, general: d.answer.general, citations: [] } })),
        });
        setView('kit');
      });
      await wait(400);
      await Promise.all([narrate('n12', 5), (async () => {
        if (!ctl.current.instant) { document.getElementById('rv-sheet')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); await wait(3600); document.getElementById('rv-quiz')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); await wait(1200); }
        await tapOn('#rv-quiz .qcard:nth-of-type(2) .qopt:nth-of-type(3)');
      })()]);
      if (!ctl.current.instant) window.scrollTo({ top: 0, behavior: 'smooth' });
      await Promise.all([narrate('n13', 5), spot('[data-tour=notes]', 3500)]);
    },
  ];

  function reset() {
    setSegments([]); setInterim(''); setTab('doubts'); setHeld(false); setMic({ state: 'idle', text: '' }); setTyped('');
    setDoubts([]); setTap(null); setFlash(null); setView('class'); setLesson(null); setDone(false);
  }
  async function play(fromCh) {
    const token = ++ctl.current.token;
    audioRef.current?.pause();
    stopSpeaking();
    ctl.current.paused = false;
    setPaused(false);
    reset();
    window.scrollTo(0, 0);
    await sleep(60);
    try {
      for (let c = 0; c < SCRIPT.length; c++) {
        if (token !== ctl.current.token) return;
        ctl.current.instant = c < fromCh; // fast-forward silently to the chosen chapter
        if (!ctl.current.instant) setCaption((x) => ({ ...x, ch: c }));
        await SCRIPT[c]();
      }
      ctl.current.instant = false;
      if (token === ctl.current.token) setDone(true);
    } catch (e) {
      ctl.current.instant = false;
      if (e !== CANCEL) console.error(e);
    }
  }
  function togglePause() {
    ctl.current.paused = !ctl.current.paused;
    setPaused(ctl.current.paused);
    if (ctl.current.paused) { audioRef.current?.pause(); stopSpeaking(); }
  }

  if (data === false) return <div className="center-page"><h2>Could not load the demo. Is the server running?</h2><button className="btn" onClick={() => nav('/')}>Home</button></div>;
  if (!data) return <div className="center-page"><div className="dots big"><i /><i /><i /></div></div>;

  const formulas = formulaBoard(segments);
  const terms = [...new Set(segments.filter((s) => !s.unclear).flatMap((s) => s.terms || []))];
  const recent = segments.slice(-6);
  const unclearRate = recent.length ? recent.filter((s) => s.unclear).length / recent.length : 0;
  const hearing = !recent.length ? null : unclearRate > 0.34 ? 'poor' : unclearRate > 0 ? 'fair' : 'good';
  const tabs = [['doubts', 'Ask a doubt', 'hand', doubts.length], ['formulas', 'Formulas', 'sparkle', formulas.length], ['terms', 'Key terms', 'book', terms.length], ['marked', 'Marked', 'check', segments.filter((s) => s.marked).length]];

  return (
    <div className={'demo' + (view === 'kit' ? ' kit' : '')}>
      {view === 'class' ? (
        <div className="room">
          <header className="room-head">
            <button className="icon-btn" onClick={() => nav('/')} aria-label="Exit demo"><Icon name="back" size={18} /></button>
            <div className="rh-title"><b>Class 10 Physics · Offline class</b><span>Hindi + English <Icon name="arrow" size={12} /> हिन्दी (Riya) · English (classmate)</span></div>
            {hearing && <span className={'hear ' + hearing}>Hearing: {hearing === 'good' ? 'Good' : hearing === 'fair' ? 'Fair' : 'Poor'}</span>}
            <div className={'pill st-' + (held ? 'paused' : 'live')}><span className="dot" />{held ? 'Class on hold' : 'Listening'}</div>
          </header>
          <div className="note-bar"><Icon name="film" size={14} /> Demo: a scripted class with simulated teacher audio. In a real class, the same screen runs on your microphone.</div>
          <div className="room-body">
            <section className="stage-col" data-tour="transcript">
              <div className="cols-head" style={{ '--n': 2 }}><span /><span>Teacher said · Hindi + English</span><span>हिन्दी <small>· Riya</small></span><span>English <small>· classmate</small></span></div>
              <div className="list" ref={listRef}>
                {segments.map((s) => <Row key={s.id} seg={s} targets={['hi', 'en']} onLost={() => {}} onMark={() => {}} onRetry={() => {}} flash={flash === s.id} />)}
              </div>
              <div className={'interim' + (held ? ' paused' : '')}>
                <span className="live-dot" />
                {held ? <span>Class on hold: nothing is being captured.</span> : interim ? <span lang="hi">{interim}<i className="caret" /></span> : <span className="muted">Listening…</span>}
              </div>
            </section>
            <aside className="side">
              <div className="tabs" role="tablist">
                {tabs.map(([id, label, icon, n]) => <button key={id} className={'tab' + (tab === id ? ' on' : '')} data-tour={'tab-' + id} onClick={() => setTab(id)}><Icon name={icon} size={14} /> {label}{n ? <span className="count">{n}</span> : null}</button>)}
              </div>
              {tab === 'doubts' && (
                <div className="panel-body" data-tour="doubts">
                  {!held ? <button className="btn hold big demo-hold"><Icon name="hand" size={18} /> Hold class &amp; ask a doubt</button>
                    : <div className="held-bar"><span><Icon name="pause" size={14} /> Class on hold. Ask freely.</span><button className="btn primary sm demo-resume"><Icon name="play" size={13} /> Resume class</button></div>}
                  <div className="holdmic"><div className={'hm-btn ' + mic.state}>
                    <span className="hm-orb">{mic.state === 'listening' ? <span className="bars"><i /><i /><i /><i /><i /></span> : mic.state === 'transcribing' ? <span className="dots"><i /><i /><i /></span> : <Icon name="mic" size={22} />}</span>
                    <span className="hm-text"><b>{mic.state === 'listening' ? 'Listening… release to send' : mic.state === 'transcribing' ? 'Getting your question…' : 'Hold to speak your doubt'}</b><small>{mic.text || 'Press and hold, speak, release.'}</small></span>
                  </div></div>
                  <div className="doubt-form"><input value={typed} readOnly placeholder="Or type it: e.g. what is a in F = m × a?" /><button className="btn primary demo-ask"><Icon name="arrow" size={15} /> Ask</button></div>
                  <div className="thread">{[...doubts].reverse().map((d) => <DoubtCard key={d.id} d={d} lang="hi" onJump={jump} />)}{!doubts.length && <p className="empty-note">Doubts and answers appear here.</p>}</div>
                </div>
              )}
              {tab === 'formulas' && <FormulaBoard formulas={formulas} lang="hi" onJump={jump} />}
              {tab === 'terms' && <TermsPanel terms={terms} lang="hi" />}
              {tab === 'marked' && <MarksPanel marked={segments.filter((s) => s.marked)} lang="hi" onJump={jump} />}
            </aside>
          </div>
          <footer className="classbar">
            <button className="btn hold"><Icon name="hand" size={16} /> Hold class</button>
            <button className="btn"><span className="star">☆</span> Mark moment</button>
            <button className="btn end"><Icon name="check" size={15} /> End class</button>
          </footer>
        </div>
      ) : (
        lesson && <LessonReview lesson={lesson} nav={nav} justEnded noSave />
      )}

      {tap && <span key={tap.k} className="tapring" style={{ left: tap.x, top: tap.y }} aria-hidden />}

      <div className="demobar" role="region" aria-label="Demo narration">
        <div className="db-chapters">
          {CHAPTERS.map((c, i) => <button key={c} className={'db-ch' + (i === caption.ch ? ' on' : i < caption.ch || done ? ' past' : '')} onClick={() => play(i)} title={`Jump to: ${c}`}><span>{i + 1}</span>{c}</button>)}
        </div>
        {done ? (
          <div className="db-done">
            <p><b>That’s the demo.</b> Now try it in your own class: speak Hindi, English or both.</p>
            <div className="row"><button className="btn primary" onClick={() => nav('/setup')}><Icon name="mic" size={15} /> Set up my class</button><button className="btn" onClick={() => play(0)}><Icon name="refresh" size={15} /> Replay</button></div>
          </div>
        ) : (
          <div className="db-main">
            <p className="db-text" aria-live="polite">{caption.text}</p>
            <div className="db-ctl">
              <button className="icon-btn" onClick={togglePause} aria-label={paused ? 'Play' : 'Pause'}><Icon name={paused ? 'play' : 'pause'} size={16} /></button>
              {voice && <button className={'icon-btn' + (voiceOn ? '' : ' on')} onClick={() => { setVoiceOn((v) => !v); audioRef.current?.pause(); }} aria-label="Narration voice"><Icon name={voiceOn ? 'volume' : 'mute'} size={16} /></button>}
              <button className="icon-btn" onClick={() => nav('/')} aria-label="Exit demo"><Icon name="x" size={16} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
