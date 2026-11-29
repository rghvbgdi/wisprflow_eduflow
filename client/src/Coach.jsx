import { useEffect } from 'react';
import Icon from './Icon.jsx';

/** Guided walkthrough card. Highlights `target` (a CSS selector) and explains one feature at a time. */
export default function Coach({ step, index, total, onNext, onSkip, label = 'Guided demo', skipLabel = 'Skip tour', side }) {
  useEffect(() => {
    if (!step?.target) return undefined;
    let el = null;
    const t = setTimeout(() => {
      el = document.querySelector(step.target);
      if (el) { el.classList.add('tour-focus'); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } // top of the screen: the card sits at the bottom and never hides it
    }, 120);
    return () => { clearTimeout(t); el?.classList.remove('tour-focus'); };
  }, [step?.target, index]);
  if (!step) return null;
  return (
    <div className={'coach' + (step.center ? ' center' : '') + (side ? ' ' + side : '')} role="dialog" aria-live="polite" aria-label="Guided demo">
      <div className="coach-top"><span className="coach-step">{label} · {index + 1} of {total}</span><button className="link small" onClick={onSkip}>{skipLabel}</button></div>
      <div className="coach-text"><h3>{step.title}</h3><p>{step.body}</p></div>
      {step.wait ? <p className="coach-wait"><span className="dots"><i /><i /><i /></span> {step.wait}</p> : (
        <button className="btn primary" onClick={onNext}>{step.action || 'Next'} <Icon name="arrow" size={15} /></button>
      )}
    </div>
  );
}
