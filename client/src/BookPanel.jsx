import { t } from './i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { speak } from './engine.js';
import HoldMic from './HoldMic.jsx';
import { Highlighted, useOpenPage } from './SourceViewer.jsx';
import WebConsent from './WebConsent.jsx';
import AdaptBox from './AdaptBox.jsx';

const SUGGEST = {
  en: ['What is the difference between speed and velocity?', 'State Newton’s third law of motion', 'What is photosynthesis?', 'Why does ice float on water?'],
  hi: ['चाल और वेग में क्या अंतर है?', 'न्यूटन का तीसरा नियम क्या है?', 'प्रकाश संश्लेषण क्या है?', 'बर्फ पानी पर क्यों तैरती है?'],
};
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

/** Student-side RAG: ask the bundled Class 9 Science textbook; if it isn't there, offer a web search (with permission). */
export default function BookPanel({ lang, rec, whisperLang, beforeVoice, onAsked, compact, scope }) {
  const [status, setStatus] = useState(null);
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const [micMsg, setMicMsg] = useState('');
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState('');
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

  const patch = (id, p) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x)));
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
      const r = await post('/api/book/ask', { question: q, lang, scope });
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
          <b>{t("Ask your textbook")}</b>
          <span className="hint">NCERT Science, Class IX{ready ? ` · ${status.chunks} passages indexed` : ''}</span>
        </div>
      </div>}
      {!compact && <p className="panel-intro">{t("Ask any question from the book, by voice or text. Answers come")} <b>{t("from the book")}</b> {t("with chapter and page. If it isn’t in the book, I’ll ask before searching the web.")}</p>}

      {status && status.status !== 'ready' && (
        <div className={'book-status ' + status.status}>
          {status.status === 'indexing' || status.status === 'starting'
            ? <><div className="dots"><i /><i /><i /></div><div><b>{t(status.message || 'Preparing the textbook…')}</b><div className="meter"><i style={{ width: (status.progress || 3) + '%' }} /></div><span className="hint">{t("First run only. This takes under a minute.")}</span></div></>
            : <><Icon name="alert" size={18} /><div><b>{t("The textbook isn’t available right now")}</b><span className="hint">{t(status.message)}</span></div></>}
        </div>
      )}

      <form className="doubt-form" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={listening ? live : text} readOnly={listening} onChange={(e) => setText(e.target.value)} placeholder={listening ? t('Listening…') : t('Ask your textbook, or tap the mic')} aria-label={t("Ask your textbook")} />
        <HoldMic icon rec={rec} whisperLang={whisperLang} beforeStart={beforeVoice} label={t("Tap to speak, tap again to send")} onText={ask} onState={(st, lv) => { setListening(st !== 'idle'); setLive(lv || (st === 'transcribing' ? '…' : '')); }}
          onError={(e) => setMicMsg(t(e === 'mic-blocked' ? 'Microphone is blocked for this site. Allow it, or type below.' : e === 'no-mic' ? 'No microphone found. Type below.' : 'I couldn’t hear a question. Tap the mic, speak, tap again. Or type it.'))} />
        <button className="btn primary send" type="submit" disabled={!ready || !text.trim()} aria-label={t("Ask")}><Icon name="arrow" size={16} /></button>
      </form>
      {micMsg && <p className="warnline">{micMsg}</p>}
      {!items.length && ready && (
        <div className="suggest"><span className="lbl">{t("Try one")}</span><div className="chips wrap">{chips.map((c) => <button key={c} className="chip" onClick={() => ask(c)}>{t(c)}</button>)}</div></div>
      )}

      {last && <div className="thread latest"><BookCard item={last} lang={lang} onWeb={searchWeb} patchItem={patch} onDecline={(it) => patch(it.id, { declined: true })} /></div>}
      {earlier.length > 0 && (
        <div className="thread earlier"><span className="lbl">{t("Earlier questions")}</span>{earlier.map((it) => <BookCard key={it.id} item={it} lang={lang} onWeb={searchWeb} patchItem={patch} onDecline={(x) => patch(x.id, { declined: true })} />)}</div>
      )}
    </div>
  );
}

/** One place in the book: chapter, section, page and the passage itself, with a link to open the page. */
export function SourceCard({ c, first }) {
  const pv = useOpenPage();
  return (
    <>
      <button className={'src-card' + (first ? ' first' : '')} onClick={() => pv.open(c)} title={t("Look inside the book at this page")}>
        <span className="sc-path">
          <span className="sc-ch"><Icon name="book" size={12} /> Chapter {c.chapterNumber} · {c.chapter}</span>
          {c.section && <span className="sc-sec">Section {c.sectionNumber} · {c.section}</span>}
        </span>
        <span className="sc-pg"><em>{t("Page")}</em>{c.printedPage || c.page}</span>
        <span className="sc-quote"><Highlighted text={c.passage || c.snippet} find={c.snippet} /></span>
        {c.figures?.length > 0 && <span className="sc-figs">{c.figures.map((f) => <span key={f.label} className="fig-chip">▣ {f.label}</span>)}</span>}
        <span className="sc-open"><Icon name="book" size={12} /> See the full page{c.figures?.length ? ' and diagrams' : ''} <Icon name="arrow" size={11} /></span>
      </button>
      {pv.modal}
    </>
  );
}
const Sources = ({ cites, label = 'Where this is in your book' }) => (
  <div className="src-list"><span className="lbl">{label}</span>{cites.map((c, i) => <SourceCard key={c.n + '-' + c.page} c={c} first={i === 0} />)}</div>
);

function BookCard({ item, lang, onWeb, onDecline, patchItem }) {
  if (item.phase === 'processing')
    return <div className="doubt processing"><div className="dots"><i /><i /><i /></div><div><b>{t("Looking in your book…")}</b><p className="q">“{item.q}”</p></div></div>;
  if (item.phase === 'error')
    return <div className="doubt warn"><div className="d-head"><span className="d-tag warn">{t("Couldn’t answer")}</span><span className="q">“{item.q}”</span></div><p className="a-text">{item.err}</p></div>;
  const r = item.r;

  if (r.inBook) {
    return (
      <div className="doubt ok" data-tour="book-answer">
        <div className="d-head"><span className="d-tag ok">{t("From your book")}</span>{r.outsideToday && <span className="d-tag warn">{t('Outside today’s topics')}</span>}<span className="q">“{item.q}”</span></div>
        {r.text ? <AdaptBox item={item} lang={lang} patchItem={patchItem} /> : <p className="a-text muted">{r.note}</p>}
        {r.text && <button className="mini listen" onClick={() => speak(r.text, lang)} aria-label={t("Read this answer aloud")}><Icon name="volume" size={13} /> {t("Listen")}</button>}
        <Sources cites={r.citations || []} label={r.text ? 'Where this is in your book' : 'Most relevant passages'} />
        {r.rewrote && <span className="hint">Searched the book for: “{r.query}”</span>}
      </div>
    );
  }

  return (
    <div className="doubt gen" data-tour="book-answer">
      <div className="d-head"><span className="d-tag warn">{t("Not in your book")}</span><span className="q">“{item.q}”</span></div>
      <p className="a-text">{r.notInBook}</p>
      {r.closest?.length > 0 && (
        <Sources cites={r.closest} label="Closest in the book" />
      )}

      <WebConsent question={item.q} lang={lang} />
    </div>
  );
}
