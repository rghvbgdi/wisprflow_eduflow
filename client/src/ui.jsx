import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { speak } from './engine.js';
import { targetOf } from './langs.js';

export const mmss = (s) => `${String(Math.floor((s || 0) / 60)).padStart(2, '0')}:${String(Math.floor(s || 0) % 60).padStart(2, '0')}`;

/* What the teacher said: each word coloured by language, protected terms highlighted. */
const isDev = (w) => /[\u0900-\u097F]/.test(w);
const isLat = (w) => /[A-Za-z]/.test(w);
function Words({ text }) {
  return text.split(/(\s+)/).map((w, i) => (!w.trim() ? w : <span key={i} className={isDev(w) ? 'w-hi' : isLat(w) ? 'w-en' : ''}>{w}</span>));
}
export function Said({ text = '', terms = [] }) {
  const low = text.toLowerCase();
  const ranges = terms.map((t) => [low.indexOf(t.toLowerCase()), t.length]).filter(([i]) => i >= 0).map(([i, n]) => [i, i + n]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) { const l = merged[merged.length - 1]; if (l && r[0] < l[1]) l[1] = Math.max(l[1], r[1]); else merged.push([...r]); }
  const out = [];
  let p = 0;
  merged.forEach(([a, b], k) => {
    if (a > p) out.push(<Words key={'w' + k} text={text.slice(p, a)} />);
    out.push(<mark key={'m' + k} className="term">{text.slice(a, b)}</mark>);
    p = b;
  });
  if (p < text.length) out.push(<Words key="e" text={text.slice(p)} />);
  return <>{out}</>;
}

/* One sentence of the class: time | what was said | one column per chosen language. */
export function Row({ seg, targets, audio, onLost, onRetry, flash, lost }) {
  const cell = (l) => {
    if (seg.unclear) return <p className="muted small"><Icon name="alert" size={13} /> Audio unclear, so it was not translated (no guessing).</p>;
    if (seg.status === 'pending') return <p className="shimmer">Translating…</p>;
    if (seg.status === 'nokey') return <p className="muted small">Translation needs the AI key (not set on this server).</p>;
    if (seg.status === 'error') return <p className="muted small">Couldn’t translate. <button className="link" onClick={() => onRetry(seg)}>Try again</button></p>;
    const v = seg.notes?.[l];
    return v ? <p lang={l} className="tr-text">{v}</p> : <p className="muted small">—</p>;
  };
  const mine = targets[0];
  return (
    <article id={'seg-' + seg.id} className={'seg-row' + (seg.unclear ? ' unclear' : '') + (flash ? ' flash' : '')} style={{ '--n': targets.length }}>
      <div className="r-time">{mmss(seg.t)}</div>
      <div className="r-said">
        <p lang="hi"><Said text={seg.text} terms={seg.terms} /></p>
        {seg.verify?.length > 0 && <p className="verify"><Icon name="alert" size={13} /> Check against the original: {seg.verify.join(', ')}</p>}
      </div>
      {targets.map((l) => <div key={l} className="r-tr" data-label={targetOf(l).label}>{cell(l)}</div>)}
      <div className="r-actions">
        {audio && <button className="mini" onClick={() => new Audio(audio).play().catch(() => {})} title="Replay what was heard"><Icon name="rewind" size={13} /> Replay</button>}
        {!seg.unclear && seg.notes?.[mine] && <button className="mini" onClick={() => speak(seg.notes[mine], mine)} title="Read the translation aloud"><Icon name="volume" size={13} /> Listen</button>}
        {!seg.unclear && seg.status === 'done' && onLost && <button className="mini" onClick={() => onLost(seg)} title="Explain this in simpler words"><Icon name="hand" size={13} /> I’m lost{lost ? '' : ''}</button>}
      </div>
      {seg.simpler && <div className="simpler"><span className="lbl">Simpler · {targetOf(mine).name}</span><p lang={mine}>{seg.simpler}</p></div>}
    </article>
  );
}

/* The answer to a spoken question, always linked back to the lesson. */
export function AnswerCard({ ask, lang, onJump, onAsk, onClose, onResume }) {
  if (!ask || ask.phase === 'idle' || ask.phase === 'hearing') return null;
  if (ask.phase === 'processing')
    return (
      <section className="answer" role="status" aria-live="polite">
        <div className="dots" aria-hidden><i /><i /><i /></div>
        <div><b>Looking through the class…</b><div className="q">“{ask.question}”</div></div>
      </section>
    );
  const a = ask.answer || {};
  const src = a.citations?.[0];
  const byTime = new Map((a.citations || []).map((c) => [c.time, c.segId]));
  return (
    <section className={'answer done' + (a.found ? '' : ' nf')} role="status" aria-live="polite">
      <div className="a-top">
        <span className="q">“{ask.question}”</span>
        <button className="icon-btn sm" onClick={onClose} aria-label="Close answer"><Icon name="x" size={15} /></button>
      </div>
      <p className="a-text">
        {String(a.text || '').split(/(\[\d\d:\d\d\])/).map((part, i) => {
          const m = part.match(/^\[(\d\d:\d\d)\]$/);
          return m && byTime.has(m[1]) ? <button key={i} className="ts" onClick={() => onJump(byTime.get(m[1]))}>{m[1]}</button> : part;
        })}
      </p>
      {a.found && src && a.via === 'llm' && <button className="source" onClick={() => onJump(src.segId)}><span className="lbl">From the class · {src.time}</span>{src.snippet}</button>}
      {a.options?.length > 0 && <div className="chips">{a.options.map((o) => <button key={o.label} className="chip" onClick={() => onAsk(o.question)}>{o.label}</button>)}</div>}
      <div className="a-foot">
        {(a.citations || []).length > 1 && a.citations.map((c) => <button key={c.segId} className={'ts' + (c.unclear ? ' warn' : '')} onClick={() => onJump(c.segId)}>{c.time}</button>)}
        {a.speak && <button className="mini" onClick={() => speak(a.speak, a.speakLang || lang)}><Icon name="volume" size={13} /> Replay</button>}
        {ask.resumeAfter && onResume && <button className="btn primary sm" onClick={onResume}><Icon name="play" size={13} /> Resume class</button>}
        <span className="via">{a.via === 'llm' ? 'AI answer from this class' : a.via === 'llm+rules' ? (a.citations?.length ? 'Not in this class · closest passage' : 'Not found in this class') : 'Built-in search (no AI)'}</span>
      </div>
    </section>
  );
}

/* Voice-first question bar: big mic, typing as a fallback. */
export function AskBar({ ask, onVoice, onText, muted, setMuted, hint, disabled }) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const ref = useRef(null);
  useEffect(() => { if (ask.err === 'unsupported' || ask.err === 'not-allowed') setTyping(true); }, [ask.err]);
  useEffect(() => { if (typing) ref.current?.focus(); }, [typing]);
  const hearing = ask.phase === 'hearing';
  return (
    <div className="askbar">
      {hearing && <p className="heard" aria-live="polite">{ask.interim || 'Listening to your question…'}</p>}
      {ask.err && !hearing && <p className="warnline" role="alert">{ask.err === 'no-speech' ? 'I didn’t hear a question. Tap the mic and try again.' : ask.err === 'unsupported' ? 'Voice questions need Chrome or Edge. You can type instead.' : 'Microphone unavailable for questions. You can type instead.'}</p>}
      <div className="askrow">
        <button className={'icon-btn' + (typing ? ' on' : '')} onClick={() => setTyping((v) => !v)} aria-label="Type a question"><Icon name="keyboard" size={19} /></button>
        <button className={'orb' + (hearing ? ' hearing' : '')} onClick={onVoice} disabled={disabled} aria-label="Ask a question by voice">
          <span className="ring" /><span className="ring r2" />
          {hearing ? <span className="bars" aria-hidden><i /><i /><i /><i /><i /></span> : <Icon name="mic" size={26} />}
        </button>
        <button className={'icon-btn' + (muted ? ' on' : '')} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn spoken answers on' : 'Mute spoken answers'}><Icon name={muted ? 'mute' : 'volume'} size={19} /></button>
      </div>
      {typing ? (
        <form className="typeform" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onText(text); setText(''); } }}>
          <input ref={ref} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a question about the class…" aria-label="Question" />
          <button className="btn primary" type="submit">Ask</button>
        </form>
      ) : (
        !hearing && !ask.err && <p className="hint center">{hint}</p>
      )}
    </div>
  );
}
