import Icon from './Icon.jsx';
import { speak } from './engine.js';
import { targetOf } from './langs.js';
import { NOTICE_LABEL } from './formula.js';
import { LineBook } from './BookFollow.jsx';
import { LineDiagram } from './Diagram.jsx';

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
export function Row({ seg, targets, audio, onLost, onRetry, onMark, flash, onFind, bookReady, onDraw, aiReady }) {
  const cell = (l) => {
    if (seg.status === 'pending') return <p className="shimmer">Translating…</p>;
    if (seg.status === 'nokey') return <p className="muted small">Translation needs the AI key (not set on this server).</p>;
    if (seg.status === 'error') return <p className="muted small">Couldn’t translate. <button className="link" onClick={() => onRetry(seg)}>Try again</button></p>;
    const v = seg.notes?.[l];
    return v ? <p lang={l} className="tr-text">{v}</p> : <p className="muted small">—</p>;
  };
  const mine = targets[0];
  return (
    <article id={'seg-' + seg.id} className={'seg-row' + (flash ? ' flash' : '') + (seg.marked ? ' marked' : '')} style={{ '--n': targets.length }}>
      <div className="r-time">{mmss(seg.t)}{seg.marked && <span className="star-on" title="Marked important">★</span>}</div>
      <div className="r-said">
        {seg.notice && <span className={'flag-notice ' + seg.notice.type}><Icon name="book" size={11} /> {NOTICE_LABEL[seg.notice.type] || 'Note'}</span>}
        {seg.formula && <span className={'flag-formula ' + seg.formula.type}>∑ {seg.formula.type === 'example' ? 'Worked example' : seg.formula.type === 'rearranged' ? 'Formula rearranged' : seg.formula.type === 'unit' ? 'Units' : 'Formula'} · <code>{seg.formula.expr}</code></span>}
        <p lang="hi"><Said text={seg.text} terms={seg.terms} /></p>
        {seg.verify?.length > 0 && <p className="verify"><Icon name="alert" size={13} /> Check against the original: {seg.verify.join(', ')}</p>}
      </div>
      {targets.map((l) => <div key={l} className="r-tr" data-label={targetOf(l).label}>{cell(l)}</div>)}
      <div className="r-actions">
        {onMark && <button className={'mini' + (seg.marked ? ' on' : '')} onClick={() => onMark(seg.id)} title="Mark as important for revision">{seg.marked ? '★ Marked' : '☆ Mark'}</button>}
        {audio && <button className="mini" onClick={() => new Audio(audio).play().catch(() => {})} title="Replay what was heard"><Icon name="rewind" size={13} /> Replay audio</button>}
        {seg.notes?.[mine] && <button className="mini" onClick={() => speak(seg.notes[mine], mine)} title="Read the translation aloud"><Icon name="volume" size={13} /> Listen</button>}
        {seg.status === 'done' && onLost && <button className="mini" onClick={() => onLost(seg)} title="Explain this in simpler words"><Icon name="hand" size={13} /> I’m lost</button>}
      </div>
      {(onFind || seg.diagram) && <div className="line-tools">{onFind && <LineBook seg={seg} onFind={onFind} ready={bookReady} lang={mine} />}<LineDiagram seg={seg} onDraw={onDraw} ready={aiReady} time={mmss(seg.t)} /></div>}
      {seg.simpler && <div className="simpler"><span className="lbl">Simpler · {targetOf(mine).name}</span><p lang={mine}>{seg.simpler}</p></div>}
    </article>
  );
}
