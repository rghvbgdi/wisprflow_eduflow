import { useState, useRef, useEffect } from 'react';
import { tr } from './i18n.js';
import { post, audioUrl } from './api.js';
import { speak } from './speech.js';
import Icon from './Icon.jsx';

/* ---------- text with code-switch colouring + protected terms ---------- */
const hasDev = (w) => /[\u0900-\u097F]/.test(w);
const hasLat = (w) => /[A-Za-z]/.test(w);

function Words({ text, colors }) {
  return text.split(/(\s+)/).map((w, i) => {
    if (!colors || !w.trim()) return w;
    const cls = hasDev(w) ? 'tk-hi' : hasLat(w) ? 'tk-en' : '';
    return cls ? <span key={i} className={cls}>{w}</span> : w;
  });
}

export function LangText({ text = '', terms = [], colors = true }) {
  const low = text.toLowerCase();
  const ranges = [];
  for (const t of terms) {
    const i = low.indexOf(t.toLowerCase());
    if (i >= 0) ranges.push([i, i + t.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] < last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const out = [];
  let p = 0;
  merged.forEach(([a, b], k) => {
    if (a > p) out.push(<Words key={'w' + k} text={text.slice(p, a)} colors={colors} />);
    out.push(<mark key={'m' + k} className="term" title="Kept in original form">{text.slice(a, b)}</mark>);
    p = b;
  });
  if (p < text.length) out.push(<Words key="end" text={text.slice(p)} colors={colors} />);
  return <>{out}</>;
}

/** Share of Hindi vs English words in one passage: makes code-switching visible at a glance. */
export function MixBar({ text }) {
  const words = text.split(/\s+/);
  const hi = words.filter(hasDev).length;
  const en = words.filter((w) => !hasDev(w) && hasLat(w)).length;
  const total = hi + en;
  if (!total) return null;
  const hp = Math.round((hi / total) * 100);
  return (
    <span className="mixbar" title={`${hp}% हिन्दी · ${100 - hp}% English`} role="img" aria-label={`${hp}% Hindi, ${100 - hp}% English`}>
      <i className="m-hi" style={{ width: hp + '%' }} /><i className="m-en" style={{ width: 100 - hp + '%' }} />
    </span>
  );
}

function Clarity({ conf, unclear }) {
  const n = unclear ? 1 : conf >= 0.85 ? 3 : conf >= 0.6 ? 2 : 1;
  return (
    <span className={'clarity c' + n + (unclear ? ' bad' : '')} title={`Recognition confidence ${Math.round((conf || 0) * 100)}%. Never perfect, so check the source when it matters.`} role="img" aria-label={`Confidence ${n} of 3`}>
      <i /><i /><i />
    </span>
  );
}

export function Terms({ terms = [], lang, glossary = [] }) {
  const [open, setOpen] = useState(null);
  if (!terms.length) return null;
  const def = (t) => glossary.find((g) => g.term.toLowerCase() === t.toLowerCase())?.[lang];
  return (
    <div className="terms">
      <div className="chips">
        {terms.map((t) => (
          <button key={t} className={'chip term-chip' + (open === t ? ' on' : '')} onClick={() => setOpen(open === t ? null : t)} aria-expanded={open === t}>{t}</button>
        ))}
      </div>
      {open && <p className="term-def">{def(open) || (lang === 'hi' ? 'यह शब्द मूल रूप में रखा गया है।' : 'Kept in its original form for accuracy.')}</p>}
    </div>
  );
}

/* ---------- one transcript passage (timeline rail layout) ---------- */
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export function SegmentCard({ seg, lessonId, lang, glossary, lost = 0, flash, colors, muted, sendLost = true, highlight }) {
  const t = tr(lang);
  const [simpler, setSimpler] = useState(null);
  const [busy, setBusy] = useState(false);
  const note = seg.notes?.[lang] || seg.notes?.en || '';

  async function imLost() {
    setBusy(true);
    if (sendLost) post(`/api/lessons/${lessonId}/lost`, { segId: seg.id }).catch(() => {});
    try {
      const r = await post(`/api/lessons/${lessonId}/simplify`, { segId: seg.id, lang });
      setSimpler(r);
      if (!muted) speak(r.text, lang);
    } catch {
      setSimpler({ text: seg.simple?.[lang] || note, via: 'rules' });
    }
    setBusy(false);
  }
  const canReplay = !seg.simulated && seg.via && seg.via !== 'browser';

  return (
    <article id={'seg-' + seg.id} className={'seg' + (seg.unclear ? ' unclear' : '') + (flash ? ' flash' : '') + (highlight ? ' hl' : '')} aria-label={mmss(seg.t)}>
      <div className="rail"><span className="time">{mmss(seg.t)}</span><i className="line" /></div>
      <div className="body">
        <div className="meta-row">
          {seg.unclear ? <span className="tag warn"><Icon name="alert" size={13} /> {t('unclear')}</span> : <MixBar text={seg.text} />}
          {seg.kind && !seg.unclear && ['formula', 'example', 'step', 'homework', 'unit'].includes(seg.kind) && <span className="tag">{seg.kind}</span>}
          <Clarity conf={seg.conf} unclear={seg.unclear} />
          {lost > 0 && <span className="tag err" title="Anonymous “I'm lost” taps"><Icon name="hand" size={13} /> {lost} {t('lostHere')}</span>}
        </div>

        <p className="expl" lang={lang === 'hi' ? 'hi' : 'en'}>{note}</p>
        {seg.unclear && <p className="hint">{t('unclearHelp')}</p>}
        {seg.verify?.length > 0 && <p className="verify"><Icon name="alert" size={14} /> {t('verify')} {seg.verify.join(' · ')}</p>}

        {!seg.unclear && <Terms terms={seg.terms} lang={lang} glossary={glossary} />}

        <p className="said" lang="hi"><span className="lbl">{t('teacherSaid')}</span><LangText text={seg.text} terms={seg.terms} colors={colors} /></p>

        {simpler && (
          <div className="simpler"><span className="lbl">{t('simpler')}</span><p>{simpler.text}</p></div>
        )}

        <div className="seg-actions">
          {!seg.unclear && <button className="pill-btn" onClick={() => speak(simpler?.text || note, lang)}><Icon name="volume" size={15} /> {t('replay')}</button>}
          {!seg.unclear && <button className="pill-btn" disabled={busy} onClick={imLost}><Icon name="hand" size={15} /> {t('lost')}</button>}
          {seg.unclear && (
            <button className="pill-btn" disabled={!canReplay} onClick={() => new Audio(audioUrl(lessonId, seg.id)).play().catch(() => {})} title={canReplay ? '' : 'The simulated demo has no recorded audio'}>
              <Icon name="rewind" size={15} /> {canReplay ? 'Replay original audio' : 'Original audio: not recorded in demo'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/* ---------- answer sheet ---------- */
function AnswerText({ text, citations, onJump }) {
  const byTime = new Map((citations || []).map((c) => [c.time, c.segId]));
  return (
    <p className="answer-text">
      {String(text).split(/(\[\d\d:\d\d\])/).map((part, i) => {
        const m = part.match(/^\[(\d\d:\d\d)\]$/);
        if (m && byTime.has(m[1])) return <button key={i} className="cite inline" onClick={() => onJump(byTime.get(m[1]))}>{m[1]}</button>;
        return part;
      })}
    </p>
  );
}

export function AnswerCard({ phase, answer, lang, onJump, onResume, canResume, onAsk, onDismiss }) {
  const t = tr(lang);
  if (phase === 'idle' || !answer) return null;
  if (phase === 'processing')
    return (
      <section className="answer processing" role="status" aria-live="polite">
        <div className="shimmer-dots" aria-hidden><i /><i /><i /></div>
        <div><strong>{t('processing')}</strong><div className="q">“{answer.question}”</div></div>
      </section>
    );
  const a = answer;
  const src = a.citations?.[0];
  return (
    <section className={'answer ' + (a.found ? 'found' : 'nf')} role="status" aria-live="polite">
      <div className="answer-top">
        <span className="lbl">{a.command ? 'Voice command' : t('answer')}</span>
        {a.question && <span className="q">“{a.question}”</span>}
        <button className="icon-btn" onClick={onDismiss} aria-label="Dismiss"><Icon name="x" size={16} /></button>
      </div>
      <AnswerText text={a.text} citations={a.citations} onJump={onJump} />
      {a.found && src && a.via === 'llm' && (
        <button className="source" onClick={() => onJump(src.segId)} title="Jump to this passage">
          <span className="lbl">Source · {src.time}</span>{src.snippet}
        </button>
      )}
      {a.options?.length > 0 && (
        <div className="followup">
          <span className="lbl">{t('followUp')}</span>
          <div className="chips">{a.options.map((o) => <button key={o.label} className="chip on" onClick={() => onAsk(o.question)}>{o.label}</button>)}</div>
        </div>
      )}
      {a.citations?.length > 0 && !(a.via === 'llm' && a.citations.length === 1) && (
        <div className="cites">
          <span className="lbl">{t('checkSource')}</span>
          {a.citations.map((c) => (
            <button key={c.segId} className={'cite' + (c.unclear ? ' warn' : '')} onClick={() => onJump(c.segId)} title={c.snippet}>{c.time}{c.unclear ? ' !' : ''}</button>
          ))}
        </div>
      )}
      <div className="answer-actions">
        {!a.command && a.speak && <button className="pill-btn" onClick={() => speak(a.speak, a.speakLang || lang)}><Icon name="volume" size={15} /> {t('replay')}</button>}
        {canResume && <button className="pill-btn solid" onClick={onResume}><Icon name="play" size={14} /> {t('resumeAfter')}</button>}
        {a.via && !a.command && <span className="via" title={a.note || ''}>{a.via === 'llm' ? `AI · ${(a.model || 'AI').split('/').pop()}` : a.via === 'llm+rules' ? 'AI + built-in search' : 'Built-in search · no key needed'}</span>}
      </div>
      {a.note && <p className="hint">{a.note}</p>}
    </section>
  );
}

/* ---------- ask bar: a voice orb first, text as a fallback ---------- */
export function MicIcon({ size = 26 }) { return <Icon name="mic" size={size} />; }

export function AskBar({ lang, ask, muted, setMuted, disabledHint }) {
  const t = tr(lang);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const hearing = ask.phase === 'hearing';
  useEffect(() => { if (ask.err === 'unsupported' || ask.err === 'mic') setTyping(true); }, [ask.err]);
  useEffect(() => { if (typing) inputRef.current?.focus(); }, [typing]);
  const submit = (e) => { e.preventDefault(); ask.submit(text); setText(''); };

  return (
    <div className="askbar">
      {ask.err && (
        <p className="warnline" role="alert">
          {ask.err === 'nospeech' ? (lang === 'hi' ? 'कुछ सुनाई नहीं दिया। फिर से टैप करें।' : "I didn't hear anything. Tap the mic and try again.") : ask.err === 'unsupported' ? t('speechUnsupported') : t('micBlocked')}
        </p>
      )}
      {hearing && <p className="interim" aria-live="polite">{ask.interim || t('asking')}</p>}
      <div className="askrow">
        <button className={'icon-btn lg' + (typing ? ' on' : '')} onClick={() => setTyping((v) => !v)} aria-expanded={typing} aria-label={t('typeInstead')} title={t('typeInstead')}><Icon name="keyboard" size={20} /></button>
        <button className={'orb' + (hearing ? ' hearing' : '')} onClick={ask.askVoice} aria-pressed={hearing} aria-label={t('ask')}>
          <span className="ring r1" /><span className="ring r2" />
          {hearing ? <span className="bars" aria-hidden><i /><i /><i /><i /><i /></span> : <Icon name="mic" size={28} />}
        </button>
        <button className={'icon-btn lg' + (muted ? ' on' : '')} onClick={() => setMuted(!muted)} aria-pressed={muted} aria-label={muted ? t('unmute') : t('mute')} title={muted ? t('unmute') : t('mute')}><Icon name={muted ? 'mute' : 'volume'} size={20} /></button>
      </div>
      {typing && (
        <form className="typeform" onSubmit={submit}>
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={lang === 'hi' ? 'अपना सवाल लिखें…' : 'Type your question…'} aria-label="Question" />
          <button className="btn primary" type="submit">Ask</button>
        </form>
      )}
      {!typing && !hearing && !ask.err && <p className="hint center">{disabledHint || t('voiceHint')}</p>}
    </div>
  );
}
