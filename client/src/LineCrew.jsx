import { useState } from 'react';
import { t, useUiLang } from './i18n.jsx';
import Icon from './Icon.jsx';
import { Highlighted, useOpenPage } from './SourceViewer.jsx';
import WebConsent from './WebConsent.jsx';
import { LINE_AGENTS } from './crew/AgentCard.jsx';

const where = (b) => `${t('Ch')} ${b.chapterNumber}${b.section ? ` · ${b.sectionNumber} ${b.section}` : ` · ${b.chapter}`} · p. ${b.printedPage || b.page}`;
export const canCrew = (s) => (s.status === 'done' || s.status === 'nokey') && String(s.text || '').trim().length >= 15;

/**
 * Under one teacher message. "Call crew" never decides for the student: it opens the four agents and the student picks one.
 * Book results appear here; Class shows what the class said; Language shows the simpler explanation and Visual the diagram, both on the message itself.
 */
export default function LineCrew({ seg, onAgent, ready, onOpenBook, onJump }) {
  const pv = useOpenPage();
  const lang = useUiLang();
  const [menu, setMenu] = useState(false);
  const c = seg.crew;
  if (!canCrew(seg)) return null;

  const chooser = (
    <div className="ca">
      <button className={'crew-btn' + (menu ? ' on' : '')} data-tour="call-crew" onClick={() => setMenu((m) => !m)} aria-expanded={menu} disabled={!ready} title={ready ? t('Choose which agent should work on this message') : t('The textbook is still loading')}>
        <Icon name="users" size={13} /> {t('Call crew')} <Icon name="down" size={11} />
      </button>
      {menu && (
        <div className="ca-menu" role="menu" aria-label={t('Choose an agent')}>
          {LINE_AGENTS.map((a) => (
            <button key={a.id} role="menuitem" className="ca-chip" data-agent={a.id} onClick={() => { setMenu(false); onAgent(seg, a.id); }}>
              <span className="ca-ic"><Icon name={a.icon} size={14} /></span>
              <b>{t(a.name)}</b><small>{t(a.hint)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  let result = null;
  if (c === 'loading') {
    result = <div className="lc working" aria-live="polite"><span className="lc-chip working">{t('Agent working')}…</span></div>;
  } else if (c?.error) {
    result = <span className="find-state">{t('The agent couldn’t run. Try again.')}</span>;
  } else if (c) {
    const b = c.book;
    const hw = c.homework;
    if (!b && !hw) {
      result = (
        <div className="lc quiet">
          <span className="find-state">{t('Book Agent')}: {t('not in your textbook')}</span>
          <WebConsent question={seg.text} lang={lang} intro={t('Search the web for this line?')} />
        </div>
      );
    } else {
      result = (
        <div className="lc done">
          <div className="lc-row">
            {b && <span className="lc-chip ok"><Icon name="book" size={11} /> {t('Book Agent')} · {where(b)}</span>}
            {b && c.outsideToday && <span className="lc-chip warn">{t('Outside today’s topics')}</span>}
            {hw && <span className="lc-chip hw"><Icon name="check" size={11} /> {t('Notes Agent')} · {hw.question ? `Q${hw.question} · ` : ''}{t('Ch {n} exercises', { n: hw.chapter })} · p. {hw.questionPage || hw.exercisePage}</span>}
          </div>
          {hw && <p className="lc-hw">{hw.questionText ? `“${hw.questionText}…”` : t('Open the exercise page in your textbook.')}</p>}
          {b && <p className="lb-quote"><Highlighted text={b.passage || b.snippet} find={b.snippet} /></p>}
          <div className="lc-actions">
            {b && <button className="lb-open" data-tour="see-page" onClick={() => { pv.open(b); onOpenBook?.(); }}>{t('See page')} {b.printedPage || b.page}{b.figures?.length ? ' + ' + t('diagram') : ''} <Icon name="arrow" size={11} /></button>}
            {hw && <button className="lb-open alt" onClick={() => { pv.open({ ...hw, page: hw.page, printedPage: hw.questionPage || hw.exercisePage, chapterNumber: hw.chapter, chapter: hw.chapterTitle, passage: hw.questionText, snippet: hw.questionText, figures: [] }); onOpenBook?.(); }}>{t('See the question page')} <Icon name="arrow" size={11} /></button>}
          </div>
        </div>
      );
    }
  }
  const k = seg.classCtx;
  const classCard = k && (k === 'loading'
    ? <div className="lc working"><span className="lc-chip working">{t('Class Agent')}…</span></div>
    : (
      <div className="lc done">
        <div className="lc-row"><span className="lc-chip ok"><Icon name="school" size={11} /> {t('Class Agent')}</span>{(k.citations || []).slice(0, 4).map((c) => <button key={c.segId} className="ts" onClick={() => onJump?.(c.segId)}>{c.time}</button>)}</div>
        <p className="lc-hw">{k.text || t('The class has nothing more about this yet.')}</p>
      </div>
    ));
  return <>{chooser}{classCard}{result}{pv.modal}</>;
}
