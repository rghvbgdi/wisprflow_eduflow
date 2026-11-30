import { t } from '../i18n.jsx';
import Icon from '../Icon.jsx';
import AgentCard, { CREW } from './AgentCard.jsx';

/** The crew at work: the Conductor's plan and the four agents, live. Skipped agents grey out with the reason. */
export default function CrewPanel({ crew, done, ms }) {
  const guard = crew?.guard;
  const plan = crew?.plan;
  const ran = CREW.filter((a) => plan?.[a.id]?.run).map((a) => a.name.replace(' Agent', ''));
  return (
    <section className={'crew' + (done ? ' done' : '')} aria-label={t("The crew at work")} aria-live="polite">
      <header className="crew-head">
        <span className="cond"><Icon name="sparkle" size={14} /></span>
        <div>
          <b>{t("Conductor")}</b>
          <small>
            {!plan && !guard ? t('Planning…') : guard === 'blocked' ? t('Stopped: this question can’t be answered') : !plan ? t('Checking the question…') : done ? t('Done in {s}s', { s: (ms / 1000).toFixed(1) }) : t('Plan: {x}', { x: ran.map((r) => t(r)).join(' + ') || t('Language') })}
          </small>
        </div>
        {guard === 'ok' && <span className="chip-ok"><Icon name="shield" size={12} /> {t("Guard passed")}</span>}
      </header>
      <div className="crew-row">
        {CREW.map((a) => {
          const p = plan?.[a.id];
          const state = crew?.agents?.[a.id] || (p && !p.run ? { status: 'skipped', summary: p.reason } : undefined);
          return <AgentCard key={a.id} agent={a} state={state ?? (plan ? {} : undefined)} planned={p ? p.run : true} compact />;
        })}
      </div>
    </section>
  );
}
