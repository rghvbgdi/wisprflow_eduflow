import { t } from '../i18n.jsx';
import Icon from '../Icon.jsx';
import SyllabusMap from './SyllabusMap.jsx';
import { useOutline } from './useOutline.js';

/** "What today's class covered": used in the revision kit. Shows covered / touched / not covered, with the catch-up list. */
export default function CoverageCard({ coverage }) {
  const outline = useOutline();
  if (!coverage?.plan) return null;
  const p = coverage.plan;
  const status = {};
  (coverage.sections || []).forEach((s) => { if (s.chapter === p.chapter) status[s.num] = s; });
  const s = coverage.summary || {};
  const catchup = (coverage.sections || []).filter((x) => x.planned && x.status !== 'covered');
  const chap = outline?.chapters.find((c) => c.number === p.chapter);
  return (
    <section className="card cov-card" id="rv-coverage">
      <div className="row between"><h2>{t('Syllabus coverage')}</h2><span className="hint">{t('Chapter {n}', { n: p.chapter })} · {p.chapterTitle}</span></div>
      <div className="cov-sum" role="status">
        <span className="ok"><b>{s.covered ?? 0}</b> {t('covered')}</span><span className="mid"><b>{s.touched ?? 0}</b> {t('touched')}</span><span className="bad"><b>{s.missed ?? 0}</b> {t('not covered')}</span>
      </div>
      <SyllabusMap outline={outline} chapter={p.chapter} mode="coverage" selected={(p.sections || []).map((x) => x.num)} status={status} planChapter={p.chapter} compact />
      {catchup.length > 0 && (
        <div className="catchup">
          <span className="lbl">{t('Catch up on these')}</span>
          {catchup.map((x) => { const full = chap?.sections.find((y) => y.num === x.num); return <div key={x.num} className="catch-row static"><Icon name="book" size={13} /><span><b>{x.num}</b> {full?.title || ''}</span><small>{x.status === 'missed' ? t('not covered') : t('only touched')}{full?.page ? ` · p. ${full.page}` : ''}</small></div>; })}
        </div>
      )}
    </section>
  );
}
