import { t } from '../i18n.jsx';
import Icon from '../Icon.jsx';
import AgentCard, { CREW } from './AgentCard.jsx';

/** The agents that are working on a question, live. Only agents that were actually needed are shown; the Conductor (the planner)
 *  appears only when the student says "Conductor, ...". */
export default function CrewPanel({ crew, done, ms }) {
  const plan = crew?.plan;
  const guard = crew?.guard;
  const show = crew?.showConductor;
  const visible = CREW.filter((a) => (plan ? plan[a.id]?.run : true) && (plan || crew?.agents?.[a.id]));
  const ran = visible.map((a) => a.name.replace(' Agent', ''));
  return (
    <section className={'crew' + (done ? ' done' : '') + (show ? '' : ' bare')} aria-label={t('The agents at work')} aria-live="polite">
      {guard === 'blocked' && <p className="warnline">{t('Stopped: this question can’t be answered')}</p>}
      {show && (
        <header className="crew-head">
          <span className="cond"><Icon name="sparkle" size={14} /></span>
          <div>
            <b>{t('Conductor')}</b>
            <small>{!plan ? t('Planning…') : done ? t('Done in {s}s', { s: (ms / 1000).toFixed(1) }) : t('Plan: {x}', { x: ran.map((r) => t(r)).join(' + ') })}</small>
          </div>
          {guard === 'ok' && <span className="chip-ok"><Icon name="shield" size={12} /> {t('Guard passed')}</span>}
        </header>
      )}
      <div className="crew-row">
        {visible.map((a) => <AgentCard key={a.id} agent={a} state={crew?.agents?.[a.id] ?? (plan ? {} : undefined)} compact />)}
      </div>
    </section>
  );
}
