import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { t, setUiLang } from './i18n.jsx';
import { url, get } from './api.js';
import SyllabusMap from './syllabus/SyllabusMap.jsx';
import { useOutline } from './syllabus/useOutline.js';
import { getPlan, setPlan, publishPlan } from './plan/planStore.js';
import { teacherCode, getLang } from './room/roomSync.js';

/** Teacher's first screen: the textbook that is loaded, and what today's class will cover. */
export default function Plan({ nav, query }) {
  const outline = useOutline();
  const [book, setBook] = useState(null);
  const saved = getPlan();
  const [chapter, setChapter] = useState(saved?.chapter || 9);
  const [picked, setPicked] = useState(saved?.sections || []);
  const [whole, setWhole] = useState(!!saved && !(saved.sections || []).length);
  const code = teacherCode();
  const guided = !!query?.guide;
  useEffect(() => { setUiLang(getLang()); return () => setUiLang('en'); }, []);
  useEffect(() => { let off = false, tm; const tick = async () => { try { const d = await get('/api/books'); if (!off) { setBook(d.books[0]); if (d.books[0]?.status !== 'ready') tm = setTimeout(tick, 3000); } } catch { if (!off) tm = setTimeout(tick, 5000); } }; tick(); return () => { off = true; clearTimeout(tm); }; }, []);

  const ch = outline?.chapters.find((c) => c.number === chapter);
  const chooseChapter = (n) => { setChapter(n); setPicked([]); setWhole(false); };
  const toggle = (s) => setPicked((p) => (p.some((x) => x.num === s.num) ? p.filter((x) => x.num !== s.num) : [...p, { num: s.num, title: s.title, page: s.page }].sort((a, b) => a.num.localeCompare(b.num, undefined, { numeric: true }))));
  const ready = picked.length > 0 || (whole && ch && !ch.sections.length);
  const go = async () => {
    const plan = { chapter, chapterTitle: ch?.title || '', sections: picked, at: Date.now() };
    setPlan(plan);
    await publishPlan(code, plan);
    nav(query?.next ? decodeURIComponent(query.next) : '/teacher');
  };
  const skip = () => { setPlan(null); nav(query?.next ? decodeURIComponent(query.next) : '/'); };

  return (
    <main className="plan">
      {guided && <div className="plan-guide"><span>{t('Guided demo · you are the teacher')}</span><b>{t('Step 1: choose what today’s class will cover')}</b></div>}

      <section className="plan-book">
        <div className="big-cover" aria-hidden>
          <span className="bc-spine" />
          <span className="bc-title"><small>NCERT</small><b>{(book?.title || 'Science, Class IX').replace('NCERT ', '').replace(', Class IX', '')}</b><em>Class IX</em></span>
          {book && <iframe tabIndex={-1} title="" src={url(book.pdf) + '#page=1&toolbar=0&navpanes=0&scrollbar=0&view=Fit'} />}
        </div>
        <div className="plan-book-info">
          <span className={'pb-ok' + (book?.status === 'ready' ? '' : ' wait')}>{book?.status === 'ready' ? <><Icon name="check" size={12} /> {t('Textbook uploaded and indexed')}</> : t('Preparing the textbook…')}</span>
          <h1>{(book?.title || 'NCERT Science, Class IX').replace(', Class IX', ' · Class 9')}</h1>
          <p>{book ? t('{p} pages · {n} searchable passages. Every agent answers from this book, with the page.', { p: book.pages, n: book.passages }) : ''}</p>
          <a className="link" href={book ? url(book.pdf) : '#'} target="_blank" rel="noreferrer">{t('Open the book')} <Icon name="arrow" size={12} /></a>
        </div>
      </section>

      <section className="plan-map">
        <div className="plan-map-head"><h2>{t('What will you teach today?')}</h2><p>{t('Pick a chapter, then the topics. Students see them, and their agents search these topics first.')}</p></div>
        <SyllabusMap outline={outline} chapter={chapter} onChapter={chooseChapter} mode="plan" selected={picked.map((s) => s.num)} whole={whole} onToggle={toggle} onWhole={() => setWhole((w) => !w)} planChapter={saved?.chapter} />
      </section>

      <footer className="plan-bar">
        <div className="plan-sum">
          {ready ? <><span className="lbl">{t('Today')}</span><b>{t('Chapter {n}', { n: chapter })} · {picked.length ? picked.map((s) => s.num).join(', ') : t('whole chapter')}</b></> : <span className="muted">{t('Choose at least one topic')}</span>}
        </div>
        <button className="link" onClick={skip}>{t('Skip planning')}</button>
        <button className="btn primary" onClick={go} disabled={!ready}>{t('Start class')} <Icon name="arrow" size={15} /></button>
      </footer>
    </main>
  );
}
