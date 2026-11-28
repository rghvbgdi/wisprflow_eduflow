import { useEffect, useState } from 'react';
import { get } from './api.js';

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
          <span className="eyebrow">EduFlow · Inclusive education</span>
          <h1>One teacher. Every learner in their own language.</h1>
          <p className="lead">
            The teacher speaks naturally, in English, Hindi, or both in one sentence. Each learner follows live in the language they understand best,
            asks <em>“what did I miss?”</em> out loud, and gets a short spoken answer with a timestamp to check. Later, search and revise the lesson by voice.
          </p>
          <div className="cta-row">
            <button className="btn primary lg" onClick={() => nav('/join?lesson=physics-newton-2&src=demo')}>▶ Try the live demo lesson</button>
            <button className="btn lg" onClick={() => nav('/split')}>⬓ Two learners, two languages</button>
          </div>
          <ul className="pills">
            <li>🏫 Works in a classroom (phone mic)</li><li>💻 …or an online class (tab audio)</li><li>🗣 Voice-first questions</li><li>🔎 Answers linked to the lesson</li>
          </ul>
        </div>
        <div className="hero-card" aria-hidden>
          <div className="ex"><span className="lbl">Teacher says</span><p><span className="tk-en">So the law says: force equals mass into acceleration.</span> <span className="tk-hi">यानी</span> <mark className="term">F = m × a</mark></p></div>
          <div className="ex hi"><span className="lbl">हिन्दी learner sees</span><p>तो नियम यह कहता है: बल = द्रव्यमान × त्वरण, यानी F = m × a।</p></div>
          <div className="ex en"><span className="lbl">English learner sees</span><p>Force equals mass times acceleration, F = m × a.</p></div>
        </div>
      </section>

      <section className="statusline" aria-label="System status">
        <span className={'badge ' + (status ? 'ok' : '')}>{status ? '● API connected' : '○ connecting…'}</span>
        {status && <span className={'badge ' + (status.ai.configured ? 'ok' : 'warn')}>{status.ai.configured ? `AI on · ${status.ai.stt} + ${status.ai.chat}` : 'AI key not set · demo lesson + built-in search fully usable'}</span>}
        {status && <span className="badge">DB: {status.db}</span>}
      </section>

      {err && <div className="banner error">Could not reach the API. Start the backend (see README) and refresh.</div>}
      {!courses && !err && <p className="hint">Loading courses…</p>}

      {courses?.map((c) => (
        <section key={c.id} className="course">
          <div className="course-head"><h2>{c.title}</h2><p>{c.subtitle}</p></div>
          {c.id === 'live' ? (
            <div className="lessons">
              <div className="lesson-card capture">
                <div><h3>Capture your own class</h3><p>Classroom: use this phone’s mic. Online: share the meeting tab’s audio. Share a code so the whole bench follows from one device.</p></div>
                <div className="row"><button className="btn primary" onClick={() => nav('/join?src=device')}>🎙 Start a session</button><button className="btn" onClick={() => nav('/join?src=feed')}>🔑 Join by code</button></div>
              </div>
              {c.lessons.map((l) => <LessonRow key={l.id} l={l} nav={nav} />)}
            </div>
          ) : (
            <div className="lessons">{c.lessons.map((l) => <LessonRow key={l.id} l={l} nav={nav} />)}</div>
          )}
        </section>
      ))}

      <footer className="foot">
        <p><strong>Honest by design.</strong> Hindi and English work end to end. Other Indian languages are listed but marked “not functional”. The demo lesson uses simulated audio and says so on screen. Recognition and translation are never claimed to be perfect; unclear audio is flagged, not guessed.</p>
      </footer>
    </main>
  );
}

function LessonRow({ l, nav }) {
  const live = l.status === 'live' || l.status === 'paused';
  return (
    <div className="lesson-card">
      <div>
        <div className="row small"><span className={'badge ' + (live ? 'live' : '')}>{live ? '● LIVE' : l.isDemo ? 'DEMO' : l.status === 'ended' ? 'PAST' : 'READY'}</span><span className="hint">{l.date}{l.segmentCount ? ` · ${l.segmentCount} passages` : ''}</span></div>
        <h3>{l.title}</h3>
        {l.isDemo && <p className="hint">Simulated teacher audio (English + Hindi mix) so reviewers can try everything without a microphone or any key.</p>}
      </div>
      <div className="row">
        {(l.isDemo || (l.source === 'live' && l.status !== 'ended')) && <button className="btn primary" onClick={() => nav(l.isDemo ? `/join?lesson=${l.id}&src=demo` : `/join?src=feed&code=${l.code}`)}>{l.isDemo ? (l.status === 'ended' ? '▶ Join lesson (replay)' : '▶ Join lesson') : 'Join'}</button>}
        {(l.status === 'ended' || l.segmentCount > 0) && <button className={'btn' + (l.status === 'ended' && !l.isDemo ? ' primary' : '')} onClick={() => nav(`/review/${l.id}`)}>📚 Review</button>}
      </div>
    </div>
  );
}
