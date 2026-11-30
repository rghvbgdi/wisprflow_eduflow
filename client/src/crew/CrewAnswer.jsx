import { t, t as tr } from '../i18n.jsx';
import { useState } from 'react';
import Icon from '../Icon.jsx';
import { speak } from '../engine.js';
import { SourceCard } from '../BookPanel.jsx';
import WebConsent from '../WebConsent.jsx';
import { DiagramCard } from '../Diagram.jsx';

const CODE = { Hindi: 'hi', English: 'en', Marathi: 'mr', Bengali: 'bn', Tamil: 'ta', Telugu: 'te' };

/** The crew's single answer: answer in the student's language, who contributed what, the book source and the trace. */
export default function CrewAnswer({ d, lang, onJump }) {
  const f = d.crew.final;
  const [show, setShow] = useState(false);
  const [orig, setOrig] = useState(false);
  if (f.error) return <p className="warnline">{f.message}</p>;
  if (f.clarify) return <p className="a-text">{f.clarify}</p>;
  if (!f.found && f.passagesOnly)
    return (
      <div className="crew-none">
        <p className="a-text muted">{t(f.note || 'Showing the most relevant passages from the book.')}</p>
        {f.book.citations.slice(0, 2).map((c, i) => <SourceCard key={c.n} c={c} first={i === 0} />)}
      </div>
    );
  if (!f.found)
    return (
      <div className="crew-none">
        <p className="a-text">{t("Neither your class nor your textbook covers this yet.")}</p>
        <WebConsent question={d.q} lang={lang} intro={t("Search the web for it?")} />
      </div>
    );
  const a = f.answer;
  const badges = [
    f.class?.found && { k: 'class', icon: 'school', text: `${t('Class')}${f.class.time ? ' ' + f.class.time : ''}`, onClick: f.class.segId ? () => onJump(f.class.segId) : null },
    f.book?.inBook && { k: 'book', icon: 'book', text: `${t('Book')} p. ${f.book.citations?.[0]?.printedPage || f.book.citations?.[0]?.page}${f.book.cached ? ' · ' + t('cached') : ''}` },
    f.book?.outsideToday && { k: 'out', icon: 'alert', text: t('Outside today’s topics') },
    f.diagram && { k: 'vis', icon: 'sparkle', text: t('Visual Agent') },
    a.translated && { k: 'lang', icon: 'globe', text: a.language },
  ].filter(Boolean);
  return (
    <div className="crew-answer">
      <p className="a-text">{orig ? a.english : a.text}</p>
      {lang !== 'en' && !a.translated && <p className="hint">{t('The Language Agent could not translate this just now, so the English source is shown.')}</p>}
      <div className="prov">
        {badges.map((b) => (b.onClick
          ? <button key={b.k} className="prov-chip" onClick={b.onClick}><Icon name={b.icon} size={11} /> {b.text}</button>
          : <span key={b.k} className="prov-chip"><Icon name={b.icon} size={11} /> {b.text}</span>))}
        <button className="mini listen" onClick={() => speak(orig ? a.english : a.text, orig ? 'en' : CODE[a.language] || lang)}><Icon name="volume" size={13} /> {t("Listen")}</button>
        {a.translated && <button className="mini" onClick={() => setOrig((o) => !o)}>{orig ? t('Show {l}', { l: a.language }) : t('Show English original')}</button>}
      </div>
      {f.diagram && <DiagramCard d={f.diagram} />}
      {f.book?.citations?.[0] && <SourceCard c={f.book.citations[0]} first />}
      <button className="trace-toggle" onClick={() => setShow((s) => !s)} aria-expanded={show}>
        <Icon name="sparkle" size={12} /> {t('How the crew worked')} · {t('{n} agents', { n: f.stats.agentsUsed })} · {(f.stats.ms / 1000).toFixed(1)}s · {t('{n} AI calls', { n: f.stats.llmCalls })}
      </button>
      {show && (
        <ol className="trace">
          {f.trace.map((t, i) => <li key={i} className={t.status}><b>{tr(t.agent)}</b><span>{tr(t.summary)}</span><em>{t.status === 'skipped' ? tr('skipped') : `${(t.ms / 1000).toFixed(1)}s`}</em></li>)}
        </ol>
      )}
    </div>
  );
}
