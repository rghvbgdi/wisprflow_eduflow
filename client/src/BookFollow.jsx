import { t } from './i18n.jsx';
import { useState } from 'react';
import Icon from './Icon.jsx';
import { mmss } from './ui.jsx';
import { Highlighted, useOpenPage } from './SourceViewer.jsx';

const where = (b) => `Ch ${b.chapterNumber}${b.section ? ` · ${b.sectionNumber} ${b.section}` : ` · ${b.chapter}`} · p. ${b.printedPage || b.page}`;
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
