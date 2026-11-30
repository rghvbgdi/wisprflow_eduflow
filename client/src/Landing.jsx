import Icon from './Icon.jsx';
import BookShelf from './BookShelf.jsx';
import AgentCard, { CREW } from './crew/AgentCard.jsx';

const POINTS = [
  ['globe', 'Live, in your language', 'Real-time translation of mixed English and Hindi speech. Terms, numbers and formulas stay exact.'],
  ['book', 'Grounded in your textbook', 'Retrieval over the book while the teacher speaks: chapter, section, page and diagrams, on demand.'],
  ['mic', 'Ask by voice, revise later', 'Doubts answered from the class with timestamps. Instant diagrams, then a revision kit.'],
];

export default function Landing({ nav }) {
  return (
    <main className="landing simple">
      <section className="hero-center">
        <span className="eyebrow"><Icon name="mic" size={13} /> Voice-first learning for India</span>
        <h1>One teacher.<br /><em>Every language.</em></h1>
        <p className="lead">Follow any class in the language you understand best.</p>
        <button className="btn primary hero-cta" onClick={() => nav('/setup')}><Icon name="play" size={18} /> Start demo <Icon name="arrow" size={18} /></button>
        <p className="hero-meta">English + Hindi · live · no sign-up</p>
      </section>
      <ul className="pitch" aria-label="What EduFlow does">
        {POINTS.map(([ic, h, t], i) => (
          <li key={h}><span className="p-ic"><Icon name={ic} size={18} /></span><span className="p-n">0{i + 1}</span><b>{h}</b><span>{t}</span></li>
        ))}
      </ul>
      <section className="meet-crew" aria-label="The agent crew">
        <h2>Four specialist agents. One conductor. One trusted answer.</h2>
        <p className="mc-sub">Every question is planned by a Conductor and answered by a crew, each agent removing one barrier to learning.</p>
        <div className="mc-row">{CREW.map((a) => <div key={a.id} className="mc-item"><AgentCard agent={a} /><span className="mc-barrier">Solves: {a.barrier}</span></div>)}</div>
      </section>
      <BookShelf />
    </main>
  );
}
