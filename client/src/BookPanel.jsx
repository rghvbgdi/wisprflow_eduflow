import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post, url } from './api.js';
import { speak } from './engine.js';
import HoldMic from './HoldMic.jsx';
import SourceViewer, { Highlighted } from './SourceViewer.jsx';
import WebConsent from './WebConsent.jsx';

const SUGGEST = {
  en: ['What is the difference between speed and velocity?', 'State Newton’s third law of motion', 'What is photosynthesis?', 'Why does ice float on water?'],
  hi: ['चाल और वेग में क्या अंतर है?', 'न्यूटन का तीसरा नियम क्या है?', 'प्रकाश संश्लेषण क्या है?', 'बर्फ पानी पर क्यों तैरती है?'],
};
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

/** Student-side RAG: ask the bundled Class 9 Science textbook; if it isn't there, offer a web search (with permission). */
export default function BookPanel({ lang, rec, whisperLang, beforeVoice, onAsked, compact }) {
  const [status, setStatus] = useState(null);
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const [micMsg, setMicMsg] = useState('');
  const timer = useRef(null);

  // poll the index status until the book is ready (first run indexes ~740 passages in under a minute)
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try { const s = await get('/api/book/status'); if (!stop) { setStatus(s); if (s.status !== 'ready') timer.current = setTimeout(tick, s.status === 'indexing' ? 1500 : 5000); } }
      catch { if (!stop) { setStatus({ status: 'offline', message: 'Could not reach the server.' }); timer.current = setTimeout(tick, 5000); } }
    };
    tick();
    return () => { stop = true; clearTimeout(timer.current); };
  }, []);

  const patch = (id, p) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const ready = status?.status === 'ready';

  async function ask(q) {
    q = q.trim();
    if (!q) return;
    setText('');
    setMicMsg('');
    onAsked?.(q);
    const id = 'b' + Date.now().toString(36);
    setItems((xs) => [...xs, { id, q, phase: 'processing' }]);
    try {
      const r = await post('/api/book/ask', { question: q, lang });
      patch(id, { phase: 'answered', r });
    } catch (e) {
      patch(id, { phase: 'error', err: e.data?.state?.message || e.data?.message || 'Could not reach the server. Please try again.' });
    }
  }

  async function searchWeb(item) {
    patch(item.id, { web: { phase: 'processing' } });
    try {
      const w = await post('/api/book/web', { question: item.q, lang, consent: true });
      patch(item.id, { web: { phase: 'done', ...w } });
    } catch (e) {
      patch(item.id, { web: { phase: 'error', message: e.data?.message || 'Web search is unavailable right now.', searchLink: e.data?.searchLink, noKey: e.data?.error === 'KEY_NOT_SET' } });
    }
  }

  const chips = SUGGEST[lang] || SUGGEST.en;
  const last = items[items.length - 1];
  const earlier = items.slice(0, -1).reverse();

  return (
    <div className={'panel-body book' + (compact ? ' compact' : '')} data-tour="book">
      {!compact && <div className="book-head">
        <span className="b-ic"><Icon name="book" size={20} /></span>
        <div>
          <b>Ask your textbook</b>
          <span className="hint">NCERT Science, Class IX{ready ? ` · ${status.chunks} passages indexed` : ''}</span>
        </div>
      </div>}
      {!compact && <p className="panel-intro">Ask any question from the book, by voice or text. Answers come <b>from the book</b> with chapter and page. If it isn’t in the book, I’ll ask before searching the web.</p>}

      {status && status.status !== 'ready' && (
        <div className={'book-status ' + status.status}>
          {status.status === 'indexing' || status.status === 'starting'
            ? <><div className="dots"><i /><i /><i /></div><div><b>{status.message || 'Preparing the textbook…'}</b><div className="meter"><i style={{ width: (status.progress || 3) + '%' }} /></div><span className="hint">First run only. This takes under a minute.</span></div></>
            : <><Icon name="alert" size={18} /><div><b>The textbook isn’t available right now</b><span className="hint">{status.message}</span></div></>}
        </div>
      )}

      <HoldMic rec={rec} whisperLang={whisperLang} beforeStart={beforeVoice} label="Hold to ask the book" onText={ask}
        onError={(e) => setMicMsg(e === 'mic-blocked' ? 'Microphone is blocked for this site. Allow it, or type your question below.' : e === 'no-mic' ? 'No microphone found. Type your question below.' : 'I couldn’t hear a question. Hold the button while you speak, then release. Or type it below.')} />
      {micMsg && <p className="warnline">{micMsg}</p>}
      <form className="doubt-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type: e.g. what is Newton’s third law?" aria-label="Type your question for the book" />
        <button className="btn primary" type="submit" disabled={!ready}><Icon name="arrow" size={15} /> Ask</button>
      </form>

      {!items.length && ready && (
        <div className="suggest"><span className="lbl">Try one</span><div className="chips wrap">{chips.map((c) => <button key={c} className="chip" onClick={() => ask(c)}>{c}</button>)}</div></div>
      )}

      {last && <div className="thread latest"><BookCard item={last} lang={lang} onWeb={searchWeb} onDecline={(it) => patch(it.id, { declined: true })} /></div>}
      {earlier.length > 0 && (
        <div className="thread earlier"><span className="lbl">Earlier questions</span>{earlier.map((it) => <BookCard key={it.id} item={it} lang={lang} onWeb={searchWeb} onDecline={(x) => patch(x.id, { declined: true })} />)}</div>
      )}
    </div>
  );
}

/** One place in the book: chapter, section, page and the passage itself, with a link to open the page. */
function SourceCard({ c, first }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={'src-card' + (first ? ' first' : '')} onClick={() => setOpen(true)} title="Look inside the book at this page">
        <span className="sc-path">
          <span className="sc-ch"><Icon name="book" size={12} /> Chapter {c.chapterNumber} · {c.chapter}</span>
          {c.section && <span className="sc-sec">Section {c.sectionNumber} · {c.section}</span>}
        </span>
        <span className="sc-pg"><em>Page</em>{c.printedPage || c.page}</span>
        <span className="sc-quote"><Highlighted text={c.passage || c.snippet} find={c.snippet} /></span>
        {c.figures?.length > 0 && <span className="sc-figs">{c.figures.map((f) => <span key={f.label} className="fig-chip">▣ {f.label}</span>)}</span>}
        <span className="sc-open"><Icon name="book" size={12} /> See the full page{c.figures?.length ? ' and diagrams' : ''} <Icon name="arrow" size={11} /></span>
      </button>
      {open && <SourceViewer cite={c} onClose={() => setOpen(false)} />}
    </>
  );
}
const Sources = ({ cites, label = 'Where this is in your book' }) => (
  <div className="src-list"><span className="lbl">{label}</span>{cites.map((c, i) => <SourceCard key={c.n + '-' + c.page} c={c} first={i === 0} />)}</div>
);

function BookCard({ item, lang, onWeb, onDecline }) {
  if (item.phase === 'processing')
    return <div className="doubt processing"><div className="dots"><i /><i /><i /></div><div><b>Looking in your book…</b><p className="q">“{item.q}”</p></div></div>;
  if (item.phase === 'error')
    return <div className="doubt warn"><div className="d-head"><span className="d-tag warn">Couldn’t answer</span><span className="q">“{item.q}”</span></div><p className="a-text">{item.err}</p></div>;
  const r = item.r;

  if (r.inBook) {
    return (
      <div className="doubt ok" data-tour="book-answer">
        <div className="d-head"><span className="d-tag ok">From your book</span><span className="q">“{item.q}”</span></div>
        {r.text ? <p className="a-text">{r.text}</p> : <p className="a-text muted">{r.note}</p>}
        {r.text && <button className="mini listen" onClick={() => speak(r.text, lang)} aria-label="Read this answer aloud"><Icon name="volume" size={13} /> Listen</button>}
        <Sources cites={r.citations || []} label={r.text ? 'Where this is in your book' : 'Most relevant passages'} />
        {r.rewrote && <span className="hint">Searched the book for: “{r.query}”</span>}
      </div>
    );
  }

  return (
    <div className="doubt gen" data-tour="book-answer">
      <div className="d-head"><span className="d-tag warn">Not in your book</span><span className="q">“{item.q}”</span></div>
      <p className="a-text">{r.notInBook}</p>
      {r.closest?.length > 0 && (
        <Sources cites={r.closest} label="Closest in the book" />
      )}

      <WebConsent question={item.q} lang={lang} />
    </div>
  );
}
