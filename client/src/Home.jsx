import { useEffect, useState } from 'react';
import { get } from './api.js';
import Icon from './Icon.jsx';

export default function Home({ nav }) {
  const [courses, setCourses] = useState(null);
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    get('/api/courses').then(setCourses).catch(() => setErr(true));
    get('/api/status').then(setStatus).catch(() => {});
  }, []);

  return (
    <main className="page home">
      <section className="hero">
        <div className="hero-text">
          <span className="eyebrow"><Icon name="sparkle" size={14} /> Inclusive education · voice-first</span>
          <h1>One teacher.<br /><em>Every language.</em></h1>
          <p className="lead">
            The teacher speaks naturally, in English, Hindi, or both in one sentence. Every learner follows live in the language they understand best,
            asks <em>“what did I miss?”</em> out loud, and gets a short answer with a timestamp to check.
          </p>
          <div className="cta-row">
            <button className="btn primary lg" onClick={() => nav('/join?lesson=physics-newton-2&src=demo')}><Icon name="play" size={16} /> Try the live demo</button>
            <button className="btn lg" onClick={() => nav('/split')}><Icon name="columns" size={18} /> One class, two languages</button>
          </div>
          <p className="trust"><span>English ⇄ हिन्दी, end to end</span><span>Classroom or online</span><span>No sign-up, no key needed</span></p>
        </div>

        <div className="stage" aria-hidden>
          <div className="blob b1" /><div className="blob b2" />
          <div className="glass">
            <div className="tick" style={{ '--d': '0s' }}>
              <span className="lbl">Teacher · 01:15</span>
              <p><span className="tk-en">So the law says: force equals mass into acceleration.</span> <span className="tk-hi">यानी</span> <mark className="term">F = m × a</mark></p>
            </div>
            <div className="tick hi" style={{ '--d': '2.2s' }}>
              <span className="lbl">हिन्दी learner</span>
              <p>तो नियम यह कहता है: बल = द्रव्यमान × त्वरण, यानी <mark className="term">F = m × a</mark>।</p>
            </div>
            <div className="tick en" style={{ '--d': '4.4s' }}>
              <span className="lbl">English learner</span>
              <p>Force equals mass times acceleration, <mark className="term">F = m × a</mark>.</p>
            </div>
            <div className="tick ask" style={{ '--d': '6.8s' }}>
              <span className="orb-mini"><Icon name="mic" size={16} /></span>
              <p>“Where did the teacher explain the second step?”</p>
              <span className="cite">04:58</span>
            </div>
          </div>
        </div>
      </section>

      <section className="tiles">
        <div className="tile"><span className="tile-ic"><Icon name="globe" size={20} /></span><h3>Follow</h3><p>Hear a mixed English–Hindi class and read it in your language, word by word colour-coded, with formulas and numbers left exactly as spoken.</p></div>
        <div className="tile"><span className="tile-ic"><Icon name="mic" size={20} /></span><h3>Ask</h3><p>Say <em>“what did I miss?”</em> and get a short spoken reply, linked to the exact moment so you can check it. If it is not in the lesson, it says so.</p></div>
        <div className="tile"><span className="tile-ic"><Icon name="book" size={20} /></span><h3>Revise</h3><p>Every lesson is saved to its course. Search by voice, jump to the passage, read the recap and key terms.</p></div>
      </section>

      <section className="statusline" aria-label="System status">
        <span className={'tag ' + (status ? 'ok' : '')}><i className="d" /> {status ? 'API connected' : 'Connecting…'}</span>
        {status && <span className={'tag ' + (status.ai.configured ? 'ok' : 'warn')}>{status.ai.configured ? `AI on · ${status.ai.stt} + ${status.ai.chat.split('/').pop()}` : 'AI key not set · demo and built-in search fully usable'}</span>}
        {status && <span className="tag">DB · {status.db}</span>}
      </section>

      {err && <div className="banner error">Could not reach the API. Start the backend (see README) and refresh.</div>}
      {!courses && !err && <p className="hint">Loading courses…</p>}

      {courses?.map((c) => (
        <section key={c.id} className="course">
          <div className="course-head"><h2>{c.title}</h2><p>{c.subtitle}</p></div>
          <div className="lessons">
            {c.id === 'live' && (
              <div className="lesson-card capture">
                <div><h3>Capture your own class</h3><p>Classroom: use this phone’s mic. Online: share the meeting tab’s audio. Share a code so the whole bench follows from one device.</p></div>
                <div className="row">
                  <button className="btn primary" onClick={() => nav('/join?src=device')}><Icon name="mic" size={16} /> Start a session</button>
                  <button className="btn" onClick={() => nav('/join?src=feed')}><Icon name="key" size={16} /> Join with a code</button>
                </div>
              </div>
            )}
            {c.lessons.map((l) => <LessonRow key={l.id} l={l} nav={nav} />)}
          </div>
        </section>
      ))}

      <footer className="foot">
        <strong>Honest by design.</strong> Hindi and English work end to end. Other Indian languages are listed and marked “not functional”. The demo lesson uses simulated audio and says so on screen. Recognition and translation are never claimed to be perfect: unclear audio is flagged, not guessed.
      </footer>
    </main>
  );
}

function LessonRow({ l, nav }) {
  const live = l.status === 'live' || l.status === 'paused';
  return (
    <div className="lesson-card">
      <div>
        <div className="row small"><span className={'tag ' + (live ? 'err' : '')}>{live ? 'Live' : l.isDemo ? 'Demo' : l.status === 'ended' ? 'Past' : 'Ready'}</span><span className="hint">{l.date}{l.segmentCount ? ` · ${l.segmentCount} passages` : ''}</span></div>
        <h3>{l.title}</h3>
        {l.isDemo && <p className="hint">Simulated teacher audio (English + Hindi mix), so you can try everything without a microphone or any key.</p>}
      </div>
      <div className="row">
        {(l.isDemo || (l.source === 'live' && l.status !== 'ended')) && <button className="btn primary" onClick={() => nav(l.isDemo ? `/join?lesson=${l.id}&src=demo` : `/join?src=feed&code=${l.code}`)}><Icon name="play" size={14} /> {l.isDemo ? (l.status === 'ended' ? 'Join lesson (replay)' : 'Join lesson') : 'Join'}</button>}
        {(l.status === 'ended' || l.segmentCount > 0) && <button className={'btn' + (l.status === 'ended' && !l.isDemo ? ' primary' : '')} onClick={() => nav(`/review/${l.id}`)}><Icon name="book" size={16} /> Review</button>}
      </div>
    </div>
  );
}
