import Icon from '../Icon.jsx';
import { t } from '../i18n.jsx';

export const CREW = [
  { id: 'class', name: 'Class Agent', tag: 'The note-taker', role: 'Remembers what the teacher said', icon: 'school', barrier: 'Missed the explanation' },
  { id: 'book', name: 'Book Agent', tag: 'The librarian', role: 'Finds it in your textbook', icon: 'book', barrier: 'No trusted material' },
  { id: 'visual', name: 'Visual Agent', tag: 'The illustrator', role: 'Draws it', icon: 'sparkle', barrier: 'Hard to picture it' },
  { id: 'language', name: 'Language Agent', tag: 'The interpreter', role: 'Explains it in your language', icon: 'globe', barrier: 'Second-language learning' },
];

const STATE_LABEL = { waiting: 'Waiting', working: 'Working…', ok: 'Done', warn: 'Done', alert: 'Flagged', skipped: 'Not needed', error: 'Problem' };

/** One agent: icon, name, live state and (when finished) its one-line finding and time. `state` is undefined on the home page. */
export default function AgentCard({ agent, state, planned = true, compact }) {
  const st = state?.status || (planned === false ? 'skipped' : state === undefined ? 'idle' : 'waiting');
  return (
    <div className={'agent ' + st + (compact ? ' compact' : '')} data-agent={agent.id}>
      <span className="ag-ic"><Icon name={st === 'ok' ? 'check' : st === 'alert' ? 'alert' : agent.icon} size={18} /></span>
      <div className="ag-txt">
        <b>{t(agent.name)}</b>
        <small>{t(st === 'idle' ? agent.role : agent.tag)}</small>
        {st !== 'idle' && <span className="ag-state">{t(STATE_LABEL[st])}{state?.ms ? ` · ${(state.ms / 1000).toFixed(1)}s` : ''}</span>}
        {state?.summary && st !== 'working' && <p className="ag-sum">{t(state.summary)}</p>}
        {st === 'working' && <span className="dots"><i /><i /><i /></span>}
      </div>
    </div>
  );
}

/** The four agents a student can aim at ONE message: pick one on the right, then tap a message on the left. */
export const LINE_AGENTS = [
  { id: 'book', name: 'Book Agent', icon: 'book', hint: 'Find it in the book' },
  { id: 'class', name: 'Class Agent', icon: 'school', hint: 'What the class said about it' },
  { id: 'language', name: 'Language Agent', icon: 'globe', hint: 'Explain it in my language' },
  { id: 'visual', name: 'Visual Agent', icon: 'sparkle', hint: 'Draw it' },
];
