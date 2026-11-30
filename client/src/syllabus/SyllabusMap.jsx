import Icon from '../Icon.jsx';
import { t } from '../i18n.jsx';
import { mmss } from '../ui.jsx';

const short = (s) => String(s || '').replace(/^(Is|Why Do We|The)\s+/i, '').slice(0, 30);

/**
 * The syllabus map. A rail of chapters, then the chosen chapter's sections as a path of nodes.
 *  mode "plan":     tap sections to choose what today's class will cover.
 *  mode "coverage": the same nodes coloured by what was actually taught (covered / touched / not covered), with doubts per section.
 */
export default function SyllabusMap({ outline, chapter, onChapter, mode = 'plan', selected = [], whole = false, onToggle, onWhole, status = {}, doubts = {}, planChapter, onOpen, compact }) {
  if (!outline) return <div className="smap loading"><span className="dots"><i /><i /><i /></span> {t('Reading the textbook…')}</div>;
  const ch = outline.chapters.find((c) => c.number === chapter) || outline.chapters[0];
  const sel = new Set(selected);
  const stateOf = (s) => {
    if (mode === 'plan') return sel.has(s.num) || whole ? 'sel' : '';
    const st = status[s.num];
    if (st) return st.status === 'missed' ? 'missed' : st.status === 'covered' ? 'covered' : 'touched';
    return sel.has(s.num) ? 'missed' : 'idle';
  };
  const icon = { sel: 'check', covered: 'check', touched: 'sparkle', missed: 'alert', idle: null, '': null };
  return (
    <div className={'smap' + (compact ? ' compact' : '')}>
      <div className="sm-rail" role="tablist" aria-label={t('Chapters')}>
        {outline.chapters.map((c) => (
          <button key={c.number} role="tab" aria-selected={c.number === ch.number} className={'sm-ch' + (c.number === ch.number ? ' on' : '') + (c.number === planChapter ? ' planned' : '')} onClick={() => onChapter?.(c.number)} title={c.title}>
            <span className="sm-n">{c.number}</span>
            <b>{short(c.title)}</b>
            <small>{c.sections.length ? t('{n} topics', { n: c.sections.length }) : t('whole chapter')}</small>
          </button>
        ))}
      </div>
      <div className="sm-head">
        <h3><em>{t('Chapter {n}', { n: ch.number })}</em> {ch.title}</h3>
        <span>{t('pp. {a}–{b}', { a: ch.pages[0] ?? '?', b: ch.pages[1] ?? '?' })}</span>
      </div>
      <ol className="sm-path">
        {ch.sections.map((s) => {
          const st = stateOf(s);
          const cov = status[s.num];
          const d = doubts[s.num];
          return (
            <li key={s.num} className={'sm-sec ' + st}>
              <button onClick={() => (mode === 'plan' ? onToggle?.(s) : onOpen?.(s))} aria-pressed={mode === 'plan' ? st === 'sel' : undefined}>
                <span className="sm-dot">{icon[st] ? <Icon name={icon[st]} size={13} /> : null}</span>
                <span className="sm-body">
                  <b><em>{s.num}</em> {s.title}</b>
                  <small>
                    {s.page ? `p. ${s.page}` : ''}
                    {mode === 'coverage' && cov && cov.status !== 'missed' ? ` · ${t('{n} lines', { n: cov.lines })}${cov.firstT != null ? ` · ${mmss(cov.firstT)}` : ''}` : ''}
                    {mode === 'coverage' && cov?.status === 'missed' ? ` · ${t('not covered yet')}` : ''}
                  </small>
                </span>
                {d ? <span className="sm-doubt">{t('{n} doubts', { n: d })}</span> : null}
                {mode === 'plan' && <span className="sm-pick">{st === 'sel' ? t('Today') : t('Add')}</span>}
                {mode === 'coverage' && st && st !== 'idle' && <span className={'sm-tag ' + st}>{st === 'covered' ? t('Covered') : st === 'touched' ? t('Touched') : t('Missed')}</span>}
              </button>
            </li>
          );
        })}
        {!ch.sections.length && (
          <li className={'sm-sec ' + (mode === 'plan' && whole ? 'sel' : '')}>
            <button onClick={() => onWhole?.()}>
              <span className="sm-dot">{whole ? <Icon name="check" size={13} /> : null}</span>
              <span className="sm-body"><b>{t('The whole chapter')}</b><small>{t('Topics could not be read from this chapter’s headings')}</small></span>
              {mode === 'plan' && <span className="sm-pick">{whole ? t('Today') : t('Add')}</span>}
            </button>
          </li>
        )}
      </ol>
    </div>
  );
}
