import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post, url } from './api.js';
import { speak } from './engine.js';
import HoldMic from './HoldMic.jsx';

const SUGGEST = {
  en: ['What is the difference between speed and velocity?', 'State Newton’s third law of motion', 'What is photosynthesis?', 'Why does ice float on water?'],
  hi: ['चाल और वेग में क्या अंतर है?', 'न्यूटन का तीसरा नियम क्या है?', 'प्रकाश संश्लेषण क्या है?', 'बर्फ पानी पर क्यों तैरती है?'],
};
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const pageLabel = (c) => `Ch ${c.chapterNumber} · ${c.chapter} · p. ${c.printedPage || c.page}`;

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
      <div className="book-head">
        <span className="b-ic"><Icon name="book" size={20} /></span>
        <div>
          <b>Ask your textbook</b>
          <span className="hint">NCERT Science, Class IX{ready ? ` · ${status.chunks} passages indexed` : ''}</span>
        </div>
      </div>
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

function Cites({ cites }) {
  return (
    <div className="d-src">
      <span className="lbl">In your book</span>
      {cites.map((c) => (
        <a key={c.n + '-' + c.page} className="cite-link" href={url(c.url)} target="_blank" rel="noreferrer" title={c.snippet}>
          <Icon name="book" size={11} /> {pageLabel(c)} <Icon name="arrow" size={10} />
        </a>
      ))}
    </div>
  );
}

function BookCard({ item, lang, onWeb, onDecline }) {
  if (item.phase === 'processing')
    return <div className="doubt processing"><div className="dots"><i /><i /><i /></div><div><b>Looking in your book…</b><p className="q">“{item.q}”</p></div></div>;
  if (item.phase === 'error')
    return <div className="doubt warn"><div className="d-head"><span className="d-tag warn">Couldn’t answer</span><span className="q">“{item.q}”</span></div><p className="a-text">{item.err}</p></div>;
  const r = item.r;
  const src = r.citations?.[0];

  if (r.inBook) {
    return (
      <div className="doubt ok" data-tour="book-answer">
        <div className="d-head"><span className="d-tag ok">From your book</span><span className="q">“{item.q}”</span></div>
        {r.text ? <p className="a-text">{r.text}</p> : <p className="a-text muted">{r.note}</p>}
        {r.text && src && <blockquote className="source"><span className="lbl">{pageLabel(src)}</span>{src.snippet}</blockquote>}
        {!r.text && r.citations?.map((c) => <blockquote key={c.n} className="source"><span className="lbl">{pageLabel(c)}</span>{c.snippet}</blockquote>)}
        <Cites cites={r.citations || []} />
        {r.text && <button className="mini listen" onClick={() => speak(r.text, lang)} aria-label="Read this answer aloud"><Icon name="volume" size={13} /> Listen</button>}
        {r.rewrote && <span className="hint">Searched the book for: “{r.query}”</span>}
      </div>
    );
  }

  const w = item.web;
  return (
    <div className="doubt gen" data-tour="book-answer">
      <div className="d-head"><span className="d-tag warn">Not in your book</span><span className="q">“{item.q}”</span></div>
      <p className="a-text">{r.notInBook}</p>
      {r.closest?.length > 0 && (
        <div className="d-src"><span className="lbl">Closest in the book</span>{r.closest.map((c) => <a key={c.n} className="cite-link" href={url(c.url)} target="_blank" rel="noreferrer" title={c.snippet}><Icon name="book" size={11} /> {pageLabel(c)} <Icon name="arrow" size={10} /></a>)}</div>
      )}

      {!w && !item.declined && (
        <div className="consent" role="group" aria-label="Search the web?">
          <p><Icon name="globe" size={15} /> <b>Want me to search the web for this?</b> Results won’t be from your textbook.</p>
          <div className="row">
            {r.web
              ? <button className="btn primary sm" onClick={() => onWeb(item)}><Icon name="search" size={14} /> Yes, search the web</button>
              : <a className="btn primary sm" href={r.searchLink} target="_blank" rel="noreferrer"><Icon name="search" size={14} /> Yes, open a web search</a>}
            <button className="btn sm" onClick={() => onDecline(item)}>No, thanks</button>
          </div>
          {!r.web && <p className="hint">Built-in web search needs a TAVILY_API_KEY on the server, so this opens a normal search in a new tab instead.</p>}
        </div>
      )}
      {item.declined && !w && <p className="hint">OK, I won’t search the web. You can ask your teacher, or rephrase the question.</p>}

      {w?.phase === 'processing' && <div className="web-proc"><div className="dots"><i /><i /><i /></div> Searching the web…</div>}
      {w?.phase === 'error' && (
        <div className="web-res"><p className="warnline">{w.message}</p>{w.searchLink && <a className="btn sm" href={w.searchLink} target="_blank" rel="noreferrer"><Icon name="search" size={14} /> Open a web search</a>}</div>
      )}
      {w?.phase === 'done' && (
        <div className="web-res">
          <span className="d-tag gen">From the web, not your textbook</span>
          {w.text ? <p className="a-text">{w.text}</p> : <p className="a-text muted">{w.note || 'Here are the top web results.'}</p>}
          <div className="web-src">
            <span className="lbl">Sources, tap to open</span>
            {w.sources?.slice(0, 4).map((s) => (
              <a key={s.url} className="web-link" href={s.url} target="_blank" rel="noreferrer"><b>{s.title || host(s.url)}</b><span>{host(s.url)}</span><Icon name="arrow" size={13} /></a>
            ))}
          </div>
          {w.text && <button className="mini listen" onClick={() => speak(w.text, lang)} aria-label="Read this answer aloud"><Icon name="volume" size={13} /> Listen</button>}
        </div>
      )}
    </div>
  );
}
