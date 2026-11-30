import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { get, url } from './api.js';
import { t } from './i18n.jsx';

const cover = (b, cls) => <span className={'cover ' + cls} aria-hidden><iframe tabIndex={-1} loading="lazy" title="" src={url(b.pdf) + '#page=1&toolbar=0&navpanes=0&scrollbar=0&view=Fit'} /></span>;

/** Header chip: the textbook this class is built on. Click for the library of uploaded books (first-page covers). */
export default function BookMenu() {
  const [books, setBooks] = useState(null);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    let off = false; let tm;
    const tick = async () => { try { const d = await get('/api/books'); if (off) return; setBooks(d.books); if (d.books.some((b) => b.status !== 'ready')) tm = setTimeout(tick, 3000); } catch { if (!off) tm = setTimeout(tick, 6000); } };
    tick();
    return () => { off = true; clearTimeout(tm); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const cur = books?.[0];
  if (!cur) return null;
  const ready = cur.status === 'ready';
  return (
    <div className="bookmenu" ref={box}>
      <button className={'book-chip' + (open ? ' on' : '')} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" title={t('The textbook this class is searched against')}>
        {cover(cur, 'xs')}
        <span className="bc-txt"><small>{t('Book')}</small><b>{cur.title.replace(', Class IX', ' · Class 9')}</b></span>
        <span className={'bc-ok' + (ready ? '' : ' wait')}>{ready ? <Icon name="check" size={11} /> : <i />} {ready ? t('Added') : t('Preparing')}</span>
      </button>
      {open && (
        <div className="book-pop" role="dialog" aria-label={t('Your books')}>
          <span className="lbl">{t('Your books')}</span>
          {books.map((b, i) => (
            <a key={b.id} className={'bp-item' + (i === 0 ? ' sel' : '')} href={url(b.pdf)} target="_blank" rel="noreferrer">
              {cover(b, 'md')}
              <span className="bp-info"><b>{b.title.replace(', Class IX', ' · Class 9')}</b><small>{b.status === 'ready' ? t('{p} pages · searchable', { p: b.pages }) : t('Getting ready…')}</small>{i === 0 && <em><Icon name="check" size={11} /> {t('Selected for this class')}</em>}</span>
              <Icon name="arrow" size={13} />
            </a>
          ))}
          <button className="bp-add" disabled title={t('One textbook is bundled in this demo')}><Icon name="arrow" size={13} /> {t('Add a book · coming soon')}</button>
        </div>
      )}
    </div>
  );
}
