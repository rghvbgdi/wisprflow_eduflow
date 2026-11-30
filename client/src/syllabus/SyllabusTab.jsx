import { t } from '../i18n.jsx';
import Icon from '../Icon.jsx';
import SyllabusMap from './SyllabusMap.jsx';
import { useOutline } from './useOutline.js';
import { useOpenPage } from '../SourceViewer.jsx';

/** Right-bar "Syllabus" tab: today's plan, and what the class has actually covered so far. */
export default function SyllabusTab({ plan, coverage, onCheck, checking, hasLines, planHref, onJump }) {
  const outline = useOutline();
  const pv = useOpenPage();
  if (!plan)
    return (
      <div className="panel-body syl">
        <p className="empty-note">{t('No plan for today yet. Choose what this class will cover, and the agents will search those topics first.')}</p>
        <a className="btn primary sm" href={planHref}><Icon name="book" size={14} /> {t('Plan today’s class')}</a>
      </div>
    );
  const status = {};
  (coverage?.sections || []).forEach((s) => { if (s.chapter === plan.chapter) status[s.num] = s; });
  const sum = coverage?.summary;
  const missed = (coverage?.sections || []).filter((s) => s.planned && s.status !== 'covered');
  const planned = new Set(plan.sections.map((s) => s.num));
  const open = (s) => outline && pv.open({ page: s.pdf || (s.page ? s.page + 10 : 1), printedPage: s.page, chapterNumber: plan.chapter, chapter: plan.chapterTitle, section: s.title, sectionNumber: s.num, passage: '', snippet: '', figures: [] });
  const jumpFirst = (s) => { const ids = status[s.num]?.ids; if (ids?.[0]) onJump(ids[0]); };

  return (
    <div className="panel-body syl" data-tour="syllabus">
      <div className="syl-head">
        <div><span className="lbl">{t('Today')}</span><b>{t('Chapter {n}', { n: plan.chapter })} · {plan.sections.length ? plan.sections.map((s) => s.num).join(', ') : t('whole chapter')}</b></div>
        <a className="link" href={planHref}>{t('Change')}</a>
      </div>
      <SyllabusMap outline={outline} chapter={plan.chapter} mode="coverage" selected={[...planned]} status={status} planChapter={plan.chapter} onOpen={(s) => (status[s.num]?.ids?.length ? jumpFirst(s) : open(s))} compact />
      <button className="btn primary sm cov-check" onClick={onCheck} disabled={checking || !hasLines}>{checking ? t('Checking…') : coverage ? t('Check again') : t('Check coverage')}</button>
      {!hasLines && <p className="hint">{t('Coverage is checked from what the teacher has said. Start talking first.')}</p>}
      {sum && (
        <div className="cov-sum" role="status">
          <span className="ok"><b>{sum.covered}</b> {t('covered')}</span>
          <span className="mid"><b>{sum.touched}</b> {t('touched')}</span>
          <span className="bad"><b>{sum.missed}</b> {t('not covered')}</span>
          {sum.extra ? <span className="ex"><b>{sum.extra}</b> {t('extra')}</span> : null}
        </div>
      )}
      {coverage && missed.length > 0 && (
        <div className="catchup">
          <span className="lbl">{t('Catch up')}</span>
          {missed.map((s) => { const full = outline?.chapters.find((c) => c.number === plan.chapter)?.sections.find((x) => x.num === s.num); return (
            <button key={s.num} className="catch-row" onClick={() => full && open(full)}><Icon name="book" size={13} /><span><b>{s.num}</b> {full?.title || plan.sections.find((x) => x.num === s.num)?.title}</span><small>{s.status === 'missed' ? t('not covered') : t('only touched')} · p. {full?.page ?? '?'}</small></button>
          ); })}
        </div>
      )}
    </div>
  );
}
