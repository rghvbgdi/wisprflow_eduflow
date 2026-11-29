import Icon from './Icon.jsx';

export default function Landing({ nav }) {
  return (
    <main className="landing simple">
      <section className="hero-center">
        <span className="eyebrow"><Icon name="sparkle" size={13} /> A game changer for offline classrooms, and online ones too</span>
        <h1>One teacher.<br /><em>Every language.</em></h1>
        <p className="lead">When the teacher speaks one language and students understand another, students lose the class. It happens in classrooms across India. EduFlow lets every student follow, ask and revise in the language they understand best.</p>
        <button className="btn primary hero-cta" onClick={() => nav('/setup')}><Icon name="mic" size={20} /> Set up my class <Icon name="arrow" size={18} /></button>
        <p className="hero-meta">Guided · about 2 minutes · offline or online · no sign-up</p>
      </section>
      <ol className="flow-strip" aria-label="How it works">
        <li><span className="n">1</span>Pick your class and language</li>
        <li><span className="n">2</span>Speak, and watch it understood</li>
        <li><span className="n">3</span>Ask doubts, get your revision kit</li>
      </ol>
    </main>
  );
}
