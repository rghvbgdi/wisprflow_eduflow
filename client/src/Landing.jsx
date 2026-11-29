import Icon from './Icon.jsx';

export default function Landing({ nav }) {
  return (
    <main className="landing simple">
      <section className="hero-center">
        <span className="eyebrow"><Icon name="sparkle" size={13} /> Voice-first classroom companion for India</span>
        <h1>One teacher.<br /><em>Every language.</em></h1>
        <p className="lead">Every teacher teaches in the language that comes naturally. Every student follows in the language they understand best, live, in the same class.</p>
        <p className="offline-note"><Icon name="school" size={15} /><span>Captions already exist for online meetings. EduFlow is built for the <b>offline classroom</b>: noisy rooms, Hindi and English in one sentence, formulas on the board.</span></p>
      </section>

      <section className="two-paths">
        <button className="path demo" onClick={() => nav('/demo')}>
          <span className="p-step">1</span>
          <span className="p-ic"><Icon name="play" size={26} /></span>
          <b>Watch the 2-minute demo</b>
          <span>An automated walkthrough of a Hindi + English physics class. Sit back: it shows every feature, step by step.</span>
          <span className="p-go">Play demo <Icon name="arrow" size={16} /></span>
        </button>
        <button className="path path-setup" onClick={() => nav('/setup')}>
          <span className="p-step">2</span>
          <span className="p-ic"><Icon name="mic" size={26} /></span>
          <b>Set up my class</b>
          <span>Offline or online. Four quick steps and a mic check, then just talk in Hindi, English or both.</span>
          <span className="p-go">Start setup <Icon name="arrow" size={16} /></span>
        </button>
      </section>
    </main>
  );
}
