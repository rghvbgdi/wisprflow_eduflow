import { useState } from 'react';
import Icon from './Icon.jsx';
import { post } from './api.js';
import { speak } from './engine.js';
import { mmss } from './ui.jsx';
import { TYPE_LABEL, pick, NOTICE_LABEL } from './formula.js';
import HoldMic from './HoldMic.jsx';
import WebConsent from './WebConsent.jsx';

export const SUGGESTED = {
  en: ['What did I miss in the last 2 minutes?', 'Explain the last formula simply', 'Explain the last example step by step', 'Summarise the class so far'],
  hi: ['पिछले 2 मिनट में क्या छूट गया?', 'आखिरी formula आसान भाषा में समझाओ', 'आखिरी example step by step समझाओ', 'अब तक का सारांश बताओ'],
};

/* ---------------- Doubts ---------------- */
export function DoubtPanel({ live, held, onHold, onResume, doubts, onAsk, rec, whisperLang, beforeVoice, onJump, lang, canHold = true, guidedChip }) {
  const [text, setText] = useState('');
  const [micMsg, setMicMsg] = useState('');
  const chips = SUGGESTED[lang] || SUGGESTED.en;
  const send = (q) => { q = q.trim(); if (q) { setMicMsg(''); onAsk(q); setText(''); } };
  return (
    <div className="panel-body" data-tour="doubts">
      {canHold && held && (
        <div className="held-bar"><span><Icon name="mute" size={14} /> Class mic off</span><button className="btn primary sm" onClick={onResume}><Icon name="mic" size={13} /> Resume</button></div>
      )}
      <HoldMic rec={rec} whisperLang={whisperLang} beforeStart={beforeVoice} onText={send}
        onError={(e) => setMicMsg(e === 'mic-blocked' ? 'Microphone is blocked for this site. Allow it from the icon left of the address bar, or type your doubt below.' : e === 'no-mic' ? 'No microphone found. Type your doubt below.' : 'I couldn’t hear a question. Hold the button while you speak, then release. Or type it below.')} />
      {micMsg && <p className="warnline">{micMsg}</p>}
      <form className="doubt-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type it: e.g. what is a in F = m × a?" aria-label="Type your doubt" />
        <button className="btn primary" type="submit"><Icon name="arrow" size={15} /> Ask</button>
      </form>
      {!doubts.length && <p className="empty-note">Answers from your class appear here, with the time.</p>}
      {doubts.length > 0 && (
        <div className="thread latest">
          <DoubtCard d={doubts[doubts.length - 1]} lang={lang} onJump={onJump} />
        </div>
      )}
      <div className="suggest">
        <span className="lbl">Try</span>
        <div className="chips wrap">{chips.map((c, i) => <button key={c} className={'chip' + (guidedChip && i === 0 ? ' pulse' : '')} data-tour={i === 0 ? 'chip' : undefined} onClick={() => send(c)}>{c}</button>)}</div>
      </div>
      {doubts.length > 1 && (
        <div className="thread earlier">
          <span className="lbl">Earlier doubts</span>
          {doubts.slice(0, -1).reverse().map((d) => <DoubtCard key={d.id} d={d} lang={lang} onJump={onJump} />)}
        </div>
      )}
    </div>
  );
}

export function DoubtCard({ d, lang, onJump }) {
  if (d.phase === 'processing') return <div className="doubt processing"><div className="dots"><i /><i /><i /></div><div><b>Looking through the class…</b><p className="q">“{d.q}”</p></div></div>;
  const a = d.answer || {};
  const byTime = new Map((a.citations || []).map((c) => [c.time, c.segId]));
  const tag = a.via === 'command' ? ['ok', 'Done'] : a.found ? ['ok', 'From the class'] : a.general ? ['gen', 'Not taught in this class · general explanation'] : ['warn', 'Not found in this class'];
  return (
    <div className={'doubt ' + tag[0]} data-tour="answer">
      <div className="d-head"><span className={'d-tag ' + tag[0]}>{tag[1]}</span><span className="q">“{d.q}”</span></div>
      <p className="a-text">
        {String(a.text || '').split(/(\[\d\d:\d\d\])/).map((part, i) => {
          const m = part.match(/^\[(\d\d:\d\d)\]$/);
          return m && byTime.has(m[1]) ? <button key={i} className="ts" onClick={() => onJump(byTime.get(m[1]))}>{m[1]}</button> : part;
        })}
      </p>
      {(a.citations || []).length > 0 && (
        <div className="d-src">
          <span className="lbl">{a.found ? 'Said in class at' : 'Closest part of the class'}</span>
          {a.citations.map((c) => <button key={c.segId} className={'ts'} onClick={() => onJump(c.segId)} title={c.snippet}><Icon name="play" size={10} /> {c.time}</button>)}
        </div>
      )}
      {!a.found && a.via !== 'command' && <WebConsent question={d.q} lang={lang} intro="The teacher hasn’t covered this. Search the web instead?" />}
      {a.text && a.via !== 'command' && <button className="mini listen" onClick={() => speak(String(a.text).replace(/\[(\d\d:\d\d)\]/g, '$1'), a.speakLang || lang)} aria-label="Read this answer aloud"><Icon name="volume" size={13} /> Listen</button>}
    </div>
  );
}

/* ---------------- Formula board ---------------- */
export function FormulaBoard({ formulas, segments = [], lang, onJump, onAsk, compact }) {
  const bk = (f) => f.uses.map((u) => segments.find((s) => s.id === u.segId)?.book).find((b) => b?.match);
  if (!formulas.length)
    return <div className="panel-body" data-tour="formulas"><p className="panel-intro">When the teacher states or uses a formula, it is pinned here with <b>what each symbol means</b>, its <b>unit</b>, and <b>every worked example</b>, linked to the moment it was said.</p><p className="empty-note">Try saying: “F equals m into a” or “V equals I into R”.</p></div>;
  return (
    <div className="panel-body" data-tour="formulas">
      {!compact && <p className="panel-intro">Each formula with its symbols, units and every place it was used. Tap a time to jump back.</p>}
      {formulas.map((f) => (
        <div key={f.key} className="fcard">
          <div className="f-top"><div className="f-name">{f.name}</div>{bk(f) && <span className="f-book" title={bk(f).snippet}><Icon name="book" size={11} /> Ch {bk(f).chapterNumber}{bk(f).section ? ` · §${bk(f).sectionNumber} ${bk(f).section}` : ''} · p. {bk(f).printedPage || bk(f).page}</span>}</div>
          <div className="f-expr">{f.expr}</div>
          {f.vars.length > 0 && (
            <table className="f-vars"><tbody>
              {f.vars.map((v) => <tr key={v.sym}><td className="f-sym">{v.sym}</td><td>{pick(v.meaning, lang)}</td><td className="f-unit">{v.unit}</td></tr>)}
            </tbody></table>
          )}
          <div className="f-uses">
            <span className="lbl">Used in class</span>
            {f.uses.map((u) => (
              <button key={u.segId} className={'f-use ' + u.type} onClick={() => onJump(u.segId)}>
                <span className="ts">{mmss(u.t)}</span><span className="f-type">{TYPE_LABEL[u.type] || u.type}</span>
                {u.type !== 'definition' && <code>{u.expr}</code>}
              </button>
            ))}
          </div>
          {onAsk && <button className="mini" onClick={() => onAsk(`Explain the formula ${f.expr} simply, with what each symbol means`)}><Icon name="sparkle" size={12} /> Explain this formula</button>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Key terms ---------------- */
export function TermsPanel({ terms, lang, onOpen }) {
  const [open, setOpen] = useState(null);
  const [defs, setDefs] = useState({});
  async function pickTerm(t) {
    setOpen((o) => (o === t ? null : t));
    onOpen?.(t);
    if (defs[t] !== undefined) return;
    setDefs((d) => ({ ...d, [t]: '…' }));
    try { const r = await post('/api/define', { term: t, lang }); setDefs((d) => ({ ...d, [t]: r.meaning || 'The meaning needs the AI key.' })); }
    catch { setDefs((d) => ({ ...d, [t]: 'Could not load the meaning.' })); }
  }
  return (
    <div className="panel-body" data-tour="terms">
      <p className="panel-intro">Subject words from the class. Tap one for its meaning in your language.</p>
      {!terms.length && <p className="empty-note">Key terms appear here as the class goes on.</p>}
      <div className="chips wrap">{terms.map((t) => <button key={t} className={'chip term' + (open === t ? ' on' : '')} onClick={() => pickTerm(t)}>{t}</button>)}</div>
      {open && <p className="def"><b>{open}</b> {defs[open]}</p>}
    </div>
  );
}

/* ---------------- Important: homework, tests, deadlines + starred lines ---------------- */
const NOTICE_ICON = { homework: 'book', test: 'alert', deadline: 'alert', important: 'sparkle' };
export function ImportantPanel({ segments, lang, onJump, onUnmark, compact }) {
  const notices = segments.filter((s) => s.notice);
  const marked = segments.filter((s) => s.marked);
  return (
    <div className="panel-body" data-tour="important">
      {!compact && <p className="panel-intro">Homework, tests and deadlines <b>said out loud</b> are caught automatically, along with every starred line.</p>}
      <div className="imp-group">
        <span className="lbl">Homework &amp; announcements</span>
        {!notices.length && <p className="empty-note">Try saying: “For homework, solve questions 3 and 4 on page 112.”</p>}
        {notices.map((s) => (
          <button key={s.id} className={'notice ' + s.notice.type} onClick={() => onJump(s.id)}>
            <span className="n-ic"><Icon name={NOTICE_ICON[s.notice.type] || 'book'} size={15} /></span>
            <span className="n-body"><b>{NOTICE_LABEL[s.notice.type] || 'Note'}</b><span>{s.notice.text}</span></span>
            <span className="ts">{mmss(s.t)}</span>
          </button>
        ))}
      </div>
      <div className="imp-group">
        <span className="lbl">Starred lines</span>
        {!marked.length && <p className="empty-note">Tap ☆ Mark on any line, or say “this is important for the exam”.</p>}
        {marked.map((s) => (
          <div key={s.id} className="mark-item">
            <button className="ts" onClick={() => onJump(s.id)}>{mmss(s.t)}</button>
            <span>{s.autoMarked && <em className="auto">teacher said important · </em>}{s.notes?.[lang] || s.text}</span>
            {onUnmark && <button className="icon-btn sm" onClick={() => onUnmark(s.id)} aria-label="Remove star"><Icon name="x" size={12} /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}
