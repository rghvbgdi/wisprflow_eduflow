import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { get, url } from './api.js';

/** The textbooks loaded for this class, shown as small covers. A list, so more books can be added later. */
export default function BookShelf({ compact }) {
  const [books, setBooks] = useState(null);
  useEffect(() => {
    let off = false; let t;
    const tick = async () => {
      try { const d = await get('/api/books'); if (off) return; setBooks(d.books); if (d.books.some((b) => b.status !== 'ready')) t = setTimeout(tick, 3000); }
      catch { if (!off) { setBooks([]); t = setTimeout(tick, 6000); } }
    };
    tick();
    return () => { off = true; clearTimeout(t); };
  }, []);
  if (!books?.length) return null;
  return (
    <div className={'shelf' + (compact ? ' compact' : '')} aria-label="Books loaded for this class">
      {books.map((b) => (
        <a key={b.id} className="book-tile" href={url(b.pdf)} target="_blank" rel="noreferrer" title="Open the book">
          <span className="cover" aria-hidden>
            <iframe tabIndex={-1} loading="lazy" title="" src={url(b.pdf) + '#page=1&toolbar=0&navpanes=0&scrollbar=0&view=Fit'} />
          </span>
          <span className="bt-info">
            <b>{b.title}</b>
            <small><i className={'dot-s ' + (b.status === 'ready' ? 'ok' : 'wait')} />{b.status === 'ready' ? `${b.pages} pages · searchable` : 'Getting ready…'}</small>
          </span>
          <Icon name="arrow" size={13} />
        </a>
      ))}
    </div>
  );
}
