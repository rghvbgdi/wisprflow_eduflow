import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { get } from './api.js';
import { SPEAKERS, TARGETS } from './langs.js';
import { listenOnce, abortListening, srSupported } from './engine.js';

const SAY = [['hi', /hindi|हिंदी|हिन्दी/], ['en', /english|इंग्लिश|अंग्रेज़ी|अंग्रेजी/], ['mr', /marathi|मराठी/], ['bn', /bengali|bangla|बंगाली|बांग्ला/], ['ta', /tamil|तमिल/], ['te', /telugu|तेलुगु/], ['gu', /gujarati|गुजराती/], ['kn', /kannada|कन्नड़/], ['ml', /malayalam|मलयालम/], ['pa', /punjabi|पंजाबी/]];

export default function Landing({ nav }) {
  const [mode, setMode] = useState(null);
  const [from, setFrom] = useState('hinglish');
  const [to, setTo] = useState(['hi']);
  const [ai, setAi] = useState(null);
  const [heard, setHeard] = useState(null);
  const [hearing, setHearing] = useState(false);
  useEffect(() => { get('/api/status').then((d) => setAi(d.ai.configured)).catch(() => setAi(false)); return () => abortListening(); }, []);
  useEffect(() => { if (mode) setTimeout(() => document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }, [mode]);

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
          <span className="eyebrow"><Icon name="sparkle" size={13} /> Voice-first classroom companion</span>
          <h1>One teacher.<br /><em>Every language.</em></h1>
          <p className="lead">The teacher speaks Hindi, English or both. You follow every sentence live in your own language, ask what you missed out loud, and revise later.</p>

          <div className="modes">
            <button className={'mode' + (mode === 'offline' ? ' on' : '')} onClick={() => setMode('offline')}>
              <span className="m-ic"><Icon name="school" size={22} /></span>
              <b>Offline class</b>
              <span>In the classroom. Your phone listens to the teacher.</span>
              <Icon name="arrow" size={18} className="m-go" />
            </button>
            <button className={'mode' + (mode === 'online' ? ' on' : '')} onClick={() => setMode('online')}>
              <span className="m-ic"><Icon name="laptop" size={22} /></span>
              <b>Online class</b>
              <span>Meet, Zoom or YouTube in this browser. We listen to the tab.</span>
              <Icon name="arrow" size={18} className="m-go" />
            </button>
          </div>
        </div>

        <div className="demo-card" aria-hidden>
          <div className="dc-head"><span className="dot pulse" /> Live · Class 10 Physics</div>
          <div className="dc-said"><span className="w-en">So</span> <span className="w-hi">बच्चों,</span> <span className="w-en">force equals mass into acceleration,</span> <span className="w-hi">यानी</span> <mark className="term">F = m × a</mark></div>
          <div className="dc-tr hi"><span className="lbl">हिन्दी</span>बल (force) = द्रव्यमान (mass) × त्वरण (acceleration), यानी <mark className="term">F = m × a</mark></div>
          <div className="dc-tr en"><span className="lbl">English</span>Force equals mass times acceleration, so <mark className="term">F = m × a</mark>.</div>
          <div className="dc-ask"><span className="mini-orb"><Icon name="mic" size={14} /></span>“What did I miss?” <span className="ts">01:15</span></div>
        </div>
      </section>

      {mode && (
        <section id="setup" className="setup">
          <div className="setup-col">
            <h2><span className="n">1</span> The class is spoken in</h2>
            <div className="opts">
              {SPEAKERS.map((s) => (
                <button key={s.code} className={'opt' + (from === s.code ? ' on' : '')} onClick={() => setFrom(s.code)} aria-pressed={from === s.code}>
                  <b>{s.label}</b><span>{s.sub}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="setup-col">
            <h2><span className="n">2</span> Show it to me in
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
            <p className="hint">Pick up to 3. The first is you; add more to see classmates who prefer other languages, side by side. Hindi and English are tested end to end; “beta” languages use AI translation that has not been evaluated yet.</p>
          </div>
          <button className="btn primary xl" onClick={() => nav(`/room?mode=${mode}&from=${from}&to=${to.join(',')}`)}>
            <Icon name={mode === 'online' ? 'laptop' : 'mic'} size={18} /> Start {mode} class
          </button>
        </section>
      )}

      <section className="points">
        <div><Icon name="sparkle" size={16} /><b>Live as it’s spoken</b><span>Words appear while the teacher talks; each sentence is translated about a second later.</span></div>
        <div><Icon name="check" size={16} /><b>Terms stay exact</b><span>Formulas, numbers and subject words are kept as spoken, and checked after translation.</span></div>
        <div><Icon name="mic" size={16} /><b>Ask out loud</b><span>“What did I miss?” Answers come only from the class, with the time to check.</span></div>
        <div><Icon name="book" size={16} /><b>Revise later</b><span>Each class is saved with a recap and key terms you can search by voice.</span></div>
      </section>
      <p className="fineprint">Prototype. Unclear audio is marked, never guessed. {ai === false ? 'The AI key is not set on this server: live text works, translation needs the key, and the sample class still runs.' : ''}</p>
    </main>
  );
}
