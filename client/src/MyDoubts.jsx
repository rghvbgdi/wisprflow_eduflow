import { useState } from 'react';
import Icon from './Icon.jsx';
import { mmss } from './ui.jsx';
import { t } from './i18n.jsx';

export const pageOf = (s) => s.flag?.page || s.crew?.book?.printedPage || s.crew?.homework?.questionPage || '';

/** The student's own doubts: any teacher message can be saved here with its time, a note in any language and the book page. */
export default function MyDoubts({ segments, lang, onJump, onNote, onPage, onFindPage, onRemove, onOpenBook, code, onCode, onSend, link }) {
  const [copied, setCopied] = useState(false);
  const items = segments.filter((s) => s.flag);
  const text = () => `${t('My doubts for the teacher')}\n` + items.map((s) => `[${mmss(s.t)}] “${s.text}”${s.flag.note ? `\n   ${t('My doubt')}: ${s.flag.note}` : ''}${pageOf(s) ? `\n   ${t('Book page')}: ${pageOf(s)}` : ''}`).join('\n\n');
  const copy = async () => { try { await navigator.clipboard.writeText(text()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  return (
    <div className="panel-body mydoubts" data-tour="flagged">
      <div className="md-code">
        <span className="lbl">{t('Send to your teacher')}</span>
        <div className="md-code-row">
          <input value={code} onChange={(e) => onCode(e.target.value)} maxLength={8} placeholder={t('Class code')} aria-label={t('Class code')} autoCapitalize="characters" spellCheck="false" />
          <span className={'md-link ' + (code.length >= 3 ? link : '')}>{code.length < 3 ? t('Ask your teacher for the code') : link === 'live' ? t('Connected') : link === 'reconnecting' ? t('Reconnecting…') : t('Ready')}</span>
        </div>
      </div>
      {!items.length && <p className="empty-note">{t('Tap ⚑ Doubt under any message. It is saved here with its time, for your teacher.')}</p>}
      {items.map((s) => (
        <article key={s.id} className="md-card" data-seg={s.id}>
          <div className="md-top">
            <button className="ts" onClick={() => onJump(s.id)} title={t('Go to this message')}>{mmss(s.t)}</button>
            <button className="icon-btn sm" onClick={() => onRemove(s.id)} aria-label={t('Remove this doubt')}><Icon name="x" size={12} /></button>
          </div>
          <p className="md-said" lang="hi">{s.text}</p>
          {s.notes?.[lang] && lang !== 'en' && <p className="md-tr" lang={lang}>{s.notes[lang]}</p>}
          <input className="md-note" value={s.flag.note} onChange={(e) => onNote(s.id, e.target.value)} placeholder={t('What is confusing? Write it in any language')} aria-label={t('My doubt')} />
          <div className="md-book">
            <Icon name="book" size={13} />
            <input className="md-page" inputMode="numeric" value={s.flag.page || ''} onChange={(e) => onPage(s.id, e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={pageOf(s) ? String(pageOf(s)) : t('page')} aria-label={t('Book page')} />
            <button className="mini md-find" onClick={() => onFindPage(s)} disabled={s.crew === 'loading'} title={t('Let the Book Agent find the page')}><Icon name="search" size={12} /> {s.crew === 'loading' ? t('Finding…') : t('Find in book')}</button>
            {s.crew && s.crew !== 'loading' && !s.crew.error && !pageOf(s) && <span className="md-none">{t('Not found in the book')}</span>}
            {s.crew?.error && <span className="md-none">{t('Could not search. Try again.')}</span>}
            {s.crew?.book && <button className="mini" onClick={() => onOpenBook(s.crew.book)}>{t('See page')} {s.crew.book.printedPage || s.crew.book.page}</button>}
            {s.crew?.homework && <button className="mini" onClick={() => onOpenBook({ ...s.crew.homework, printedPage: s.crew.homework.questionPage || s.crew.homework.exercisePage, chapterNumber: s.crew.homework.chapter, chapter: s.crew.homework.chapterTitle, passage: s.crew.homework.questionText, snippet: s.crew.homework.questionText, figures: [] })}>{t('See the question page')}</button>}
          </div>
          <div className="md-send">
            {s.flag.resolved ? <span className="md-done"><Icon name="check" size={12} /> {t('Your teacher addressed this')}</span>
              : s.flag.sent ? <span className="md-sent"><Icon name="check" size={12} /> {t('Sent to your teacher')}</span>
              : <button className="mini md-sendbtn" onClick={() => onSend(s)} disabled={code.length < 3} title={code.length < 3 ? t('Enter the class code first') : t('Share this doubt with your teacher (anonymous)')}>{t('Send to teacher')}</button>}
          </div>
        </article>
      ))}
      {items.length > 0 && <button className="btn primary sm md-copy" onClick={copy}><Icon name="check" size={14} /> {copied ? t('Copied') : t('Copy for my teacher')}</button>}
    </div>
  );
}
