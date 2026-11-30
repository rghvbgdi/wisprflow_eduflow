import { t } from './i18n.jsx';
import { useState } from 'react';
import Icon from './Icon.jsx';
import { mmss } from './ui.jsx';
import { Highlighted, useOpenPage } from './SourceViewer.jsx';
import WebConsent from './WebConsent.jsx';

const where = (b) => `Ch ${b.chapterNumber}${b.section ? ` · ${b.sectionNumber} ${b.section}` : ` · ${b.chapter}`} · p. ${b.printedPage || b.page}`;
export const canFind = (s) => (s.status === 'done' || s.status === 'nokey') && String(s.text || '').trim().length >= 15;

/** Under one line of the class. Nothing is searched until the student taps "Find in book". */
export function LineBook({ seg, onFind, ready, lang = 'en' }) {
  const [look, setLook] = useState(false);
  const b = seg.book;
  if (!canFind(seg)) return null;
  if (!b)
    return <button className="find-btn" onClick={() => onFind(seg)} disabled={!ready} title={ready ? 'Search the textbook for this line' : 'The textbook is still loading'}><Icon name="search" size={12} /> {t("Find in book")}</button>;
  if (b === 'loading') return <span className="find-state"><span className="dots"><i /><i /><i /></span> {t("Looking in the book…")}</span>;
  if (!b.match)
    return (
      <div className="line-book miss">
        <span className="find-state">{t("Not in your textbook ·")} <button className="link" onClick={() => onFind(seg)}>{t("search again")}</button></span>
        <WebConsent question={seg.text} lang={lang} intro="Search the web for this line?" />
      </div>
    );
  return (
    <div className="line-book">
      <div className="lb-top">
        <span className="lb-where"><Icon name="book" size={12} /> {where(b)}</span>
        <button className="lb-open" onClick={() => setLook(true)}>See page{b.figures?.length ? ' + diagram' : ''} <Icon name="arrow" size={11} /></button>
      </div>
      <p className="lb-quote"><Highlighted text={b.passage || b.snippet} find={b.snippet} /></p>
      {look && <SourceViewer cite={b} onClose={() => setLook(false)} />}
    </div>
  );
}

/** Sidebar "Book" tab: everything the student looked up from the class so far. */
export function LookupList({ segments, onJump }) {
  const pv = useOpenPage();
  const items = segments.filter((s) => s.book?.match).reverse();
  if (!items.length) return null;
  return (
    <section className="lookups">
      <span className="lbl">{t("Looked up from this class")}</span>
      {items.map((s) => (
        <article key={s.id} className="lookup">
          <button className="ts" onClick={() => onJump(s.id)}>{mmss(s.t)}</button>
          <div>
            <b>Ch {s.book.chapterNumber} · {s.book.section ? `${s.book.sectionNumber} ${s.book.section}` : s.book.chapter}</b>
            <span>Page {s.book.printedPage || s.book.page}</span>
          </div>
          <button className="mini" onClick={() => pv.open(s.book)}>{t("Open")}</button>
        </article>
      ))}
      {pv.modal}
    </section>
  );
}
