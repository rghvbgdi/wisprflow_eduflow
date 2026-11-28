import { useState, useRef, useEffect } from 'react';
import { tr } from './i18n.js';
import { post, audioUrl } from './api.js';
import { speak } from './speech.js';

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
  let ranges = [];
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

/* ---------- one transcript segment ---------- */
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
  function playOriginal() {
    if (seg.simulated || seg.via === undefined) return;
    new Audio(audioUrl(lessonId, seg.id)).play().catch(() => {});
  }
  const canReplay = !seg.simulated && seg.via && seg.via !== 'browser';

  return (
    <article id={'seg-' + seg.id} className={'seg' + (seg.unclear ? ' unclear' : '') + (flash ? ' flash' : '') + (highlight ? ' hl' : '')} aria-label={`${mmss(seg.t)}`}>
      <header className="seg-head">
        <span className="time">{mmss(seg.t)}</span>
        <span className="langtag">{seg.unclear ? '⚠ ' + t('unclear') : seg.lang === 'hi' ? 'हि' : seg.lang === 'en' ? 'EN' : 'EN+हि'}</span>
        {seg.kind && !seg.unclear && ['formula', 'example', 'step', 'homework', 'unit'].includes(seg.kind) && <span className="kind">{seg.kind}</span>}
        {lost > 0 && <span className="lostpill" title="Anonymous “I'm lost” taps">🙋 {lost} {t('lostHere')}</span>}
      </header>

      <div className="said">
        <span className="lbl">{t('teacherSaid')}</span>
        <p lang="hi"><LangText text={seg.text} terms={seg.terms} colors={colors} /></p>
      </div>

      <div className="expl">
        <span className="lbl">{seg.unclear ? t('unclear') : t('explanation')}</span>
        <p lang={lang === 'hi' ? 'hi' : 'en'}>{note}</p>
        {seg.unclear && <p className="hint">{t('unclearHelp')}</p>}
        {seg.verify?.length > 0 && <p className="verify">⚠ {t('verify')} {seg.verify.join(' · ')}</p>}
      </div>

      {!seg.unclear && <Terms terms={seg.terms} lang={lang} glossary={glossary} />}

      {simpler && (
        <div className="simpler">
          <span className="lbl">{t('simpler')}</span>
          <p>{simpler.text}</p>
        </div>
      )}

      <footer className="seg-actions">
        {!seg.unclear && <button className="btn ghost sm" onClick={() => speak(simpler?.text || note, lang)}>🔊 {t('replay')}</button>}
        {seg.unclear && (
          <button className="btn ghost sm" disabled={!canReplay} onClick={playOriginal} title={canReplay ? '' : 'The simulated demo has no recorded audio'}>
            ⏪ {canReplay ? 'Replay original audio' : 'Original audio: not recorded in demo'}
          </button>
        )}
        {!seg.unclear && <button className="btn ghost sm" disabled={busy} onClick={imLost}>🙋 {t('lost')}</button>}
      </footer>
    </article>
  );
}

/* ---------- answer card ---------- */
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
        <div className="spinner" aria-hidden />
        <div><strong>{t('processing')}</strong><div className="q">“{answer.question}”</div></div>
      </section>
    );
  const a = answer;
  return (
    <section className={'answer ' + (a.found ? 'found' : 'nf')} role="status" aria-live="polite">
      <div className="answer-top">
        <span className="lbl">{a.command ? 'Voice command' : t('answer')}</span>
        {a.question && <span className="q">“{a.question}”</span>}
        <button className="x" onClick={onDismiss} aria-label="Dismiss">✕</button>
      </div>
      <AnswerText text={a.text} citations={a.citations} onJump={onJump} />
      {a.options?.length > 0 && (
        <div className="followup">
          <span className="lbl">{t('followUp')}</span>
          <div className="chips">{a.options.map((o) => <button key={o.label} className="chip on" onClick={() => onAsk(o.question)}>{o.label}</button>)}</div>
        </div>
      )}
      {a.citations?.length > 0 && (
        <div className="cites">
          <span className="lbl">{t('checkSource')}</span>
          {a.citations.map((c) => (
            <button key={c.segId} className={'cite' + (c.unclear ? ' warn' : '')} onClick={() => onJump(c.segId)} title={c.snippet}>▸ {c.time}{c.unclear ? ' ⚠' : ''}</button>
          ))}
        </div>
      )}
      <div className="answer-actions">
        {!a.command && a.speak && <button className="btn ghost sm" onClick={() => speak(a.speak, a.speakLang || lang)}>🔊 {t('replay')}</button>}
        {canResume && <button className="btn primary sm" onClick={onResume}>▶ {t('resumeAfter')}</button>}
        {a.via && !a.command && <span className="via" title={a.note || ''}>{a.via === 'llm' ? `AI · ${(a.model || 'AI').split('/').pop()}` : a.via === 'llm+rules' ? 'AI + built-in search' : 'Built-in search (no AI key needed)'}</span>}
      </div>
      {a.note && <p className="hint">{a.note}</p>}
    </section>
  );
}

/* ---------- ask bar: voice first, text as fallback ---------- */
export function MicIcon({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v4" />
    </svg>
  );
}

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
      {hearing && <p className="interim" aria-live="polite">🎙 {ask.interim || t('asking')}</p>}
      <div className="askrow">
        <button className={'micbtn' + (hearing ? ' on' : '')} onClick={ask.askVoice} aria-pressed={hearing} aria-label={t('ask')}>
          <MicIcon /><span>{hearing ? t('asking') : t('ask')}</span>
        </button>
        <button className="btn ghost sm" onClick={() => setTyping((v) => !v)} aria-expanded={typing}>⌨ {t('typeInstead')}</button>
        <button className="btn ghost sm" onClick={() => setMuted(!muted)} aria-pressed={muted}>{muted ? '🔇 ' + t('unmute') : '🔊 ' + t('mute')}</button>
      </div>
      {typing && (
        <form className="typeform" onSubmit={submit}>
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('voiceHint').replace(/^[^:：]*[:：]\s*/, '').replace(/"/g, '')} aria-label="Question" />
          <button className="btn primary" type="submit">Ask</button>
        </form>
      )}
      {!typing && !hearing && !ask.err && <p className="hint center">{disabledHint || t('voiceHint')}</p>}
    </div>
  );
}
