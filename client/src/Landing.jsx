import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { get } from './api.js';
import { SPEAKERS, TARGETS } from './langs.js';
import { listenOnce, abortListening, srSupported } from './engine.js';

const SAY = [['hi', /hindi|हिंदी|हिन्दी/], ['en', /english|इंग्लिश|अंग्रेज़ी|अंग्रेजी/], ['mr', /marathi|मराठी/], ['bn', /bengali|bangla|बंगाली|बांग्ला/], ['ta', /tamil|तमिल/], ['te', /telugu|तेलुगु/], ['gu', /gujarati|गुजराती/], ['kn', /kannada|कन्नड़/], ['ml', /malayalam|मलयालम/], ['pa', /punjabi|पंजाबी/]];

const FEATURES = [
  ['globe', 'Live, in your language', 'Words appear as the teacher speaks; each sentence then appears in Hindi, English or 8 more Indian languages (beta), side by side for classmates.'],
  ['sparkle', 'Formula board', 'Every formula the teacher says is pinned with what each symbol means, its unit, and every worked example, linked to the moment.'],
  ['hand', 'Hold the class, ask a doubt', 'Press and hold to speak, or type (formulas welcome). Answers come from the class with the exact time; anything not taught gets a labelled explanation.'],
  ['alert', 'Noise-safe', 'Unclear audio from a noisy classroom is marked, never guessed. Replay the moment. A hearing meter tells you when to move closer.'],
  ['check', 'Mark ☆ and “I’m lost”', 'Mark exam-important moments in one tap. “I’m lost” re-explains any sentence in simpler words, in your language.'],
  ['book', 'Revision kit', 'After class: recap, formula sheet, practice quiz made from the class, searchable transcript, and notes to download.'],
];

export default function Landing({ nav, query = {} }) {
  const [mode, setMode] = useState(query.start === 'online' ? 'online' : query.start === 'offline' ? 'offline' : null);
  const [from, setFrom] = useState('hinglish');
  const [to, setTo] = useState(['hi', 'en']);
  const [ai, setAi] = useState(null);
  const [heard, setHeard] = useState(null);
  const [hearing, setHearing] = useState(false);
  useEffect(() => { get('/api/status').then((d) => setAi(d.ai.configured)).catch(() => setAi(false)); return () => abortListening(); }, []);
  useEffect(() => { if (mode) setTimeout(() => document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80); }, [mode]);

  const usable = (t) => t.status === 'ready' || ai !== false;
  const toggle = (c) => setTo((t) => (t.includes(c) ? (t.length > 1 ? t.filter((x) => x !== c) : t) : t.length < 3 ? [...t, c] : t));
  async function sayLanguage() {
    if (hearing) return abortListening();
    setHearing(true);
    setHeard('');
    try {
      const r = await listenOnce({ rec: 'hi-IN', onInterim: setHeard });
      const hit = SAY.find(([, re]) => re.test(r.text.toLowerCase()));
      const t = hit && TARGETS.find((x) => x.code === hit[0]);
      if (t && usable(t)) { setTo((cur) => [t.code, ...cur.filter((x) => x !== t.code)].slice(0, 3)); setHeard(`“${r.text}” → ${t.name}`); }
      else setHeard(`Heard “${r.text}”. Please tap a language.`);
    } catch { setHeard('Didn’t catch that. Please tap a language.'); }
    setHearing(false);
  }

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><Icon name="sparkle" size={13} /> Voice-first classroom companion for India</span>
          <h1>One teacher.<br /><em>Every language.</em></h1>
          <p className="lead">Follow a Hindi + English class live in your own language, <b>understand every formula</b> the teacher uses, <b>hold the class to ask a doubt</b>, and walk out with a revision kit.</p>
          <div className="cta">
            <button className="btn primary xl" onClick={() => nav('/room?mode=offline&from=hinglish&to=hi,en&guided=1')}><Icon name="play" size={18} /> Take the 60-second guided demo</button>
            <button className="btn xl" onClick={() => document.getElementById('use')?.scrollIntoView({ behavior: 'smooth' })}><Icon name="mic" size={18} /> Use it in a real class</button>
          </div>
          <p className="trust"><span>No sign-up</span><span>No microphone needed for the demo</span><span>Works on phone and laptop</span></p>
        </div>

        <div className="demo-card" aria-hidden>
          <div className="dc-head"><span className="dot pulse" /> Live · Class 10 Physics</div>
          <div className="dc-said"><span className="w-en">So</span> <span className="w-hi">बच्चों,</span> <span className="w-en">force equals mass into acceleration,</span> <span className="w-hi">यानी</span> <mark className="term">F = m × a</mark></div>
          <div className="dc-tr hi"><span className="lbl">हिन्दी</span>बल (force) = द्रव्यमान (mass) × त्वरण (acceleration)</div>
          <div className="dc-formula"><span className="lbl">Formula board</span><b>F = m × a</b><span>F force (N) · m mass (kg) · a acceleration (m/s²)</span><span className="uses"><i>01:15 Introduced</i><i>03:06 Example: 5 × 2 = 10 N</i></span></div>
          <div className="dc-ask"><span className="mini-orb"><Icon name="hand" size={14} /></span>“What did I miss?” <span className="ts">03:06</span></div>
        </div>
      </section>

      <section className="features">
        {FEATURES.map(([ic, t, d]) => <div key={t} className="feat"><span className="f-ic"><Icon name={ic} size={19} /></span><b>{t}</b><p>{d}</p></div>)}
      </section>

      <section id="use" className="use">
        <h2 className="sec-title">Use it in a real class</h2>
        <p className="sec-sub">Step 1: where is your class?</p>
        <div className="modes">
          <button className={'mode' + (mode === 'offline' ? ' on' : '')} onClick={() => setMode('offline')}>
            <span className="m-ic"><Icon name="school" size={22} /></span>
            <b>Offline class</b>
            <span>You are in the classroom. Your phone listens to the teacher.</span>
            <Icon name="arrow" size={18} className="m-go" />
          </button>
          <button className={'mode' + (mode === 'online' ? ' on' : '')} onClick={() => setMode('online')}>
            <span className="m-ic"><Icon name="laptop" size={22} /></span>
            <b>Online class</b>
            <span>Meet, Zoom or YouTube in this browser. We listen to the tab.</span>
            <Icon name="arrow" size={18} className="m-go" />
          </button>
        </div>

        {mode && (
          <section id="setup" className="setup">
            <div className="setup-col">
              <h2><span className="n">2</span> The class is spoken in</h2>
              <div className="opts">
                {SPEAKERS.map((s) => (
                  <button key={s.code} className={'opt' + (from === s.code ? ' on' : '')} onClick={() => setFrom(s.code)} aria-pressed={from === s.code}>
                    <b>{s.label}</b><span>{s.sub}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="setup-col">
              <h2><span className="n">3</span> Show it to me in
                {srSupported() && <button className={'icon-btn sm' + (hearing ? ' on' : '')} onClick={sayLanguage} aria-label="Say your language" title="Say your language"><Icon name="mic" size={15} /></button>}
              </h2>
              {heard !== null && <p className="hint">{hearing ? heard || 'Say a language, e.g. “Hindi”…' : heard}</p>}
              <div className="opts langs">
                {TARGETS.map((t) => {
                  const i = to.indexOf(t.code);
                  const off = !usable(t);
                  return (
                    <button key={t.code} className={'opt lang' + (i >= 0 ? ' on' : '')} disabled={off} onClick={() => toggle(t.code)} aria-pressed={i >= 0} title={t.status === 'beta' ? 'AI translation that works but has not been evaluated yet' : ''}>
                      <b>{t.label}</b>
                      <span>{i === 0 ? 'You' : i > 0 ? 'A classmate' : off ? 'Needs AI key' : t.status === 'beta' ? `${t.name} · beta` : t.name}</span>
                    </button>
                  );
                })}
              </div>
              <p className="hint">Pick up to 3. The first is you; the others show how classmates with other home languages follow the same class. Hindi and English are tested end to end; “beta” languages use AI translation that has not been evaluated yet.</p>
            </div>
            <button className="btn primary xl" onClick={() => nav(`/room?mode=${mode}&from=${from}&to=${to.join(',')}`)}>
              <Icon name={mode === 'online' ? 'laptop' : 'mic'} size={18} /> Start {mode} class
            </button>
          </section>
        )}
      </section>
      <p className="fineprint">Prototype. Unclear audio is marked, never guessed. {ai === false ? 'The AI key is not set on this server: live text works, translation needs the key, and the guided demo still runs.' : ''}</p>
    </main>
  );
}
