import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { mmss } from './ui.jsx';
import { t } from './i18n.jsx';
import { agentName } from './voice/crewCommand.js';

/** "Which message?" The small question that follows "Book Agent, do this" (no message named). */
export default function AgentPopup({ agents, messages, onPick, onClose }) {
  const [n, setN] = useState('');
  const box = useRef(null);
  const recent = [...messages].slice(-6).reverse();
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    const away = (e) => { if (box.current && !box.current.contains(e.target)) onClose(); };
    document.addEventListener('keydown', esc); document.addEventListener('mousedown', away);
    box.current?.querySelector('input')?.focus();
    return () => { document.removeEventListener('keydown', esc); document.removeEventListener('mousedown', away); };
  }, [onClose]);
  const go = (e) => { e.preventDefault(); const i = Number(n); if (i >= 1 && i <= messages.length) onPick(i); };
  return (
    <div className="agent-pop" role="dialog" aria-label={t('Which message?')} ref={box}>
      <div className="ap-top"><b>{agents.map((a) => t(agentName(a))).join(' + ')}</b><span>{t('Which message?')}</span><button className="icon-btn sm" onClick={onClose} aria-label={t('Cancel')}><Icon name="x" size={12} /></button></div>
      <ul className="ap-list">
        {recent.map((m) => <li key={m.index}><button onClick={() => onPick(m.index)} disabled={m.status === 'pending'}><span className="ap-no">#{m.index}</span><span className="ap-t">{mmss(m.t)}</span><span className="ap-x">{m.text}</span></button></li>)}
      </ul>
      <form className="ap-num" onSubmit={go}>
        <input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={t('or type a message number')} aria-label={t('Message number')} />
        <button className="btn primary sm" type="submit" disabled={!(Number(n) >= 1 && Number(n) <= messages.length)}>{t('Run')}</button>
      </form>
    </div>
  );
}
